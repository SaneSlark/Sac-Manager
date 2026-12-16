package jopens

import (
	"time"

	"sacmanager/internal/wave"
)

// One clock per channel and connection (or archive response). next is the
// number of actual samples received since base, not a count of packet times.
type sampleClock struct {
	base time.Time
	next int64
	tick time.Duration
}

func (c *sampleClock) atNext() time.Time {
	return c.base.Add(time.Duration(c.next) * c.tick)
}

func (c *sampleClock) write(f wave.Frame, emit func(wave.Frame)) int {
	start := c.atNext()
	moved := !start.Equal(f.Start)
	f.Start = start
	c.next += int64(len(f.Samples))
	emit(f)
	if moved {
		return 1
	}
	return 0
}

type timedFrame struct {
	frame  wave.Frame
	header packetTime
}

type packetWindow struct {
	archive   bool
	clock     sampleClock
	last      packetTime
	rate      int
	pending   []timedFrame
	heldAt    time.Time
	count     int64
	low, high time.Duration
}

func numbered(a, b packetTime) bool {
	return nextRecord(a.sequence, b.sequence) ||
		(a.sequence > 0 && b.sequence > 0 && a.streamRun != 0 && a.streamRun == b.streamRun)
}

// Millisecond truncation leaves at most rate/1000-1 ticks unresolved.
// Observed 4 KiB JOPENS Steim2 records can lag by up to seven ticks.
// Keep this empirical envelope separate from other formats.
func phaseLimit(t packetTime, tick time.Duration) time.Duration {
	if t.packed {
		return 2*time.Millisecond - tick
	}
	return time.Millisecond - tick
}

// In the 4000 Hz captures most offsets are 0..6 ticks, up to 7 at lock.
// Prefer the earliest origin supported by the most headers. A single
// outlying header must not move the entire run by one or two samples.
func (w *packetWindow) packedOrigin() time.Duration {
	tick := w.clock.tick
	best, bestScore := w.high, len(w.pending)+1
	for phase := w.high; phase >= w.high-2*tick; phase -= tick {
		score := 0
		var count int64
		for _, p := range w.pending {
			limit := 2 * (time.Millisecond - tick)
			if p.header.locked {
				limit += tick
			}
			delta := phase + time.Duration(count)*tick - p.frame.Start.Sub(w.pending[0].frame.Start)
			if delta < 0 || delta > limit {
				score++
			}
			count += int64(len(p.frame.Samples))
		}
		if score < bestScore {
			best, bestScore = phase, score
		}
	}
	return best
}

// Subtract cumulative sample counts from packet times to recover a single
// origin. Once set, no individual timestamp can shift the rest of the run.
func (w *packetWindow) lock(emit func(wave.Frame)) int {
	// A full millisecond step between two otherwise grid-aligned runs
	// cannot be explained by truncation alone. Keep the boundary unless
	// the first difference independently confirms continuity.
	if w.high-w.low >= time.Millisecond {
		grid, unverified := true, false
		for i := 1; i < len(w.pending); i++ {
			p := w.pending[i].header
			step := p.start.Sub(w.pending[i-1].header.end)
			if step%time.Millisecond != 0 {
				grid = false
				break
			}
			if step > 0 && !p.hasPrevious && i >= 2 && i+1 < len(w.pending) {
				unverified = true
			}
		}
		if grid && unverified {
			for _, p := range w.pending {
				emit(p.frame)
			}
			clear(w.pending)
			*w = packetWindow{pending: w.pending[:0], archive: w.archive}
			return 0
		}
	}
	origin := w.high
	if w.last.packed && w.high-w.low > 2*(time.Millisecond-w.clock.tick) {
		origin = w.packedOrigin()
	}
	w.clock.base = w.pending[0].frame.Start.Add(origin)
	w.clock.next = 0
	moved := 0
	for _, p := range w.pending {
		moved += w.clock.write(p.frame, emit)
	}
	clear(w.pending)
	w.pending = w.pending[:0]
	return moved
}

func (w *packetWindow) drain(emit func(wave.Frame)) int {
	moved := 0
	if len(w.pending) > 0 {
		// For unresolved live runs only cancel complementary offsets
		// between fixed endpoints.
		if w.last.packed && len(w.pending) >= 2 {
			moved = w.lock(emit)
		} else {
			moved = w.resolve(emit)
		}
	}
	clear(w.pending)
	*w = packetWindow{pending: w.pending[:0], archive: w.archive}
	return moved
}

func (w *packetWindow) accept(t packetTime, f wave.Frame, emit func(wave.Frame)) int {
	rate := f.Rate
	if time.Second%time.Duration(rate) != 0 {
		moved := w.drain(emit)
		emit(f)
		return moved
	}
	tick := time.Second / time.Duration(rate)
	// A redelivery still goes to the SAC duplicate/conflict check at its
	// original slot. Never advance the counter twice for the same record.
	if w.rate == rate && !w.clock.base.IsZero() && t.sequence >= 0 &&
		t.sequence == w.last.sequence && t.start.Equal(w.last.start) && t.end.Equal(w.last.end) {
		f.Start = w.clock.atNext().Add(-time.Duration(len(f.Samples)) * tick)
		emit(f)
		return 0
	}
	linked := w.rate == rate && numbered(w.last, t) && t.start.After(w.last.start) &&
		t.coarse == w.last.coarse && t.packed == w.last.packed &&
		(!t.hasPrevious || t.previous == w.last.lastSample)
	// A lock indication is a boundary to recheck, never a number of
	// missing samples. Repacked records can signal consecutive boundaries.
	if t.locked && (w.archive && t.packed || !w.last.locked) {
		linked = false
	}
	if linked && !w.clock.base.IsZero() {
		err := w.clock.atNext().Sub(t.start)
		if err == 0 || (t.coarse && err >= 0 && err <= phaseLimit(t, tick)) {
			w.last = t
			return w.clock.write(f, emit)
		}
		linked = false
	}
	if linked && len(w.pending) > 0 {
		phase := t.start.Sub(w.pending[0].frame.Start) - time.Duration(w.count)*tick
		low, high := min(w.low, phase), max(w.high, phase)
		// A span wider than the truncation interval may still close
		// between two fixed headers in the conservative fallback.
		limit := max(phaseLimit(t, tick), 2*(time.Millisecond-tick))
		if w.archive && t.packed && len(w.pending) >= 8 && phase > w.high && phase-w.high <= 2*tick {
			limit += 2 * tick
		}
		if high-low <= limit {
			w.low, w.high = low, high
		} else {
			linked = false
		}
	}
	moved := 0
	if !linked && w.rate != 0 {
		moved = w.drain(emit)
	}
	w.rate, w.last, w.clock.tick = rate, t, tick
	if !t.coarse {
		w.clock.base = t.start
		return moved + w.clock.write(f, emit)
	}
	if len(w.pending) == 0 {
		w.heldAt = time.Now()
	}
	w.pending = append(w.pending, timedFrame{f, t})
	w.count += int64(len(f.Samples))
	// Archive records are already in memory. Use the full continuous run
	// when possible rather than introducing live latency limits into replay.
	if w.archive && t.packed && len(w.pending) < 512 {
		return moved
	}
	// A complete phase span fixes the origin uniquely. Otherwise cap the
	// startup wait and memory. Once locked, emit immediately across hours.
	if len(w.pending) >= 4 && w.high == w.low {
		return moved + w.lock(emit)
	}
	if len(w.pending) >= 4 && w.high-w.low == phaseLimit(t, tick) ||
		len(w.pending) >= maxPending || t.start.Sub(w.pending[0].frame.Start) >= alignmentWindow {
		if !t.packed && w.high-w.low != phaseLimit(t, tick) {
			return moved + w.drain(emit)
		}
		return moved + w.lock(emit)
	}
	return moved
}
