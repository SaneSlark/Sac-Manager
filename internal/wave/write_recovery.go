package wave

import (
	"context"
	"os"
	"time"
)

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
