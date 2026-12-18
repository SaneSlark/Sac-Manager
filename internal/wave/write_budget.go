package wave

import (
	"context"
	"fmt"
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
	var needed [len(a.publishLocks)]bool
	for _, key := range keys {
		needed[a.publishLockIndex(key.Hour)] = true
	}
	source := 0
	if jopens {
		source = 1
	}
	acquired := 0
	release := func() {
		for i := acquired - 1; i >= 0; i-- {
			if needed[i] {
				a.publishLocks[i].RUnlock()
				a.sourceLocks[i][source].Unlock()
			}
		}
	}
	for i, yes := range needed {
		if !yes {
			continue
		}
		for {
			if err := ctx.Err(); err != nil {
				release()
				return nil, fmt.Errorf("SAC 等待写入锁：%w", err)
			}
			if a.sourceLocks[i][source].TryLock() {
				if a.publishLocks[i].TryRLock() {
					acquired = i + 1
					break
				}
				a.sourceLocks[i][source].Unlock()
			}
			select {
			case <-ctx.Done():
			case <-time.After(10 * time.Millisecond):
			}
		}
	}
	return release, nil
}
