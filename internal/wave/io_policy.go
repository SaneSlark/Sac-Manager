package wave

import (
	"context"
	"io"
	"os"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

// A profile is immutable once published. Both live sources use the same
// thresholds, but own separate buffers and flush independently.
type IOPolicy struct {
	Delay                   time.Duration
	Bytes, Records, Handles int
	ArchiveMiB              int
}

var standardIO = IOPolicy{Delay: batchDelay, Bytes: WriteBufferLimit, Records: realtimeBatchSize}

func (c *Collector) IOPolicy() IOPolicy {
	if c != nil {
		if p := c.ioPolicy.Load(); p != nil {
			return *p
		}
	}
	return standardIO
}

func (c *Collector) ConfigureIO(profile string, archiveMiB int) {
	p := standardIO
	switch profile {
	case "balanced":
		p = IOPolicy{Delay: 10 * time.Second, Bytes: 128 << 20, Records: 65536, Handles: 1024}
	case "maximum":
		p = IOPolicy{Delay: 30 * time.Second, Bytes: 256 << 20, Records: 131072, Handles: 2048}
	}
	p.ArchiveMiB = archiveMiB
	p.Handles = handleBudget(p.Handles)
	if c.archive != nil {
		c.archive.handles.resize(p.Handles)
	}
	c.ioPolicy.Store(&p)
}

// Keep one bucket per second so the window is independent of dashboard polling.
type syncCounter struct {
	mu      sync.Mutex
	seconds [60]struct {
		at    int64
		count uint64
	}
}

func (c *syncCounter) record() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.recordAt(time.Now().Unix())
}

func (c *syncCounter) recordAt(now int64) {
	b := &c.seconds[now%60]
	if b.at != now {
		b.at, b.count = now, 0
	}
	b.count++
}

func (c *syncCounter) lastMinute(now int64) uint64 {
	c.mu.Lock()
	defer c.mu.Unlock()
	var recent uint64
	for _, b := range c.seconds {
		if b.at > now-60 && b.at <= now {
			recent += b.count
		}
	}
	return recent
}

type IOStats struct {
	ReadBytes       *uint64 `json:"read_bytes,omitempty"`
	WriteBytes      *uint64 `json:"write_bytes,omitempty"`
	SampleMS        int64   `json:"sample_ms"`
	Handles         int     `json:"handles"`
	Limit           int     `json:"limit"`
	Hits            uint64  `json:"hits"`
	Misses          uint64  `json:"misses"`
	SyncsLastMinute uint64  `json:"syncs_last_minute"`
	Delay           int     `json:"delay_seconds"`
	ArchiveMiB      int     `json:"archive_mib_s"`
}

func (c *Collector) IOStats() IOStats {
	p := c.IOPolicy()
	s := IOStats{Delay: int(p.Delay / time.Second), ArchiveMiB: p.ArchiveMiB}
	if c == nil || c.archive == nil {
		return s
	}
	h := &c.archive.handles
	h.mu.Lock()
	s.Handles, s.Limit, s.Hits, s.Misses = h.lru.Len(), h.limit, h.hits, h.misses
	h.mu.Unlock()
	s.SyncsLastMinute = c.archive.syncCount.lastMinute(time.Now().Unix())
	if runtime.GOOS != "linux" {
		return s
	}
	if raw, err := os.ReadFile("/proc/self/io"); err == nil {
		s.SampleMS = time.Now().UnixMilli()
		for _, line := range strings.Split(string(raw), "\n") {
			key, v, _ := strings.Cut(line, ": ")
			n, err := strconv.ParseUint(v, 10, 64)
			if err != nil {
				continue
			}
			switch key {
			case "read_bytes":
				s.ReadBytes = &n
			case "write_bytes":
				s.WriteBytes = &n
			}
		}
	}
	return s
}

// All targets share a single transfer budget. Pace each chunk before writing
// it to the destination, outside publication locks. Recovery reads are never throttled.
type archivePacer struct {
	mu   sync.Mutex
	next time.Time
}
type pacedSource struct {
	io.ReadSeeker
	ctx context.Context
	c   *Collector
}

func (r pacedSource) Read(buf []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	rate := r.c.IOPolicy().ArchiveMiB
	if rate == 0 {
		return r.ReadSeeker.Read(buf)
	}
	backlog := r.c.BacklogBytes()
	for backlog >= backlogBusyBytes {
		select {
		case <-r.ctx.Done():
			return 0, r.ctx.Err()
		case <-time.After(200 * time.Millisecond):
		}
		backlog = r.c.BacklogBytes()
	}
	bps := int64(rate) << 20
	if r.c.archive != nil && r.c.archive.slowSyncUntil.Load() > time.Now().UnixNano() {
		bps /= 4
	} else if backlog >= writeRecoveryIngestMax || r.c.liveWriting.Load() {
		bps /= 2
	}
	n, err := r.ReadSeeker.Read(buf)
	if n == 0 {
		return n, err
	}
	p := &r.c.archivePace
	p.mu.Lock()
	now := time.Now()
	if p.next.Before(now) {
		p.next = now
	}
	wait := p.next.Sub(now)
	p.next = p.next.Add(time.Duration(int64(n) * int64(time.Second) / bps))
	p.mu.Unlock()
	if wait > 0 {
		select {
		case <-r.ctx.Done():
			return 0, r.ctx.Err()
		case <-time.After(wait):
		}
	}
	return n, err
}
