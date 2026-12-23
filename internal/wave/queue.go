package wave

import (
	"context"
	"errors"
	"log"
	"os"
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
// The queue defaults to QueueCapacityBytes and can be resized online. Overflow is dropped and counted
// instead of blocking the reader: a blocked reader loses packets for all
// stations, an overflowing one loses only what does not fit. A crash loses
// whatever is still queued (normally well under a second of data); a graceful
// shutdown drains the queue first.
const QueueCapacityBytes = 128 << 20

type queueRecord struct {
	message
	size int64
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
	acks     int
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

// Push copies the payload and publishes the packet with its acknowledgement.
// A rejected packet keeps its acknowledgement outstanding.
func (q *Queue) Push(item message) bool {
	if q == nil || len(item.topic) == 0 || len(item.topic) > protocol.MaxMQTTTopicBytes || len(item.payload) == 0 || len(item.payload) > MaxPacket {
		return false
	}
	start := time.Now()
	size := int64(len(item.topic)+len(item.payload)) + 64
	q.mu.Lock()
	noteMax(&q.waitMax, time.Since(start))
	if q.closed || q.bytes+size > q.maxBytes {
		q.rejected++
		q.mu.Unlock()
		noteMax(&q.pushMax, time.Since(start))
		return false
	}
	item.payload = append([]byte(nil), item.payload...)
	q.seq++
	q.records = append(q.records, queueRecord{message: item, size: size})
	q.bytes += size
	if item.ack != nil {
		q.acks++
	}
	q.mu.Unlock()
	noteMax(&q.pushMax, time.Since(start))
	return true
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
	if record.ack != nil {
		q.acks--
	}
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

func (q *Queue) pendingAcks() int {
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.acks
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

// ResizeQueue retains queued messages and their ACKs even when over budget.
func (c *Collector) ResizeQueue(limit int64) {
	if limit <= 0 || c.queue == nil {
		return
	}
	c.queue.mu.Lock()
	c.queue.maxBytes = limit
	c.queue.mu.Unlock()
}

func (c *Collector) WriteBuffer() (int64, int64, int64) {
	return c.queue.Capacity(), c.pendingBytes.Load(), int64(c.IOPolicy().Bytes)
}

func (c *Collector) WriteStalled(now time.Time) bool {
	deadline := now.Add(-time.Minute).UnixNano()
	if failed := c.failedSince.Load(); failed > 0 && failed < deadline {
		return true
	}
	if since := c.writeSince.Load(); since > 0 && since < deadline {
		return true
	}
	if c.queue == nil {
		return false
	}
	c.queue.mu.Lock()
	defer c.queue.mu.Unlock()
	return c.queue.head < len(c.queue.records) && c.queue.records[c.queue.head].received.UnixNano() < deadline && c.lastWritten.Load() < deadline
}

func (c *Collector) LastReceived() int64 { return c.lastReceived.Load() }

func (q *Queue) Capacity() int64 {
	if q == nil {
		return 0
	}
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.maxBytes
}

// Latency returns the current minute's worst enqueue duration without resetting it.
func (q *Queue) Latency() QueueLatency {
	if q == nil {
		return QueueLatency{}
	}
	return QueueLatency{
		PushMS: q.pushMax.Load() / int64(time.Millisecond),
		WaitMS: q.waitMax.Load() / int64(time.Millisecond),
	}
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

const (
	realtimeWindow    = 30 * time.Second
	realtimeClockLead = 5 * time.Second
	realtimeBatchSize = 16384
	queueTurnSize     = 256
	WriteBufferLimit  = 32 << 20
	batchDelay        = 5 * time.Second
	backfillBatchSize = 1024
	backfillQueueSize = backfillQueueLimit
	liveFlushInterval = 750 * time.Millisecond
	archiveGrace      = 2 * time.Minute
)

func (c *Collector) runLive(ctx context.Context, root *os.Root) error {
	c.publishFrameCache(time.Now())
	flushTicker := time.NewTicker(liveFlushInterval)
	defer flushTicker.Stop()

	realtime := newSegment()
	receipts := make([]writeReceipt, 0, 1024)
	backfill := make([]message, 0, backfillQueueSize)
	var rawCursor int64
	var nextRawReplay time.Time
	var nextWriteRetry, backfillStart, nextReplay time.Time
	lastFlush := time.Now()
	defer c.pendingBytes.Store(0)
	flushRealtime := func(writeCtx context.Context) error {
		if len(receipts) == 0 {
			return nil
		}
		c.liveWriting.Store(true)
		defer c.liveWriting.Store(false)
		if err := c.applyDirect(writeCtx, root, realtime); err != nil {
			return err
		}
		c.finishSACBatch(realtime, receipts)
		c.layoutDeferred.Add(uint64(realtime.deferredReceipts - realtime.deferredOverflow))
		c.layoutOverflow.Add(uint64(realtime.deferredOverflow))
		c.dropped.Add(uint64(realtime.deferredOverflow))
		clear(receipts)
		receipts = receipts[:0]
		realtime = newSegment()
		c.pendingBytes.Store(0)
		lastFlush = time.Now()
		return nil
	}
	flushBackfill := func(writeCtx context.Context, limit int) error {
		count := min(len(backfill), max(limit, 1))
		if count == 0 {
			return nil
		}
		data := newSegment()
		receipts := make([]writeReceipt, count)
		for i, item := range backfill[:count] {
			station, frames, err := c.decodeMessage(item, false)
			if err != nil {
				return err
			}
			data.add(station, item.received, frames)
			receipts[i] = writeReceipt{item: item}
		}
		if err := c.applyDirect(writeCtx, root, data); err != nil {
			return err
		}
		c.finishSACBatch(data, receipts)
		copy(backfill, backfill[count:])
		clear(backfill[len(backfill)-count:])
		backfill = backfill[:len(backfill)-count]
		return nil
	}
	clocks := make(mqttClocks)
	consume := func(item message, writeCtx context.Context) error {
		policy := c.IOPolicy()
		var link int32
		station, frames, err := c.decodeWithLink(item, true, &link)
		receipt := writeReceipt{item: item}
		if errors.Is(err, errRawLayout) {
			receipt.rawDigest = realtime.deferRaw(item, station, item.received)
			realtime.deferredReceipts++
			c.pendingBytes.Store(int64(realtime.bytes))
			receipts = append(receipts, receipt)
			if len(receipts) >= policy.Records || realtime.bytes >= policy.Bytes {
				return flushRealtime(writeCtx)
			}
			return nil
		}
		if err != nil {
			return err
		}
		if len(frames) == 0 {
			if item.ack != nil {
				item.ack()
			}
			return nil
		}
		if len(frames) == 1 && string(item.payload[8:11]) == "MS\x03" {
			item.shift = clocks.align(&frames[0], link, little.Uint32(item.payload[36:40]))
			receipt.item = item
		}
		parts := c.recentFrames.add(station, item.payload, item.received, frames)
		if len(parts) > 0 {
			policy := c.packetPolicy(item)
			parts[0].packet.layout = policy.layout(station)
		}
		c.recentAudit.note(parts)
		if c.diagnostics != nil {
			c.diagnostics.noteDecoded(frames)
		}
		latest := frames[0].Start
		for _, frame := range frames {
			end := frame.Start.Add(SampleOffset(len(frame.Samples)-1, frame.Rate))
			if end.After(latest) {
				latest = end
			}
		}
		if latest.Before(item.received.Add(-realtimeWindow)) || latest.After(item.received.Add(realtimeClockLead)) {
			if len(backfill) == 0 {
				backfillStart = time.Now()
			}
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
		c.pendingBytes.Store(int64(realtime.bytes))
		receipts = append(receipts, receipt)
		if len(receipts) >= policy.Records || realtime.bytes >= policy.Bytes {
			return flushRealtime(writeCtx)
		}
		return nil
	}
	// Yield even when publishers keep the queue nonempty. A turn is not a
	// disk batch: keep partially filled batches across turns.
	consumeQueue := func(writeCtx context.Context) error {
		for range queueTurnSize {
			if err := writeCtx.Err(); err != nil {
				return err
			}
			record, ok := c.queue.Next()
			if !ok {
				return nil
			}
			if c.frameCacheResize.Load() != nil {
				c.maintainFrameCache()
			}
			if err := consume(record.message, writeCtx); err != nil {
				return err
			}
		}
		return nil
	}
	drain := func() error {
		c.submitMu.Lock()
		c.closed = true
		c.submitConditionLocked()
		c.submitMu.Unlock()
		shutdownCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 30*time.Second)
		defer cancel()
		defer func() {
			if left := c.writeRecovery.Len(); left > 0 {
				c.loseFailedWrites(uint64(left))
				log.Printf("SAC write recovery stopped with %d packets still pending", left)
			}
		}()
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
			// Give each pending packet one final attempt, within the shutdown deadline.
			for left := c.writeRecovery.Len(); left > 0; left -= writeRecoveryBatchSize {
				if err := c.retryFailedWrites(shutdownCtx, root, left); err != nil {
					return err
				}
			}
			if err := c.replayCachedGaps(shutdownCtx, root); err != nil {
				log.Printf("SAC cached gap replay during shutdown: %v", err)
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
		// Give a due maintenance tick priority over the coalesced wakeup.
		// Never wait for another publish while there is work in the queue.
		var now time.Time
		select {
		case now = <-flushTicker.C:
		default:
			if c.queue.Len() > 0 {
				c.maintainFrameCache()
				continue
			}
			select {
			case <-c.notify:
				continue
			case <-c.frameCacheWake:
				c.maintainFrameCache()
				continue
			case now = <-flushTicker.C:
			case <-ctx.Done():
				return drain()
			}
		}
		c.publishFrameCache(time.Now())
		policy := c.IOPolicy()
		auditDelay := policy.Delay
		light := len(realtime.Groups) < 64 && c.queue.Len() == 0
		if light && len(backfill) == 0 {
			auditDelay = batchDelay
		}
		var err error
		// Let busy stations accumulate several records per sync. Keep low-volume
		// traffic responsive and bound the oldest pending batch even under load.
		if light || time.Since(lastFlush) >= policy.Delay || realtime.bytes >= policy.Bytes || len(receipts) >= policy.Records {
			err = flushRealtime(ctx)
		}
		c.recentAudit.rotateWithDelay(time.Now(), auditDelay)
		pending := len(backfill)
		if err == nil && pending > 0 && (policy.Delay <= batchDelay || pending >= backfillBatchSize || time.Since(backfillStart) >= min(4*time.Second, policy.Delay/4)) {
			err = flushBackfill(ctx, backfillBatchSize)
		}
		if err == nil && c.writeRecovery.Len() > 0 && c.BacklogBytes() < writeRecoveryIngestMax && !now.Before(nextWriteRetry) {
			retryCtx, cancel := context.WithTimeout(ctx, liveFlushInterval)
			retryErr := c.retryFailedWrites(retryCtx, root, writeRecoveryBatchSize)
			cancel()
			if retryErr != nil && ctx.Err() == nil {
				log.Printf("SAC write recovery: %v", retryErr)
			}
			nextWriteRetry = now.Add(writeRecoveryInterval)
		}
		if err == nil && len(c.cachedGaps) > 0 && c.BacklogBytes() < writeRecoveryIngestMax && (!now.Before(nextReplay) || len(c.cachedGaps) >= 64) {
			if policy.Delay > batchDelay {
				nextReplay = now.Add(3 * time.Second)
			}
			replayCtx, cancel := context.WithTimeout(ctx, liveFlushInterval)
			replayErr := c.replayCachedGaps(replayCtx, root)
			cancel()
			if replayErr != nil && ctx.Err() == nil {
				log.Printf("SAC cached gap replay: %v", replayErr)
			}
		}
		current := c.currentPolicy()
		// Scan old deferred packets once at startup. Only explicit overrides can
		// change the result of a later pass over ambiguous packets.
		canReplay := nextRawReplay.IsZero() || len(current.rawLayouts) > 0
		if err == nil && pending < backfillQueueLimit && c.archive.reader != nil && canReplay && !now.Before(nextRawReplay) {
			cursor, replayErr := c.replayDeferredRaw(ctx, root, rawCursor)
			if replayErr != nil && ctx.Err() == nil {
				log.Printf("deferred RAW backlog: %v", replayErr)
			}
			if replayErr != nil || cursor == 0 {
				nextRawReplay = now.Add(10 * time.Second)
			}
			rawCursor = cursor
		}
		if err != nil {
			if ctx.Err() != nil {
				return drain()
			}
			return err
		}
	}
}

const (
	writeRecoveryBytes     = 16 << 20
	writeRecoveryBatchSize = 32
	writeRecoveryInterval  = 2 * time.Second
	writeRecoveryIngestMax = 4 << 20
)

type writeReceipt struct {
	item      message
	rawDigest string
}

func (c *Collector) finishSACBatch(data *segment, receipts []writeReceipt) uint64 {
	var written uint64
	for _, receipt := range receipts {
		item := receipt.item
		if receipt.rawDigest != "" {
			if data.Deferred[data.rawDigests[receipt.rawDigest]].overflow {
				if item.ack != nil {
					c.acksDropped.Add(1)
				}
				continue
			}
		} else if c.touchesFailedSAC(data, item) {
			if item.ack != nil {
				// The broker still owns the QoS 1 delivery.
				c.dropped.Add(1)
				c.acksDropped.Add(1)
			} else {
				c.keepFailedWrite(item)
			}
			continue
		} else {
			written++
		}
		if item.ack != nil {
			item.ack()
		}
	}
	if written > 0 {
		c.failedSince.Store(0)
	} else if len(data.failedWrites) > 0 {
		c.failedSince.CompareAndSwap(0, time.Now().UnixNano())
	}
	c.recordWritten(written)
	return written
}

func (c *Collector) touchesFailedSAC(data *segment, item message) bool {
	if len(data.failedWrites) == 0 {
		return false
	}
	station, ok := Address(item.topic)
	failedFiles := data.failedWrites[station.Node]
	if !ok || len(failedFiles) == 0 {
		return false
	}
	// Decode again only for stations whose files failed. The original queue payload
	// and receive time are retained until the write outcome is known.
	_, frames, _ := c.decodeMessage(item, false)
	for _, frame := range frames {
		for _, part := range split(frame) {
			if _, failed := failedFiles[archiveName(part.Key)]; failed {
				return true
			}
		}
	}
	return false
}

func (c *Collector) keepFailedWrite(item message) {
	if !c.writeRecovery.Push(item) {
		c.loseFailedWrites(1)
	}
}

func (c *Collector) loseFailedWrites(count uint64) {
	c.dropped.Add(count)
	c.recoveryLost.Add(count)
}

func (c *Collector) retryFailedWrites(ctx context.Context, root *os.Root, limit int) error {
	if c.writeRecovery.Len() == 0 {
		return nil
	}
	var batch [writeRecoveryBatchSize]writeReceipt
	receipts := batch[:0]
	data := newSegment()
	data.retryingWrites = true
	for range min(writeRecoveryBatchSize, limit) {
		record, ok := c.writeRecovery.Next()
		if !ok {
			break
		}
		item := record.message
		station, frames, err := c.decodeMessage(item, false)
		if err != nil || len(frames) == 0 {
			c.loseFailedWrites(1)
			continue
		}
		receipts = append(receipts, writeReceipt{item: item})
		// The first pass already counted the station reception. Existing SAC
		// values survive replay, even if another component already succeeded.
		for _, frame := range frames {
			for _, part := range split(frame) {
				data.addPart(station, part)
			}
		}
	}
	if len(receipts) == 0 {
		return nil
	}
	c.liveWriting.Store(true)
	defer c.liveWriting.Store(false)
	if err := c.applyDirect(ctx, root, data); err != nil {
		for _, receipt := range receipts {
			c.keepFailedWrite(receipt.item)
		}
		return err
	}
	c.writeRecovered.Add(c.finishSACBatch(data, receipts))
	return nil
}
