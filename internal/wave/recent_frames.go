package wave

import (
	"context"
	"os"
	"time"
	"unsafe"
)

const (
	recentGapQueueSize = 4096
	recentReplayBatch  = 16
	recentReplayPoints = 4096
)

// The collector owns the index. File workers only enqueue gap notices.
// Packets and their index entries are evicted together in receive order.
type recentFrames struct {
	byKey       map[Key]recentFrameList
	first, tail *cachedFrame
	bytes, cap  int64
	packets     int
	evicted     uint64
}

type recentFrameList struct {
	first, tail *cachedFramePart
}

type cachedFrame struct {
	station  Station
	payload  []byte
	received time.Time
	parts    []cachedFramePart
	next     *cachedFrame
	bytes    int64
}

type cachedFramePart struct {
	key      Key
	from, to int
	packet   *cachedFrame
	next     *cachedFramePart
}

type cachedGap struct {
	key      Key
	from, to int
}

func newRecentFrames(capacity int64) *recentFrames {
	return &recentFrames{byKey: make(map[Key]recentFrameList), cap: capacity}
}

func (c *recentFrames) add(station Station, payload []byte, received time.Time, frames []Frame) []cachedFramePart {
	packet := &cachedFrame{station: station, payload: payload, received: received, parts: make([]cachedFramePart, 0, len(frames))}
	identity := station.identity()
	for _, frame := range frames {
		hour, index, _ := sampleGrid(frame.Start, frame.Rate)
		limit := frame.Rate * 3600
		for remaining := len(frame.Samples); remaining > 0; {
			if index == limit {
				hour = hour.Add(time.Hour)
				index = 0
			}
			count := min(remaining, limit-index)
			key := Key{hour.Unix(), identity, frame.Channel, frame.Rate}
			packet.parts = append(packet.parts, cachedFramePart{key: key, from: index, to: index + count, packet: packet})
			index += count
			remaining -= count
		}
	}
	if len(packet.parts) == 0 {
		return nil
	}
	// Account for the allocated payload, packet, and index, with room for
	// allocator rounding and map entries. The payload is the queue's own copy.
	packet.bytes = int64(cap(payload)+len(identity)+64) + int64(unsafe.Sizeof(*packet)) +
		int64(cap(packet.parts))*(int64(unsafe.Sizeof(cachedFramePart{}))+48)
	if packet.bytes > c.cap {
		return nil
	}
	// While a shrink is trimming old entries, keep accepting new frames
	// without increasing usage or evicting the whole cache in this call.
	limit := max(c.cap, c.bytes)
	for packet.bytes > limit-c.bytes {
		c.evict()
	}
	for i := range packet.parts {
		part := &packet.parts[i]
		chain := c.byKey[part.key]
		if chain.tail == nil {
			chain.first = part
		} else {
			chain.tail.next = part
		}
		chain.tail = part
		c.byKey[part.key] = chain
	}
	if c.tail == nil {
		c.first = packet
	} else {
		c.tail.next = packet
	}
	c.tail = packet
	c.bytes += packet.bytes
	c.packets++
	return packet.parts
}

func (c *recentFrames) spanSeconds() int64 {
	if c.first == nil {
		return 0
	}
	return max(0, int64(c.tail.received.Sub(c.first.received)/time.Second))
}

func (c *recentFrames) evict() {
	packet := c.first
	for _, part := range packet.parts {
		chain := c.byKey[part.key]
		chain.first = chain.first.next
		if chain.first == nil {
			delete(c.byKey, part.key)
		} else {
			c.byKey[part.key] = chain
		}
	}
	c.first = packet.next
	if c.first == nil {
		c.tail = nil
	}
	c.bytes -= packet.bytes
	c.packets--
	c.evicted++
}

func (c *Collector) requestCachedGap(key Key, from, to int) {
	select {
	case c.cachedGaps <- cachedGap{key, from, to}:
	default:
		c.cacheGapDrops.Add(1)
	}
}

// addCachedGap builds at most one bounded window. Existing SAC writes replace
// only missing slots, so a normal or late packet can fill the gap first.
func (c *Collector) addCachedGap(data *segment, gap cachedGap) (window, remainder cachedGap) {
	chain := c.recentFrames.byKey[gap.key]
	from := gap.to
	for part := chain.first; part != nil; part = part.next {
		if part.to > gap.from && part.from < gap.to {
			from = min(from, max(gap.from, part.from))
		}
	}
	if from == gap.to {
		return window, remainder
	}
	to := min(gap.to, from+recentReplayPoints)
	if to < gap.to {
		remainder = cachedGap{gap.key, to, gap.to}
	}
	var covered [recentReplayPoints]bool
	points := 0
	for cached := chain.first; cached != nil && points < to-from; cached = cached.next {
		left, right := max(cached.from, from), min(cached.to, to)
		for left < right && covered[left-from] {
			left++
		}
		if left >= right {
			continue
		}
		packet := cached.packet
		frames, err := Decode(packet.station, packet.payload, c.channelMapping, c.layout(packet.station))
		if err != nil {
			continue
		}
		for _, frame := range frames {
			for _, part := range split(frame) {
				if part.Key != gap.key || part.Index != cached.from || part.Index+len(part.Samples) != cached.to {
					continue
				}
				for i := left; i < right; {
					if covered[i-from] {
						i++
						continue
					}
					begin := i
					for i < right && !covered[i-from] {
						covered[i-from] = true
						i++
					}
					points += i - begin
					data.addPart(packet.station, Part{
						Key: part.Key, Index: begin, Samples: part.Samples[begin-part.Index : i-part.Index],
						Locked: part.Locked, Correction: part.Correction,
					})
				}
			}
		}
	}
	if points > 0 {
		window = cachedGap{gap.key, from, to}
	}
	return window, remainder
}

func (c *Collector) replayCachedGaps(ctx context.Context, root *os.Root) error {
	count := min(len(c.cachedGaps), recentReplayBatch)
	if count == 0 {
		return nil
	}
	data := newSegment()
	data.retryingWrites = true
	var windows [recentReplayBatch]cachedGap
	for i := range count {
		window, remaining := c.addCachedGap(data, <-c.cachedGaps)
		windows[i] = window
		if remaining.to > remaining.from {
			c.requestCachedGap(remaining.key, remaining.from, remaining.to)
		}
	}
	if len(data.Groups) == 0 {
		return nil
	}
	c.liveWriting.Store(true)
	defer c.liveWriting.Store(false)
	err := c.applyDirect(ctx, root, data)
	for _, window := range windows[:count] {
		if window.to <= window.from {
			continue
		}
		if _, failed := data.failedWrites[stationNode(window.key.Node)][archiveName(window.key)]; err != nil || failed {
			c.requestCachedGap(window.key, window.from, window.to)
		} else {
			c.cacheReplayed.Add(1)
		}
	}
	return err
}
