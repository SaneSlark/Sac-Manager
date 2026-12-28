package jopens

import (
	"context"
	"testing"
	"testing/synctest"
	"time"
)

func TestLiveQueueResizePreservesOrder(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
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
		synctest.Wait()
		select {
		case <-done:
			t.Fatal("over-budget admission")
		default:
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
			if p.id != id {
				t.Fatalf("p.id: got %#v, want %#v", p.id, id)
			}
			if ok != (id != "") {
				t.Fatalf("ok: got %#v, want %#v", ok, id != "")
			}
		}
	})
}

func TestFullQueueCancellation(t *testing.T) {
	b := newStreamBuffer(1)
	_, err := b.push(t.Context(), streamPacket{id: "first"})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	n, err := b.push(ctx, streamPacket{id: "second"})
	if err != context.Canceled {
		t.Fatalf("cancelled push: got %#v, want %#v", err, context.Canceled)
	}
	if n != 1 {
		t.Fatalf("remaining: got %#v, want %#v", n, 1)
	}
	item, ok := b.pop()
	if ok != true {
		t.Fatalf("first item available: got %#v, want %#v", ok, true)
	}
	if item.id != "first" {
		t.Fatalf("first item: got %#v, want %#v", item.id, "first")
	}
	_, ok = b.pop()
	if ok != false {
		t.Fatalf("cancelled item admitted: got %#v, want %#v", ok, false)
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
