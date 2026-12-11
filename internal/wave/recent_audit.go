package wave

import (
	"context"
	"errors"
	"log"
	"math"
	"os"
	"sync/atomic"
	"time"

	"sacmanager/internal/sac"
)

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
