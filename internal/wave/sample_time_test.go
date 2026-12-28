package wave

import (
	"encoding/binary"
	"hash/crc32"
	"math"
	"testing"
	"time"
)

func TestNanosecondGrid(t *testing.T) {
	hour := time.Date(2026, 12, 14, 1, 0, 0, 0, time.UTC)
	for _, rate := range []int{250, 500, 1000, 2000, 4000} {
		tick := time.Second / time.Duration(rate)
		for _, i := range []int{-rate * 3600, -1, 0, 1, rate * 3600} {
			edge := SampleOffset(i, rate) + tick/2
			if actual := SampleIndex(edge-1, rate); actual != int64(i) {
				t.Fatalf("SampleIndex(edge-1, rate): got %#v, want %#v", actual, int64(i))
			}
			if actual := SampleIndex(edge, rate); actual != int64(i+1) {
				t.Fatalf("SampleIndex(edge, rate): got %#v, want %#v", actual, int64(i+1))
			}
		}
		f := Frame{Start: hour.Add(-tick + 1), Rate: rate, Samples: []int32{10, 20}}
		p := split(f)
		if actual := len(p); actual != 2 {
			t.Fatalf("len(p): got %#v, want %#v", actual, 2)
		}
		if actual := p[0].Index; actual != rate*3600-1 {
			t.Fatalf("p[0].Index: got %#v, want %#v", actual, rate*3600-1)
		}
		if actual := p[1].Index; actual != 0 {
			t.Fatalf("p[1].Index: got %#v, want %#v", actual, 0)
		}
		if actual := p[1].Key.Hour; actual != hour.Unix() {
			t.Fatalf("p[1].Key.Hour: got %#v, want %#v", actual, hour.Unix())
		}
		if actual := p[0].Correction; actual != 1 {
			t.Fatalf("p[0].Correction: got %#v, want %#v", actual, 1)
		}
	}
}

func TestMQTTClockGuards(t *testing.T) {
	start := time.Unix(0, 0)
	for _, rate := range []int{250, 500, 1000, 2000, 4000} {
		for _, tc := range []struct {
			delta  time.Duration
			link   int32
			locked bool
			want   bool
		}{
			{time.Millisecond, 1, true, true}, {time.Millisecond, 0, true, false}, {time.Millisecond, 2, true, false},
			{time.Millisecond, 1, false, false}, {time.Millisecond + 1, 1, true, false}, {2 * time.Millisecond, 1, true, false},
		} {
			clocks := make(mqttClocks)
			f := Frame{Rate: rate, Start: start, Locked: true, Samples: make([]int32, max(1, rate/1000-1))}
			f.Samples[len(f.Samples)-1] = 10
			clocks.align(&f, 0, 1)
			f.Start = start.Add(tc.delta)
			f.Samples = []int32{11, 12}
			f.Locked = tc.locked
			original := f
			want := time.Duration(0)
			if tc.want && rate > 1000 {
				want = -time.Second / time.Duration(rate)
			}
			if got := clocks.align(&f, tc.link, 2); got != want {
				t.Fatal(rate, tc, got)
			}
			if got := clocks.align(&original, tc.link, 2); got != want {
				t.Fatal("duplicate", got)
			}
			late := original
			late.Start = start
			if clocks.align(&late, 1, 3) != 0 {
				t.Fatal("late packet shifted")
			}
		}
	}
}

func TestMQTTSteimLinkAndReplay(t *testing.T) {
	// A three-sample record followed by a linked record at a coarse hour boundary.
	hour := time.Date(2026, 12, 14, 0, 0, 0, 0, time.UTC)
	packet := make([]byte, 8+44+16)
	packet[0] = 0x55
	little.PutUint16(packet[4:], uint16(len(packet)-8))
	b := packet[8:]
	copy(b, "MS\x03\x04")
	little.PutUint16(b[8:], 2026)
	little.PutUint16(b[10:], uint16(hour.YearDay()))
	b[15], b[33] = 11, 4
	little.PutUint64(b[16:], math.Float64bits(4000))
	little.PutUint32(b[24:], 4)
	little.PutUint32(b[36:], 16)
	b[44] = 1
	binary.BigEndian.PutUint32(b[48:], 11)
	binary.BigEndian.PutUint32(b[52:], 14)
	copy(b[56:], []byte{1, 1, 1, 1})
	little.PutUint32(b[28:], crc32.Checksum(b, castagnoli))
	packet[3] = 255
	for i, v := range packet {
		if i != 3 {
			packet[3] -= v
		}
	}
	item := message{topic: "0/0/180101AB/U", payload: packet, received: hour}
	c := Collector{recentFrames: newRecentFrames(1 << 20), maxPast: time.Hour, maxFuture: time.Hour}
	var d0 int32
	st, frames, err := c.decodeWithLink(item, false, &d0)
	if err != nil {
		t.Fatal(err)
	}
	if actual := len(frames); actual != 1 {
		t.Fatalf("len(frames): got %#v, want %#v", actual, 1)
	}
	if d0 != 1 {
		t.Fatalf("d0: got %#v, want %#v", d0, 1)
	}
	clocks := make(mqttClocks)
	prev := frames[0]
	prev.Start = hour.Add(-time.Millisecond)
	prev.Samples = []int32{8, 9, 10}
	clocks.align(&prev, 0, 1)
	item.shift = clocks.align(&frames[0], d0, little.Uint32(b[28:]))
	if item.shift != -250000 {
		t.Fatalf("item.shift: got %#v, want %#v", item.shift, -250000)
	}
	_, retry, err := c.decodeMessage(item, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(retry) != 1 || !retry[0].Start.Equal(frames[0].Start) {
		t.Fatal("retry", err, retry)
	}
	parts := c.recentFrames.add(st, packet, hour, frames)
	if actual := len(parts); actual != 2 {
		t.Fatalf("len(parts): got %#v, want %#v", actual, 2)
	}
	for _, part := range parts {
		data := newSegment()
		c.addCachedGap(data, cachedGap{part.key, part.from, part.to})
		group := data.Groups[part.key]
		if group == nil || int(little.Uint32(group.Encoded)) != part.from {
			t.Fatal("replay", part)
		}
	}
}
