package wave

import (
	"sync"
	"sync/atomic"
	"time"

	"sacmanager/internal/protocol"
)

// Queue is the in-memory hand-off between the MQTT callback and the archive
// writer. The callback only copies the packet into the queue, so a slow disk or
// a slow SAC write can never stop it from reading the socket; while a broker
// QoS 0 publish is outstanding every station loses the same window, which is
// why the callback must never wait.
//
// The queue is bounded by QueueCapacityBytes. Overflow is dropped and counted
// instead of blocking the reader: a blocked reader loses packets for all
// stations, an overflowing one loses only what does not fit. A crash loses
// whatever is still queued (normally well under a second of data); a graceful
// shutdown drains the queue first, so upgrades lose nothing.
const QueueCapacityBytes = 128 << 20

type queueRecord struct {
	topic    string
	payload  []byte
	received time.Time
	seq      int64
	size     int64
}

// QueueLatency attributes the worst enqueue wait to the mutex and to the copy.
type QueueLatency struct {
	PushMS int64
	WaitMS int64
}

type Queue struct {
	mu       sync.Mutex
	records  []queueRecord
	head     int
	bytes    int64
	maxBytes int64
	seq      int64
	rejected uint64
	closed   bool

	pushMax atomic.Int64
	waitMax atomic.Int64
}

func NewQueue(maxBytes int64) *Queue {
	if maxBytes <= 0 {
		maxBytes = QueueCapacityBytes
	}
	return &Queue{maxBytes: maxBytes}
}

func noteMax(slot *atomic.Int64, d time.Duration) {
	ns := d.Nanoseconds()
	for {
		old := slot.Load()
		if ns <= old || slot.CompareAndSwap(old, ns) {
			return
		}
	}
}

// Push copies one packet into the queue and returns its sequence number. It
// reports false when the queue is full or closed; callers count that as a drop
// and leave the QoS 1 acknowledgement outstanding.
func (q *Queue) Push(topic string, payload []byte, received time.Time) (int64, bool) {
	if q == nil || len(topic) == 0 || len(topic) > protocol.MaxMQTTTopicBytes || len(payload) == 0 || len(payload) > MaxPacket {
		return 0, false
	}
	start := time.Now()
	size := int64(len(topic)+len(payload)) + 64
	q.mu.Lock()
	noteMax(&q.waitMax, time.Since(start))
	if q.closed || q.bytes+size > q.maxBytes {
		q.rejected++
		q.mu.Unlock()
		noteMax(&q.pushMax, time.Since(start))
		return 0, false
	}
	body := make([]byte, len(payload))
	copy(body, payload)
	q.seq++
	seq := q.seq
	q.records = append(q.records, queueRecord{topic: topic, payload: body, received: received, seq: seq, size: size})
	q.bytes += size
	q.mu.Unlock()
	noteMax(&q.pushMax, time.Since(start))
	return seq, true
}

func (q *Queue) diagnosticCounts() (enqueued, dequeued, rejected uint64, bytes int64) {
	q.mu.Lock()
	defer q.mu.Unlock()
	return uint64(q.seq), uint64(q.seq - int64(len(q.records)-q.head)), q.rejected, q.bytes
}

// Next pops the oldest packet. The returned zero value and false mean the queue
// is momentarily empty.
func (q *Queue) Next() (queueRecord, bool) {
	if q == nil {
		return queueRecord{}, false
	}
	q.mu.Lock()
	defer q.mu.Unlock()
	if q.head >= len(q.records) {
		q.records = q.records[:0]
		q.head = 0
		return queueRecord{}, false
	}
	record := q.records[q.head]
	q.records[q.head] = queueRecord{}
	q.head++
	q.bytes -= record.size
	if q.head == len(q.records) {
		q.records = q.records[:0]
		q.head = 0
		// A drained queue must not keep the peak backlog's memory alive.
		if cap(q.records) > 1<<20 {
			q.records = nil
		}
	} else if q.head >= 4096 && q.head*2 >= len(q.records) {
		kept := append([]queueRecord(nil), q.records[q.head:]...)
		q.records = kept
		q.head = 0
	}
	return record, true
}

func (q *Queue) Bytes() int64 {
	if q == nil {
		return 0
	}
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.bytes
}

func (q *Queue) Len() int {
	if q == nil {
		return 0
	}
	q.mu.Lock()
	defer q.mu.Unlock()
	return len(q.records) - q.head
}

func (q *Queue) Capacity() int64 {
	if q == nil {
		return 0
	}
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.maxBytes
}

// TakeLatency returns the worst enqueue duration since the previous call.
func (q *Queue) TakeLatency() QueueLatency {
	if q == nil {
		return QueueLatency{}
	}
	return QueueLatency{
		PushMS: q.pushMax.Swap(0) / int64(time.Millisecond),
		WaitMS: q.waitMax.Swap(0) / int64(time.Millisecond),
	}
}

// Seal rejects further pushes. Packets already queued stay readable so the
// shutdown drain can archive them.
func (q *Queue) Seal() {
	if q == nil {
		return
	}
	q.mu.Lock()
	q.closed = true
	q.mu.Unlock()
}

// ackQueue keeps QoS 1 acknowledgements until their record is archived. It is
// bounded: an evicted acknowledgement only means the broker redelivers that
// packet later, and sample writes are idempotent.
type ackQueue struct {
	mu      sync.Mutex
	items   []ackEntry
	evicted uint64
}

type ackEntry struct {
	seq int64
	fn  func()
}

func (q *ackQueue) add(seq int64, fn func()) {
	q.mu.Lock()
	defer q.mu.Unlock()
	if len(q.items) >= maxPendingAcks {
		q.items[0].fn = nil
		q.items = q.items[1:]
		q.evicted++
	}
	q.items = append(q.items, ackEntry{seq, fn})
}

func (q *ackQueue) take(seq int64) []func() {
	q.mu.Lock()
	defer q.mu.Unlock()
	var fns []func()
	for len(q.items) > 0 && q.items[0].seq <= seq {
		if q.items[0].fn != nil {
			fns = append(fns, q.items[0].fn)
		}
		q.items = q.items[1:]
	}
	return fns
}

func (q *ackQueue) pending() int {
	q.mu.Lock()
	defer q.mu.Unlock()
	return len(q.items)
}

func (q *ackQueue) dropped() uint64 {
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.evicted
}
