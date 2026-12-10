package wave

import (
	"context"
	"errors"
	"log"
	"os"
	"time"
)

const (
	realtimeWindow    = 30 * time.Second
	realtimeClockLead = 5 * time.Second
	realtimeBatchSize = 1024
	maxLiveSamples    = 16 * 1024 * 1024
	backfillBatchSize = 32
	backfillQueueSize = 128
	liveFlushInterval = 750 * time.Millisecond
	archiveGrace      = 2 * time.Minute
)

type writeReceipt struct {
	ack func()
}

func (c *Collector) acknowledge(receipt writeReceipt) {
	if receipt.ack != nil {
		receipt.ack()
	}
}

func (c *Collector) runLive(ctx context.Context, root *os.Root) error {
	flushTicker := time.NewTicker(liveFlushInterval)
	defer flushTicker.Stop()
	reportTicker := time.NewTicker(time.Minute)
	defer reportTicker.Stop()

	realtime := newSegment()
	receipts := make([]writeReceipt, 0, realtimeBatchSize)
	backfill := make([]message, 0, backfillQueueSize)
	var rawCursor int64
	var nextRawReplay time.Time
	flushRealtime := func(writeCtx context.Context) error {
		if len(receipts) == 0 {
			return nil
		}
		c.liveWriting.Store(true)
		defer c.liveWriting.Store(false)
		failures := c.archive.writeFailures.Load()
		if err := c.archive.applyDirect(writeCtx, root, realtime); err != nil {
			return err
		}
		written := uint64(len(receipts) - realtime.deferredReceipts)
		if c.archive.writeFailures.Load() != failures {
			// The SAC file was skipped after retries: leave QoS 1
			// unacknowledged so the broker redelivers, and count the batch as
			// lost for QoS 0 instead of reporting it as written.
			c.dropped.Add(written)
		} else {
			c.written.Add(written)
			for _, receipt := range receipts {
				c.acknowledge(receipt)
			}
		}
		c.layoutDeferred.Add(uint64(realtime.deferredReceipts - realtime.deferredOverflow))
		c.layoutOverflow.Add(uint64(realtime.deferredOverflow))
		c.dropped.Add(uint64(realtime.deferredOverflow))
		clear(receipts)
		receipts = receipts[:0]
		realtime = newSegment()
		return nil
	}
	flushBackfill := func(writeCtx context.Context, limit int) error {
		count := min(len(backfill), max(limit, 1))
		if count == 0 {
			return nil
		}
		data := newSegment()
		for _, item := range backfill[:count] {
			station, frames, err := c.decodeMessage(item, false)
			if err != nil {
				return err
			}
			data.add(station, item.received, frames)
		}
		failures := c.archive.writeFailures.Load()
		if err := c.archive.applyDirect(writeCtx, root, data); err != nil {
			return err
		}
		if c.archive.writeFailures.Load() != failures {
			c.dropped.Add(uint64(count))
		} else {
			c.written.Add(uint64(count))
			for _, item := range backfill[:count] {
				c.acknowledge(writeReceipt{item.ack})
			}
		}
		copy(backfill, backfill[count:])
		clear(backfill[len(backfill)-count:])
		backfill = backfill[:len(backfill)-count]
		return nil
	}
	consume := func(item message, writeCtx context.Context) error {
		station, frames, err := c.decodeMessage(item, true)
		receipt := writeReceipt{item.ack}
		if errors.Is(err, errRawLayout) {
			realtime.deferRaw(item, station, item.received)
			realtime.deferredReceipts++
			receipts = append(receipts, receipt)
			if len(receipts) >= realtimeBatchSize || realtime.bytes >= maxLiveSamples {
				return flushRealtime(writeCtx)
			}
			return nil
		}
		if err != nil {
			return err
		}
		if len(frames) == 0 {
			c.acknowledge(receipt)
			return nil
		}
		latest := frames[0].Start
		for _, frame := range frames {
			end := frame.Start.Add(time.Duration(len(frame.Samples)-1) * time.Second / time.Duration(frame.Rate))
			if end.After(latest) {
				latest = end
			}
		}
		if latest.Before(item.received.Add(-realtimeWindow)) || latest.After(item.received.Add(realtimeClockLead)) {
			backfill = append(backfill, item)
			// Keep the out-of-order backlog bounded: draining it faster than the
			// flush ticker would is what stops an unlucky station set from
			// growing memory without limit.
			if len(backfill) >= backfillQueueSize {
				if err := flushRealtime(writeCtx); err != nil {
					return err
				}
				return flushBackfill(writeCtx, min(len(backfill), backfillQueueLimit))
			}
			return nil
		}
		realtime.add(station, item.received, frames)
		receipts = append(receipts, receipt)
		if len(receipts) >= realtimeBatchSize || realtime.bytes >= maxLiveSamples {
			return flushRealtime(writeCtx)
		}
		return nil
	}
	// consumeQueue drains every packet currently queued for the archive writer.
	consumeQueue := func(writeCtx context.Context) error {
		for {
			if err := writeCtx.Err(); err != nil {
				return err
			}
			record, ok := c.queue.Next()
			if !ok {
				return nil
			}
			item := message{topic: record.topic, payload: record.payload, received: record.received}
			if ack := c.acks.take(record.seq); len(ack) > 0 {
				item.ack = ack[0]
			}
			if err := consume(item, writeCtx); err != nil {
				return err
			}
		}
	}
	drain := func() error {
		c.submitMu.Lock()
		c.closed = true
		c.submitConditionLocked()
		c.submitMu.Unlock()
		shutdownCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 30*time.Second)
		defer cancel()
		c.submitMu.Lock()
		for c.submitters > 0 {
			c.submitCond.Wait()
		}
		c.submitMu.Unlock()
		c.queue.Seal()
		for {
			if err := consumeQueue(shutdownCtx); err != nil {
				return err
			}
			if c.queue.Len() > 0 {
				continue
			}
			if err := flushRealtime(shutdownCtx); err != nil {
				return err
			}
			for len(backfill) > 0 {
				if err := flushBackfill(shutdownCtx, backfillBatchSize); err != nil {
					return err
				}
			}
			if c.queue.Len() > 0 {
				continue
			}
			return nil
		}
	}

	for {
		if err := consumeQueue(ctx); err != nil {
			if ctx.Err() != nil {
				return drain()
			}
			return err
		}
		var err error
		select {
		case <-c.notify:
		case now := <-flushTicker.C:
			err = flushRealtime(ctx)
			pending := len(backfill)
			if err == nil && pending < backfillQueueLimit {
				err = flushBackfill(ctx, backfillBatchSize)
			}
			if err == nil && pending < backfillQueueLimit && (c.rawLayout != "" || len(c.rawLayouts) > 0) && !now.Before(nextRawReplay) {
				cursor, replayErr := c.replayDeferredRaw(ctx, root, rawCursor)
				if replayErr != nil && ctx.Err() == nil {
					log.Printf("deferred RAW backlog: %v", replayErr)
				}
				if replayErr != nil || cursor == 0 {
					nextRawReplay = now.Add(10 * time.Second)
				}
				rawCursor = cursor
			}
		case <-reportTicker.C:
			c.report(c.acks.pending())
		case <-ctx.Done():
			return drain()
		}
		if err != nil {
			if ctx.Err() != nil {
				return drain()
			}
			return err
		}
	}
}
