package wave

import (
	"context"
	"testing"
	"time"
)

func newQueueCollector(t *testing.T) *Collector {
	t.Helper()
	return &Collector{queue: NewQueue(QueueCapacityBytes), notify: make(chan struct{}, 1)}
}

func TestSubmitQueuesPacketWithoutTouchingDisk(t *testing.T) {
	collector := newQueueCollector(t)
	received := time.Now().Truncate(time.Microsecond)
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", []byte("payload"), nil)

	if got := collector.submitted.Load(); got != 1 {
		t.Fatalf("submitted=%d, want 1", got)
	}
	if got := collector.qos0.Load(); got != 1 {
		t.Fatalf("qos0=%d, want 1", got)
	}
	if got := collector.queue.Len(); got != 1 {
		t.Fatalf("queued=%d, want 1", got)
	}
	record, ok := collector.queue.Next()
	if !ok {
		t.Fatal("queued packet missing")
	}
	if record.topic != "AA/F00A/180101AB/U" || string(record.payload) != "payload" || record.received.Before(received) {
		t.Fatalf("unexpected record %+v", record)
	}
	select {
	case <-collector.notify:
	default:
		t.Fatal("submit did not wake the queue reader")
	}
}

func TestSubmitHoldsQoS1AcknowledgementUntilTheRecordIsArchived(t *testing.T) {
	collector := newQueueCollector(t)
	var firstAcked, secondAcked bool
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", []byte("first"), func() { firstAcked = true })
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", []byte("second"), func() { secondAcked = true })
	if firstAcked || secondAcked {
		t.Fatal("submit acknowledged before the archive write")
	}
	first, ok := collector.queue.Next()
	if !ok || string(first.payload) != "first" || first.ack == nil {
		t.Fatal("first packet must be queued with its acknowledgement")
	}
	second, ok := collector.queue.Next()
	if !ok || string(second.payload) != "second" || second.ack == nil {
		t.Fatal("second packet must be queued with its acknowledgement")
	}
	second.ack()
	if firstAcked || !secondAcked {
		t.Fatalf("first ACK=%t second ACK=%t", firstAcked, secondAcked)
	}
	first.ack()
	if !firstAcked {
		t.Fatal("first packet's acknowledgement was lost")
	}
}

func TestSubmitWithoutQueueDropsAndLeavesPacketUnacknowledged(t *testing.T) {
	collector := &Collector{notify: make(chan struct{}, 1)}
	var acked bool
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", []byte("payload"), func() { acked = true })
	if acked {
		t.Fatal("packet without a queue must stay unacknowledged")
	}
	if got := collector.dropped.Load(); got != 1 {
		t.Fatalf("dropped=%d, want 1", got)
	}
}

func TestSubmitRejectsOversizedPacketButAcknowledges(t *testing.T) {
	collector := newQueueCollector(t)
	var acked bool
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", make([]byte, MaxPacket+1), func() { acked = true })
	if !acked {
		t.Fatal("oversized packet must be acknowledged so the broker drops it")
	}
	if got := collector.invalid.Load(); got != 1 {
		t.Fatalf("invalid=%d, want 1", got)
	}
	if collector.queue.Len() != 0 {
		t.Fatal("oversized packet was queued")
	}
}

func TestSubmitAfterCloseDrops(t *testing.T) {
	collector := newQueueCollector(t)
	collector.closed = true
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", []byte("payload"), nil)
	if got := collector.dropped.Load(); got != 1 || collector.queue.Len() != 0 {
		t.Fatalf("dropped=%d queued=%d", got, collector.queue.Len())
	}
}

func TestQueueDropsPacketsThatDoNotFit(t *testing.T) {
	queue := NewQueue(4096)
	var accepted, rejected int
	for i := 0; i < 200; i++ {
		if queue.Push(message{topic: "AA/F00A/180101AB/U", payload: make([]byte, 512), received: time.Now()}) {
			accepted++
		} else {
			rejected++
		}
	}
	if accepted == 0 || rejected == 0 {
		t.Fatalf("accepted=%d rejected=%d", accepted, rejected)
	}
	if queue.Bytes() > queue.Capacity() {
		t.Fatalf("queue holds %d bytes of %d", queue.Bytes(), queue.Capacity())
	}
	for i := 0; i < accepted; i++ {
		if _, ok := queue.Next(); !ok {
			t.Fatalf("queue drained after %d of %d records", i, accepted)
		}
	}
	if queue.Bytes() != 0 || queue.Len() != 0 {
		t.Fatalf("queue not empty: bytes=%d len=%d", queue.Bytes(), queue.Len())
	}
}

func TestQueueNextReturnsRecordsInOrder(t *testing.T) {
	queue := NewQueue(QueueCapacityBytes)
	for _, topic := range []string{"A/1", "A/2", "A/3"} {
		if !queue.Push(message{topic: topic, payload: []byte("data-" + topic), received: time.Now()}) {
			t.Fatalf("push %s rejected", topic)
		}
	}
	var topics []string
	for {
		record, ok := queue.Next()
		if !ok {
			break
		}
		topics = append(topics, record.topic)
	}
	if len(topics) != 3 || topics[0] != "A/1" || topics[2] != "A/3" {
		t.Fatalf("order=%v", topics)
	}
}

func TestQueueSealStopsPushes(t *testing.T) {
	queue := NewQueue(QueueCapacityBytes)
	if !queue.Push(message{topic: "A/1", payload: []byte("first"), received: time.Now()}) {
		t.Fatal("push rejected before seal")
	}
	queue.Seal()
	if queue.Push(message{topic: "A/2", payload: []byte("second"), received: time.Now()}) {
		t.Fatal("sealed queue accepted a packet")
	}
	if record, ok := queue.Next(); !ok || record.topic != "A/1" {
		t.Fatalf("drain after seal returned %+v ok=%v", record, ok)
	}
}

func TestQueueLatencyReportsWorstPush(t *testing.T) {
	queue := NewQueue(QueueCapacityBytes)
	queue.pushMax.Store(int64(742 * time.Millisecond))
	queue.waitMax.Store(int64(37 * time.Millisecond))
	latency := queue.TakeLatency()
	if latency.PushMS != 742 || latency.WaitMS != 37 {
		t.Fatalf("latency=%+v", latency)
	}
	if next := queue.TakeLatency(); next.PushMS != 0 || next.WaitMS != 0 {
		t.Fatalf("latency counters were not reset: %+v", next)
	}
}
