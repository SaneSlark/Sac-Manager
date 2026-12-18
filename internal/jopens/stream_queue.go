package jopens

import (
	"context"
	"sync"
	"sync/atomic"
	"time"
)

// One reader and one writer. Shrinking stops admissions until existing
// packets drain. No reconnect or transfer between channels is necessary.
type streamBuffer struct {
	mu           sync.Mutex
	pendingBytes atomic.Int64
	items        []streamPacket
	head, limit  int
	ready, space chan struct{}
	closed       bool
}

func newStreamBuffer(limit int) *streamBuffer {
	if limit < 1 {
		limit = 4096
	}
	return &streamBuffer{limit: limit, ready: make(chan struct{}, 1), space: make(chan struct{}, 1)}
}

func signalStream(ch chan struct{}) {
	select {
	case ch <- struct{}{}:
	default:
	}
}
func (b *streamBuffer) resize(n int) {
	b.mu.Lock()
	b.limit = n
	b.mu.Unlock()
	signalStream(b.space)
}
func (b *streamBuffer) size() (int, int) {
	if b == nil {
		return 0, 0
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	return len(b.items) - b.head, b.limit
}
func (b *streamBuffer) push(ctx context.Context, p streamPacket) (int, error) {
	for {
		b.mu.Lock()
		n := len(b.items) - b.head
		if n < b.limit {
			b.items = append(b.items, p)
			signalStream(b.ready)
			b.mu.Unlock()
			return n + 1, nil
		}
		b.mu.Unlock()
		select {
		case <-ctx.Done():
			return n, ctx.Err()
		case <-b.space:
		}
	}
}
func (b *streamBuffer) close() {
	b.mu.Lock()
	b.closed = true
	b.mu.Unlock()
	signalStream(b.ready)
}
func (b *streamBuffer) pop() (streamPacket, bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.head == len(b.items) {
		return streamPacket{}, false
	}
	p := b.items[b.head]
	b.items[b.head] = streamPacket{}
	b.head++
	if b.head == len(b.items) {
		b.head = 0
		b.items = b.items[:0]
		if cap(b.items) > 2*b.limit {
			b.items = nil
		}
	} else if b.head >= 1024 && 2*b.head >= len(b.items) {
		b.items = append([]streamPacket(nil), b.items[b.head:]...)
		b.head = 0
	}
	if len(b.items) > b.head || b.closed {
		signalStream(b.ready)
	}
	signalStream(b.space)
	return p, true
}

func (m *Manager) ResizeQueue(n int) {
	if n < 1 {
		return
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.queueLimit = n
	if m.liveQueue != nil {
		m.liveQueue.resize(n)
	}
}

func (m *Manager) noteStreamProgress(c Config, now time.Time) {
	if !c.Realtime {
		m.streamDeadline.Store(0)
		return
	}
	m.streamDeadline.Store(now.Add(max(time.Minute, 2*time.Duration(c.Timeout)*time.Second)).UnixNano())
}

// Health checks must still complete if a configuration update is waiting on SQLite.
func (m *Manager) Stalled(now time.Time) bool {
	deadline := m.streamDeadline.Load()
	return deadline != 0 && now.UnixNano() > deadline
}
