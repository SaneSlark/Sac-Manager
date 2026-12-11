package wave

import (
	"log"
	"time"
)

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
