package wave

import (
	"context"
	"errors"
	"log"
	"math"
	"os"
	"sync/atomic"
	"time"
	"unsafe"

	"sacmanager/internal/sac"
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
	evicted     atomic.Uint64
}

type recentFrameList struct {
	first, tail *cachedFramePart
}

type cachedFrame struct {
	start    time.Time // resolved start common to all components of this packet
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
	if len(frames) > 0 {
		packet.start = frames[0].Start
	}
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
	c.evicted.Add(1)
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
			frame.Start = packet.start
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

const (
	recentAuditPeriod   = 5 * time.Second
	recentAuditPoints   = 8192
	recentAuditMaxBlock = 8192
)

type recentAuditBlock struct {
	key   Key
	block int
}

type recentAudit struct {
	// The collector owns both maps until it hands the older snapshot to the
	// read-only worker. A full period lets normal writes settle first.
	incoming map[recentAuditBlock]cachedGap
	settling map[recentAuditBlock]cachedGap
	ready    chan map[recentAuditBlock]cachedGap
	next     time.Time
	checked  atomic.Uint64
	gaps     atomic.Uint64
	dropped  atomic.Uint64
	failures atomic.Uint64
}

func newRecentAudit() *recentAudit {
	return &recentAudit{
		incoming: make(map[recentAuditBlock]cachedGap),
		ready:    make(chan map[recentAuditBlock]cachedGap, 2),
	}
}

func (a *recentAudit) note(parts []cachedFramePart) {
	for _, part := range parts {
		for from := part.from; from < part.to; {
			block := recentAuditBlock{part.key, from / recentAuditPoints}
			to := min(part.to, (block.block+1)*recentAuditPoints)
			if previous, ok := a.incoming[block]; ok {
				a.incoming[block] = cachedGap{part.key, min(from, previous.from), max(to, previous.to)}
			} else if len(a.incoming) < recentAuditMaxBlock {
				a.incoming[block] = cachedGap{part.key, from, to}
			} else {
				a.dropped.Add(1)
			}
			from = to
		}
	}
}

func (a *recentAudit) rotate(now time.Time) {
	if a.next.IsZero() {
		a.next = now.Add(recentAuditPeriod)
		return
	}
	if now.Before(a.next) {
		return
	}
	if len(a.settling) > 0 {
		select {
		case a.ready <- a.settling:
		default:
			return // Keep the previous snapshot until the worker catches up.
		}
	}
	a.settling = a.incoming
	a.incoming = make(map[recentAuditBlock]cachedGap)
	a.next = now.Add(recentAuditPeriod)
}

func (c *Collector) runRecentAudit(ctx context.Context, root *os.Root) {
	for {
		select {
		case <-ctx.Done():
			return
		case windows := <-c.recentAudit.ready:
			if err := c.auditRecentSAC(ctx, root, windows); err != nil && ctx.Err() == nil {
				c.recentAudit.failures.Add(1)
				log.Printf("SAC periodic cache verification: %v", err)
			}
		}
	}
}

func (c *Collector) auditRecentSAC(ctx context.Context, root *os.Root, windows map[recentAuditBlock]cachedGap) error {
	byFile := make(map[string][]cachedGap)
	var bases []string
	for _, window := range windows {
		base := archiveName(window.key)
		if _, ok := byFile[base]; !ok {
			bases = append(bases, base)
		}
		byFile[base] = append(byFile[base], window)
	}
	names, err := c.archive.directNames(ctx, bases)
	if err != nil {
		return err
	}
	var buffer [4 * recentAuditPoints]byte
	for _, base := range bases {
		for c.BacklogBytes() >= writeRecoveryIngestMax {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(200 * time.Millisecond):
			}
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		name, err := locateDirectName(root, base, names[base])
		if err == nil {
			err = c.auditRecentFile(root, name, byFile[base], buffer[:])
		}
		switch {
		case errors.Is(err, os.ErrNotExist):
			// These ranges came from original frames already in memory.
			// Replay rechecks path ownership and can create a missing file.
			for _, window := range byFile[base] {
				c.offerAuditGap(window.key, window.from, window.to)
			}
		case err != nil:
			c.recentAudit.failures.Add(1)
		}
	}
	return nil
}

func (c *Collector) auditRecentFile(root *os.Root, name string, windows []cachedGap, buffer []byte) error {
	file, err := root.Open(name)
	if err != nil {
		return err
	}
	defer file.Close()
	header, err := sac.Read(file)
	if err != nil {
		return err
	}
	key := windows[0].key
	if header.Station != stationNode(key.Node) || header.Channel != key.Channel ||
		!header.Start.Equal(time.Unix(key.Hour, 0)) || math.Abs(header.Delta-1/float64(key.Rate)) > 1e-7 {
		return errLiveHeader
	}
	for _, window := range windows {
		end := min(window.to, header.Points)
		if end > window.from {
			values := buffer[:4*(end-window.from)]
			if _, err := file.ReadAt(values, sampleOffset(window.from)); err != nil {
				return err
			}
			gapStart := -1
			for index := window.from; index < end; index++ {
				bits := little.Uint32(values[4*(index-window.from):])
				if math.IsNaN(float64(math.Float32frombits(bits))) {
					if gapStart < 0 {
						gapStart = index
					}
				} else if gapStart >= 0 {
					c.offerAuditGap(window.key, gapStart, index)
					gapStart = -1
				}
			}
			if gapStart >= 0 {
				c.offerAuditGap(window.key, gapStart, end)
			}
		}
		if header.Points < window.to {
			c.offerAuditGap(window.key, max(window.from, header.Points), window.to)
		}
		c.recentAudit.checked.Add(1)
	}
	return nil
}

func (c *Collector) offerAuditGap(key Key, from, to int) {
	c.recentAudit.gaps.Add(1)
	c.requestCachedGap(key, from, to)
}

type FrameCacheSnapshot struct {
	Bytes         int64 `json:"bytes"`
	CapacityBytes int64 `json:"capacity_bytes"`
	Packets       int   `json:"packets"`
	SpanSeconds   int64 `json:"span_seconds"`
	UpdatedAt     int64 `json:"updated_at"`
}

type frameCacheResize struct {
	capacity int64
	applied  chan struct{}
}

// ResizeFrameCache applies a validated new capacity on the acquisition worker.
// The returned channel closes after the worker publishes the new capacity.
func (c *Collector) ResizeFrameCache(capacity int64) <-chan struct{} {
	resize := &frameCacheResize{capacity: capacity, applied: make(chan struct{})}
	c.frameCacheResize.Store(resize)
	c.wakeFrameCache()
	return resize.applied
}

func (c *Collector) wakeFrameCache() {
	select {
	case c.frameCacheWake <- struct{}{}:
	default:
	}
}

func (c *Collector) maintainFrameCache() {
	cache := c.recentFrames
	resize := c.frameCacheResize.Swap(nil)
	previousCapacity := cache.cap
	if resize != nil {
		cache.cap = resize.capacity
	} else if cache.bytes <= cache.cap {
		return
	}
	// Yield to acquisition between batches when shrinking a populated cache.
	for range 2048 {
		if cache.bytes <= cache.cap {
			break
		}
		cache.evict()
	}
	c.publishFrameCache(time.Now())
	if resize != nil {
		close(resize.applied)
		if cache.cap != previousCapacity {
			log.Printf("SAC frame cache capacity updated: capacity_bytes=%d", cache.cap)
		}
	}
	if cache.bytes > cache.cap {
		c.wakeFrameCache()
	}
}

func (c *Collector) publishFrameCache(now time.Time) *FrameCacheSnapshot {
	cache := c.recentFrames
	snapshot := &FrameCacheSnapshot{
		Bytes: cache.bytes, CapacityBytes: cache.cap, Packets: cache.packets,
		SpanSeconds: cache.spanSeconds(), UpdatedAt: now.Unix(),
	}
	c.frameCacheView.Store(snapshot)
	return snapshot
}

// Read a published snapshot without locking the acquisition worker or cache.
func (c *Collector) FrameCacheStatus() *FrameCacheSnapshot {
	return c.frameCacheView.Load()
}

func (c *Collector) persistFrameCacheStats(minute int64, snapshot *FrameCacheSnapshot, evicted, replayed, checked, gaps uint64) {
	db := c.archive.db
	if db == nil {
		return
	}
	if _, err := db.Exec(`INSERT INTO wave_frame_cache_stats(minute,bytes,capacity_bytes,packets,span_seconds,
		evicted,replayed_windows,checked_windows,gaps) VALUES(?,?,?,?,?,?,?,?,?)
		ON CONFLICT(minute) DO UPDATE SET bytes=excluded.bytes, capacity_bytes=excluded.capacity_bytes,
		packets=excluded.packets, span_seconds=excluded.span_seconds, evicted=evicted+excluded.evicted,
		replayed_windows=replayed_windows+excluded.replayed_windows, checked_windows=checked_windows+excluded.checked_windows,
		gaps=gaps+excluded.gaps`,
		minute, snapshot.Bytes, snapshot.CapacityBytes, snapshot.Packets, snapshot.SpanSeconds,
		evicted, replayed, checked, gaps); err != nil {
		log.Printf("SAC frame cache stats write failed: %v", err)
	}
	if minute%(60*60) == 0 {
		if _, err := db.Exec(`DELETE FROM wave_frame_cache_stats WHERE minute<?`, minute-24*60*60); err != nil {
			log.Printf("SAC frame cache stats prune failed: %v", err)
		}
	}
}
