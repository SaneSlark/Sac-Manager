package jopens

import (
	"context"
	"testing"
	"time"
)

func TestLiveQueueResizePreservesOrder(t *testing.T) {
	b := newStreamBuffer(2)
	m := Manager{liveQueue: b}
	ctx, cancel := context.WithTimeout(t.Context(), time.Second)
	defer cancel()
	for _, id := range []string{"A", "B"} {
		if _, err := b.push(ctx, streamPacket{id: id}); err != nil {
			t.Fatal(err)
		}
	}
	m.ResizeQueue(1)
	if n, limit := b.size(); n != 2 || limit != 1 {
		t.Fatal(n, limit)
	}
	done := make(chan error, 1)
	go func() { _, err := b.push(ctx, streamPacket{id: "C"}); done <- err; b.close() }()
	select {
	case <-done:
		t.Fatal("over-budget admission")
	case <-time.After(10 * time.Millisecond):
	}
	m.ResizeQueue(3)
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{"A", "B", "C", ""} {
		select {
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		case <-b.ready:
		}
		p, ok := b.pop()
		if p.id != id || ok != (id != "") {
			t.Fatal(id, p, ok)
		}
	}
}

func TestStreamStall(t *testing.T) {
	var m Manager
	now := time.Now()
	m.noteStreamProgress(Config{}, now.Add(-2*time.Minute))
	if m.Stalled(now) {
		t.Fatal("disabled stream")
	}
	m.noteStreamProgress(Config{Realtime: true}, now.Add(-2*time.Minute))
	if !m.Stalled(now) {
		t.Fatal("stream stall missed")
	}
	m.noteStreamProgress(Config{Realtime: true}, now)
	if m.Stalled(now) {
		t.Fatal("stream did not recover")
	}
}
