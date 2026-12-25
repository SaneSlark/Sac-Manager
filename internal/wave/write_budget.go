package wave

import (
	"context"
	"fmt"
	"slices"
	"time"
)

// RealtimeWriteBudget belongs to one live batch, including its retry.
// Historical repairs continue to use their caller's deadline.
type RealtimeWriteBudget struct {
	Queue, Write time.Duration
}
type budgetKey struct{}

func (b *RealtimeWriteBudget) Context(ctx context.Context) context.Context {
	return context.WithValue(ctx, budgetKey{}, b)
}

const QueueTimeout = 30 * time.Second
const WriteTimeout = 60 * time.Second

// A finalizer owns the whole hour exclusively. Live writers can share it
// after serializing by source. reserveLivePaths still enforces file ownership.
func (a *Archive) acquireWriters(ctx context.Context, keys []Key, jopens bool) (func(), error) {
	// Acquire multiple hours in a consistent order, independent of source.
	hours := make([]int64, 0, 2)
	seen := make(map[int64]bool)
	for _, key := range keys {
		if !seen[key.Hour] {
			seen[key.Hour] = true
			hours = append(hours, key.Hour)
		}
	}
	slices.Sort(hours)
	source := 0
	if jopens {
		source = 1
	}
	held := make([]*hourGate, 0, len(hours))
	release := func() {
		for i := len(held) - 1; i >= 0; i-- {
			g := held[i]
			g.publication.RUnlock()
			g.source[source].Unlock()
			a.unpinHour(hours[i])
		}
	}
	for _, hour := range hours {
		g := a.pinHour(hour)
		for {
			if err := ctx.Err(); err != nil {
				a.unpinHour(hour)
				release()
				return nil, fmt.Errorf("SAC 等待写入锁：%w", err)
			}
			if g.source[source].TryLock() {
				if g.publication.TryRLock() {
					held = append(held, g)
					break
				}
				g.source[source].Unlock()
			}
			select {
			case <-ctx.Done():
			case <-time.After(10 * time.Millisecond):
			}
		}
	}
	return release, nil
}
