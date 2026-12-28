package wave

import (
	"context"
	"errors"
	"fmt"
	"math"
	"strings"
	"testing"
	"time"
)

func TestOnlineQueueShrinkAndStall(t *testing.T) {
	c := newQueueCollector(t)
	now := time.Now()
	msg := message{topic: "test", payload: []byte("queued"), received: now.Add(-70 * time.Second)}
	if !c.queue.Push(msg) || !c.WriteStalled(now) {
		t.Fatal("stalled queue not detected")
	}
	c.ResizeQueue(1)
	if c.queue.Push(msg) || c.queue.Len() != 1 {
		t.Fatal("shrink changed existing messages")
	}
	c.ResizeQueue(1 << 20)
	if !c.queue.Push(msg) {
		t.Fatal("growth did not apply")
	}
	for range 2 {
		item, ok := c.queue.Next()
		if !ok || string(item.payload) != "queued" {
			t.Fatal("lost packet")
		}
	}
	if c.WriteStalled(now) {
		t.Fatal("empty queue flagged")
	}
	c.writeSince.Store(now.Add(-61 * time.Second).UnixNano())
	if !c.WriteStalled(now) {
		t.Fatal("stalled disk flush not detected")
	}
}

func TestConcurrentSourcesAndPublishGuard(t *testing.T) {
	a := new(Archive)
	keys := []Key{{Hour: 3600}}
	ctx, cancel := context.WithTimeout(t.Context(), time.Second)
	defer cancel()
	release, err := a.acquireWriters(ctx, keys, false)
	if err != nil {
		t.Fatal(err)
	}
	j, err := a.acquireWriters(ctx, keys, true)
	if err != nil {
		t.Fatal("JOPENS blocked behind MQTT", err)
	}
	if a.publishLock(3600).TryLock() {
		t.Fatal("finalizer entered active hour")
	}
	short, stop := context.WithTimeout(ctx, 20*time.Millisecond)
	defer stop()
	if _, err = a.acquireWriters(short, keys, true); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatal(err)
	}
	j()
	release()
	if !a.publishLock(3600).TryLock() {
		t.Fatal("lock leak")
	}
	a.publishLock(3600).Unlock()
}

func TestWritePhaseAndQueueBudget(t *testing.T) {
	c, _, _ := openQoS0TestCollector(t, t.TempDir())
	frames := []Frame{{Station{"GU", "00", "B0061"}, "EHZ", time.Now().UTC().Truncate(time.Hour), 1, true, []int32{123}}}
	for _, b := range []*RealtimeWriteBudget{{Queue: QueueTimeout}, {Write: WriteTimeout}} {
		err := c.SaveJOPENS(b.Context(t.Context()), frames)
		if !errors.Is(err, context.DeadlineExceeded) {
			t.Fatal(err)
		}
		if strings.Contains(err.Error(), "等待写入锁") != (b.Queue >= QueueTimeout) {
			t.Fatal("incorrect phase", err)
		}
	}
}

func TestBufferedMultiStationCommit(t *testing.T) {
	c, db, root := openQoS0TestCollector(t, t.TempDir())
	hour := time.Now().UTC().Truncate(time.Hour)
	var frames []Frame
	for offset := range 3 {
		for i := range 404 {
			station := Station{"GU", "00", fmt.Sprintf("B%04d", i)}
			frames = append(frames, Frame{station, "EHZ", hour.Add(time.Duration(offset) * time.Second), 1, true, []int32{int32(i + offset)}})
		}
	}
	var r WriteReport
	if err := c.SaveJOPENS(WithWriteReport(t.Context(), &r), frames); err != nil {
		t.Fatal(err)
	}
	var n int
	if err := db.QueryRow("SELECT count(*) FROM wave_direct_hours").Scan(&n); err != nil || n != 404 || r.Added != 1212 {
		t.Fatal(err, n, r)
	}
	for i := range 404 {
		name := archiveName(Key{hour.Unix(), fmt.Sprintf("jopens/GU/00:B%04d", i), "EHZ", 1})
		raw, err := root.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		if actual := len(raw); actual != 632+12 {
			t.Fatalf("len(raw): got %#v, want %#v", actual, 632+12)
		}
		for j := range 3 {
			if actual := little.Uint32(raw[632+j*4:]); actual != math.Float32bits(float32(i+j)) {
				t.Fatalf("little.Uint32(raw[632+j*4:]): got %#v, want %#v", actual, math.Float32bits(float32(i+j)))
			}
		}
	}
}

func TestFailedSACPathIncludesReason(t *testing.T) {
	c, _, root := openQoS0TestCollector(t, t.TempDir())
	hour := time.Now().UTC().Truncate(time.Hour)
	name := archiveName(Key{hour.Unix(), "jopens/GU/00:B0061", "EHZ", 1})
	if err := root.MkdirAll(name, 0750); err != nil {
		t.Fatal(err)
	}
	err := c.SaveJOPENS(t.Context(), []Frame{{Station{"GU", "00", "B0061"}, "EHZ", hour, 1, true, []int32{123}}})
	if err == nil || !strings.Contains(err.Error(), name) || !strings.Contains(err.Error(), "not a regular file") {
		t.Fatal(err)
	}
}

func TestSlowMQTTWriterAllowsJOPENSAndDefersAck(t *testing.T) {
	c, db, root := openQoS0TestCollector(t, t.TempDir())
	start := qos0TestStart()
	hour := start.Truncate(time.Hour)
	ctx, cancel := context.WithCancel(t.Context())
	done := make(chan error, 1)
	ack := make(chan struct{}, 1)
	release, err := c.archive.acquireWriters(ctx, []Key{{Hour: hour.Unix()}}, false)
	if err != nil {
		cancel()
		t.Fatal(err)
	}
	unlocked := false
	go func() { done <- c.runLive(ctx, root) }()
	defer func() {
		if !unlocked {
			release()
		}
		cancel()
		if err := <-done; err != nil {
			t.Error(err)
		}
	}()
	c.Submit(ctx, "AA/F00A/180101AB/U", raw24Packet(start), func() { ack <- struct{}{} })
	deadline := time.Now().Add(4 * time.Second)
	for c.writeSince.Load() == 0 && time.Now().Before(deadline) {
		time.Sleep(5 * time.Millisecond)
	}
	if c.pendingBytes.Load() == 0 || c.writeSince.Load() == 0 {
		t.Fatal("missing memory batch")
	}
	jctx, stop := context.WithTimeout(ctx, 2*time.Second)
	defer stop()
	if err := c.SaveJOPENS(jctx, []Frame{{Station{"GU", "00", "B0061"}, "EHZ", hour, 1, true, []int32{17}}}); err != nil {
		t.Fatal(err)
	}
	select {
	case <-ack:
		t.Fatal("ACK before write")
	default:
	}
	release()
	unlocked = true
	select {
	case <-ack:
	case <-time.After(4 * time.Second):
		t.Fatal("no ACK after unlock")
	}
	var n int
	if err := db.QueryRow("select count(*) from wave_direct_hours").Scan(&n); err != nil || n != 2 {
		t.Fatal(n, err)
	}
}
