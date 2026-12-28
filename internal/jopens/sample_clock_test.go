package jopens

import (
	"encoding/binary"
	"testing"
	"time"

	"sacmanager/internal/wave"
)

// Check every placement across a full hour and both edges. None of the
// coarse starts is allowed to round the accumulated position back to ms.
func TestCountedHour(t *testing.T) {
	hour := time.Date(2026, 12, 14, 1, 0, 0, 0, time.UTC)
	for _, rate := range []int{250, 500, 1000, 2000, 4000} {
		tick := time.Second / time.Duration(rate)
		start := hour.Add(-19 * tick)
		var w packetWindow
		var sent, seen, inHour int64
		emit := func(f wave.Frame) {
			want := start.Add(time.Duration(seen) * tick)
			if !f.Start.Equal(want) || f.Samples[0] != int32(seen) {
				t.Fatalf("%d Hz sample %d: %v want %v", rate, seen, f.Start, want)
			}
			end := seen + int64(len(f.Samples))
			inHour += max(0, min(end, 19+int64(rate)*3600)-max(seen, 19))
			seen = end
		}
		for seq := 999998; sent < int64(rate)*3600+20; seq++ {
			n := 1001
			ts := start.Add(time.Duration(sent) * tick)
			if rate > 1000 {
				ts = ts.Truncate(time.Millisecond)
			}
			f := wave.Frame{Start: ts, Rate: rate, Samples: make([]int32, n)}
			f.Samples[0] = int32(sent)
			p := packetTime{sequence: seq % 1000000, coarse: rate > 1000, start: ts, end: ts.Add(time.Duration(n) * tick)}
			w.accept(p, f, emit)
			sent += int64(n)
		}
		if actual := len(w.pending); actual != 0 {
			t.Fatalf("len(w.pending): got %#v, want %#v", actual, 0)
		}
		if w.clock.next != sent {
			t.Fatalf("w.clock.next: got %#v, want %#v", w.clock.next, sent)
		}
		if seen != sent {
			t.Fatalf("seen: got %#v, want %#v", seen, sent)
		}
		if inHour != int64(rate)*3600 {
			t.Fatalf("inHour: got %#v, want %#v", inHour, int64(rate)*3600)
		}
	}
}

func TestCountedArchiveBoundaries(t *testing.T) {
	base := time.Unix(1700000000, 0)
	for _, offsets := range [][]int{{0, 3, 6, 1, 0, 5, 2, 4, 0}, {0, 0, 0, 0, 0, 4, 4, 4, 4}} {
		w := packetWindow{archive: true}
		var got []int
		emit := func(f wave.Frame) { got = append(got, int(f.Start.Sub(base)/tick4000)) }
		for i, offset := range offsets {
			n := 400
			if i != 4 && i+1 < len(offsets) {
				n += offsets[i+1] - offset
			}
			ts := base.Add(time.Duration(i*400+offset) * tick4000).Truncate(time.Millisecond)
			p := packetTime{start: ts, end: ts.Add(time.Duration(n) * tick4000), sequence: i + 1,
				coarse: true, packed: true, locked: i == 5 && offset == 5}
			w.accept(p, wave.Frame{Rate: 4000, Start: ts, Samples: make([]int32, n)}, emit)
		}
		w.drain(emit)
		if actual := len(got); actual != len(offsets) {
			t.Fatalf("len(got): got %#v, want %#v", actual, len(offsets))
		}
		for i, offset := range offsets {
			if actual := got[i]; actual != i*400+offset {
				t.Fatalf("got[i]: got %#v, want %#v", actual, i*400+offset)
			}
		}
	}
}

func TestCountBeyondInt32(t *testing.T) {
	start := time.Unix(1700000000, 0)
	c := sampleClock{base: start, next: 1<<32 + 7, tick: 250000}
	c.write(wave.Frame{Rate: 4000, Samples: []int32{1, 2, 3}}, func(f wave.Frame) {
		if !f.Start.Equal(start.Add((1<<32 + 7) * 250000)) {
			t.Fatal(f.Start)
		}
	})
	if c.next != 1<<32+10 {
		t.Fatalf("c.next: got %#v, want %#v", c.next, 1<<32+10)
	}
}

func TestCountedBreaks(t *testing.T) {
	start := time.Unix(1700000000, 0)
	for _, reason := range []string{"sequence", "jump", "link", "locked", "rate", "precise", "late"} {
		t.Run(reason, func(t *testing.T) {
			var w packetWindow
			var got []time.Time
			emit := func(f wave.Frame) { got = append(got, f.Start) }
			push := func(p packetTime, rate int) {
				p.end = p.start.Add(wave.SampleOffset(9, rate))
				w.accept(p, wave.Frame{Rate: rate, Start: p.start, Samples: make([]int32, 9)}, emit)
			}
			for i := range 6 {
				push(packetTime{start: start.Add(time.Duration(i*9) * tick4000).Truncate(time.Millisecond), sequence: i + 1, coarse: true}, 4000)
			}
			if w.clock.next != 54 {
				t.Fatal("no continuous sample clock")
			}
			push(w.last, 4000)
			if len(got) != 7 || got[5] != got[6] || w.clock.next != 54 {
				t.Fatal("duplicate advanced the clock")
			}
			p := packetTime{start: start.Add(13 * time.Millisecond), sequence: 7, coarse: true}
			rate := 4000
			switch reason {
			case "sequence":
				p.sequence++
			case "jump":
				p.start = p.start.Add(time.Second)
			case "link":
				p.hasPrevious = true
				p.previous = 99
			case "locked":
				p.locked = true
			case "rate":
				rate = 2000
			case "precise":
				p.coarse = false
				p.start = p.start.Add(123 * time.Microsecond)
			case "late":
				p.start = start
			}
			push(p, rate)
			w.drain(emit)
			if len(got) != 8 || !got[7].Equal(p.start) {
				t.Fatal(got)
			}
		})
	}
}

func TestSteimContinuityEvidence(t *testing.T) {
	b := highPacket(time.Unix(1700000000, 0), 1, 0)
	for _, d0 := range []int{0, 10, 3, -5} {
		b[76] = byte(d0)
		f, p, _, err := timedRecord(b, testID)
		if err != nil {
			t.Fatal(err)
		}
		if p.hasPrevious != (d0 != 0 && d0 != 10) || p.hasPrevious && p.previous != int32(10-d0) || f.Samples[0] != 10 {
			t.Fatal(err, p)
		}
	}
	binary.BigEndian.PutUint16(b[56:], 1001)
	b[51] = 56
	_, p, _, err := timedRecord(b, testID)
	if err != nil {
		t.Fatal(err)
	}
	if p.coarse {
		t.Fatal("precise start not preserved")
	}
}
