package jopens

import (
	"bytes"
	"encoding/binary"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"sacmanager/internal/wave"
)

func TestBoundedCapture(t *testing.T) {
	path := filepath.Join(t.TempDir(), testID+".mseed")
	t.Setenv("SAC_JOPENS_CAPTURE", path)
	selected := map[string]bool{testID: true}
	if openCapture(nil) != nil {
		t.Fatal("unselected channel")
	}
	c := openCapture(selected)
	if c == nil {
		t.Fatal("no capture")
	}
	b := highPacket(time.Now(), 1, 0)
	c.remaining = len(b) + 1
	c.add(b)
	b[0] = 'X'
	c.add(b)
	close(c.records)
	<-c.done
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(data) != len(b) || data[0] == 'X' || openCapture(selected) != nil {
		t.Fatal(err, len(data))
	}
}

func TestHighRateCoarseAlignment(t *testing.T) {
	start := time.Date(2026, 12, 14, 0, 0, 0, 0, time.UTC)
	for _, tc := range []struct {
		rate        int
		sizes, want []int
	}{
		{2000, []int{3, 5, 4}, []int{0, 3, 8}},
		// A six-tick boundary needs two opposing, three-tick corrections.
		{4000, []int{5, 14, 5, 8}, []int{0, 5, 19, 24}},
		{4000, []int{11, 2, 11, 8}, []int{0, 11, 13, 24}},
		{1000, []int{1, 3, 2}, []int{0, 2, 4}},
	} {
		var data []byte
		for i, n := range tc.sizes {
			b := highPacket(start, i+1, 2*i)
			binary.BigEndian.PutUint16(b[30:], uint16(n))
			binary.BigEndian.PutUint16(b[32:], uint16(tc.rate))
			b[52] = 3
			data = append(data, b...)
		}
		frames, err := decode(data, testID, start, start.Add(time.Second))
		if err != nil {
			t.Fatal(err)
		}
		if actual := len(frames); actual != len(tc.want) {
			t.Fatalf("len(frames): got %#v, want %#v", actual, len(tc.want))
		}
		for i, f := range frames {
			if actual := f.Start.Sub(start); actual != wave.SampleOffset(tc.want[i], tc.rate) {
				t.Fatalf("f.Start.Sub(start): got %#v, want %#v", actual, wave.SampleOffset(tc.want[i], tc.rate))
			}
			if actual := len(f.Samples); actual != tc.sizes[i] {
				t.Fatalf("len(f.Samples): got %#v, want %#v", actual, tc.sizes[i])
			}
		}
	}
}

func TestPreciseTimestampAtHour(t *testing.T) {
	hour := time.Date(2026, 12, 14, 0, 0, 0, 0, time.UTC)
	b := highPacket(hour, 1, 0)
	b[51] = 56
	binary.BigEndian.PutUint16(b[56:], 1001)
	b[61] = 255 // signed -1 microsecond, must survive decoding
	frames, err := decode(b, testID, hour, hour.Add(time.Second))
	if err != nil {
		t.Fatal(err)
	}
	if actual := len(frames); actual != 1 {
		t.Fatalf("len(frames): got %#v, want %#v", actual, 1)
	}
	if actual := frames[0].Start.Sub(hour); actual != -1000 {
		t.Fatalf("frames[0].Start.Sub(hour): got %#v, want %#v", actual, -1000)
	}
	if actual := len(frames[0].Samples); actual != 4 {
		t.Fatalf("len(frames[0].Samples): got %#v, want %#v", actual, 4)
	}
	if _, err = decode(b, testID, hour.Add(-time.Second), hour); err != noData {
		t.Fatal(err)
	}
	b[61] = 0
	frames, err = decode(b, testID, hour.Add(1), hour.Add(250001))
	if err != nil {
		t.Fatal(err)
	}
	if actual := len(frames); actual != 1 {
		t.Fatalf("len(frames): got %#v, want %#v", actual, 1)
	}
	if actual := frames[0].Start.Sub(hour); actual != 250000 {
		t.Fatalf("frames[0].Start.Sub(hour): got %#v, want %#v", actual, 250000)
	}
	if actual := len(frames[0].Samples); actual != 1 {
		t.Fatalf("len(frames[0].Samples): got %#v, want %#v", actual, 1)
	}
}

// The first and last starts are anchors. The two intermediate records
// need opposite phase corrections. The whole span crosses an hour.
func TestMultiRecordAlignment(t *testing.T) {
	hour := time.Date(2026, 12, 13, 10, 0, 0, 0, time.UTC)
	start := hour.Add(-2 * time.Millisecond)
	packet := func(seq, ms, n int) []byte {
		ts := start.Add(time.Duration(ms) * time.Millisecond)
		b := highPacket(ts, seq, ts.Nanosecond()/1000000)
		b[52] = 3
		binary.BigEndian.PutUint16(b[30:], uint16(n))
		for i := range n {
			binary.BigEndian.PutUint32(b[64+4*i:], uint32(ms*10+i))
		}
		return b
	}
	for _, tc := range []struct {
		name     string
		sizes    []int
		want     []int
		adjusted int
	}{
		{"both directions", []int{3, 6, 3, 4}, []int{0, 3, 9, 12}, 2},
		{"reverse", []int{5, 2, 5, 4}, []int{0, 5, 7, 12}, 2},
		{"unclosed", []int{3, 4, 4, 4}, []int{0, 4, 8, 12}, 0},
		{"full millisecond", []int{8, 4, 4, 4}, []int{0, 4, 8, 12}, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var raw []byte
			for i, n := range tc.sizes {
				raw = append(raw, packet([]int{999998, 999999, 1, 2}[i], i, n)...)
			}
			frames, err := decode(raw, testID, start, hour.Add(time.Millisecond*3))
			if err != nil {
				t.Fatal(err)
			}
			if actual := len(frames); actual != 4 {
				t.Fatalf("len(frames): got %#v, want %#v", actual, 4)
			}
			stream := newStreamBuffer(4)
			new(streamQueueStats).read(t.Context(), bytes.NewReader(raw), map[string]bool{testID: true}, stream)
			stream.close()
			var w packetWindow
			var live []wave.Frame
			emit := func(f wave.Frame) { live = append(live, f) }
			count := 0
			for _, p := range stream.items {
				count += w.accept(p.clock, p.Frame, emit)
			}
			count += w.drain(emit)
			if count != tc.adjusted {
				t.Fatalf("count: got %#v, want %#v", count, tc.adjusted)
			}
			if actual := len(live); actual != len(frames) {
				t.Fatalf("len(live): got %#v, want %#v", actual, len(frames))
			}
			for i, f := range frames {
				want := start.Add(time.Duration(tc.want[i]) * 250 * time.Microsecond)
				if !f.Start.Equal(want) || !live[i].Start.Equal(want) || len(f.Samples) != tc.sizes[i] || !slices.Equal(live[i].Samples, f.Samples) {
					t.Fatal(i, f, live[i])
				}
				for j, x := range f.Samples {
					if x != int32(10*i+j) {
						t.Fatal("sample changed")
					}
				}
			}
			if tc.adjusted > 0 {
				clipped, err := decode(raw, testID, hour, hour.Add(time.Millisecond))
				if err != nil {
					t.Fatal(err)
				}
				if missingPoints(clipped, hour, hour.Add(time.Millisecond)) != 0 {
					t.Fatal(err, clipped)
				}
			}
		})
	}
}

func TestAlignmentBufferLimit(t *testing.T) {
	var w packetWindow
	var starts []time.Time
	emit := func(f wave.Frame) { starts = append(starts, f.Start) }
	start := time.Unix(0, 0)
	for i := range 40 {
		ts := start.Add(time.Duration(i) * time.Millisecond)
		n := 4
		if i == 0 {
			n = 3
		}
		f := wave.Frame{Start: ts, Rate: 4000, Samples: make([]int32, n)}
		clock := packetTime{start: ts, end: ts.Add(time.Duration(n) * 250 * time.Microsecond), sequence: i + 1, coarse: true}
		if w.accept(clock, f, emit) != 0 || len(w.pending) > maxPending {
			t.Fatal(i)
		}
	}
	w.drain(emit)
	if actual := len(starts); actual != 40 {
		t.Fatalf("len(starts): got %#v, want %#v", actual, 40)
	}
	for i, ts := range starts {
		if ts != start.Add(time.Duration(i)*time.Millisecond) {
			t.Fatalf("ts: got %#v, want %#v", ts, start.Add(time.Duration(i)*time.Millisecond))
		}
	}
}

func TestInterleavedStreamAlignment(t *testing.T) {
	start := time.Unix(0, 0).UTC()
	packet := func(seq, ms, n int, other bool) []byte {
		b := highPacket(start, seq, ms)
		b[52] = 3
		binary.BigEndian.PutUint16(b[30:], uint16(n))
		if other {
			copy(b[15:18], "EHN")
		}
		return b
	}
	for _, middle := range []int{2, 8, 0} {
		raw := slices.Concat(packet(1, 0, 3, false), packet(middle, 0, 4, true), packet(3, 1, 5, false), packet(4, 1, 4, true), packet(5, 2, 4, false))
		out := newStreamBuffer(5)
		new(streamQueueStats).read(t.Context(), bytes.NewReader(raw), map[string]bool{testID: true}, out)
		out.close()
		var w packetWindow
		var got []time.Duration
		emit := func(f wave.Frame) { got = append(got, f.Start.Sub(start)) }
		for _, p := range out.items {
			w.accept(p.clock, p.Frame, emit)
		}
		w.drain(emit)
		want := time.Millisecond
		if middle == 2 {
			want = 750 * time.Microsecond
		}
		if !slices.Equal(got, []time.Duration{0, want, 2 * time.Millisecond}) {
			t.Fatal(middle, got)
		}
	}
}

// With fixed outer records every solution has the same net gap. Only
// paired gap/overlap ticks may disappear, never real unmatched samples.
func TestResidualAlignment(t *testing.T) {
	start := time.Unix(0, 0)
	for a := -3; a <= 3; a++ {
		for b := -3; b <= 3; b++ {
			var w packetWindow
			var got []wave.Frame
			emit := func(f wave.Frame) { got = append(got, f) }
			moved := 0
			for i, n := range []int{8 - a, 8 - b, 8} {
				ts := start.Add(time.Duration(i*8) * tick4000)
				f := wave.Frame{Start: ts, Rate: 4000, Samples: make([]int32, n)}
				moved += w.accept(packetTime{start: ts, end: ts.Add(time.Duration(n) * tick4000), coarse: true, sequence: i + 1}, f, emit)
			}
			moved += w.drain(emit)
			if len(got) != 3 || !got[0].Start.Equal(start) || !got[2].Start.Equal(start.Add(16*tick4000)) {
				t.Fatal(a, b, got)
			}
			shift := int(got[1].Start.Sub(start)/tick4000) - 8
			if a*b >= 0 && (moved != 0 || shift != 0) || a*b < 0 && (moved != 1 || (a+shift)*(b-shift) != 0) {
				t.Fatal(a, b, shift, moved)
			}
			if a+shift < min(0, a) || a+shift > max(0, a) || b-shift < min(0, b) || b-shift > max(0, b) {
				t.Fatal(a, b, shift)
			}
		}
	}
}

func TestQueueBackpressurePreservesPackets(t *testing.T) {
	start := time.Unix(0, 0)
	var stats streamQueueStats
	raw := slices.Concat(highPacket(start, 1, 0), highPacket(start, 2, 1))
	ch := newStreamBuffer(1)
	done := make(chan error, 1)
	go func() { done <- stats.read(t.Context(), bytes.NewReader(raw), map[string]bool{testID: true}, ch) }()
	deadline := time.Now().Add(time.Second)
	for stats.peak.Load() == 0 && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	if stats.peak.Load() != 1 {
		t.Fatal("peak not recorded")
	}
	for seq := 1; seq <= 2; seq++ {
		select {
		case <-ch.ready:
			p, ok := ch.pop()
			if !ok || p.clock.sequence != seq {
				t.Fatal(p)
			}
		case <-time.After(time.Second):
			t.Fatal("packet dropped")
		}
	}
	<-done
}
