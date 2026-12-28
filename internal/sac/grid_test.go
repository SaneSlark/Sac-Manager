package sac

import (
	"bytes"
	"encoding/binary"
	"math"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestHourlyGridRoundTrip(t *testing.T) {
	g := Grid{Station: "S01", Channel: "BHZ", Hour: time.Date(2024, 12, 31, 23, 0, 0, 0, time.UTC), Rate: 10, Samples: make([]float32, 36000)}
	for i := range g.Samples {
		g.Samples[i] = float32(math.NaN())
	}
	g.Samples[0], g.Samples[32768], g.Samples[35999] = -3, 0, 9
	var out bytes.Buffer
	if err := WriteGrid(&out, g); err != nil {
		t.Fatal(err)
	}
	size := int64(out.Len())
	for index, want := range map[int]float32{1: -3, 2: 9, 56: 2} {
		if actual := math.Float32frombits(binary.LittleEndian.Uint32(out.Bytes()[index*4:])); actual != want {
			t.Fatalf("header statistics: got %#v, want %#v", actual, want)
		}
	}
	h, got, err := ReadGrid(bytes.NewReader(out.Bytes()), size, len(g.Samples))
	if err != nil {
		t.Fatal(err)
	}
	if h.Station != g.Station {
		t.Fatalf("station: got %#v, want %#v", h.Station, g.Station)
	}
	if h.Channel != g.Channel {
		t.Fatalf("channel: got %#v, want %#v", h.Channel, g.Channel)
	}
	if h.Start != g.Hour {
		t.Fatalf("hour: got %#v, want %#v", h.Start, g.Hour)
	}
	for i, want := range g.Samples {
		if math.Float32bits(got[i]) != math.Float32bits(want) {
			t.Fatalf("sample %d: got %v want %v", i, got[i], want)
		}
	}
	path := filepath.Join(t.TempDir(), "grid.sac")
	if err := os.WriteFile(path, out.Bytes(), 0600); err != nil {
		t.Fatal(err)
	}
	f, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	h, err = Read(f)
	if err != nil {
		t.Fatal(err)
	}
	bins, err := Envelope(f, h, 3)
	if err != nil {
		t.Fatal(err)
	}
	if actual := len(bins); actual != 3 {
		t.Fatalf("bins: got %#v, want %#v", actual, 3)
	}
	if bins[0].Min == nil || *bins[0].Min != -3 || bins[1].Min != nil || bins[1].Max != nil || bins[2].Min == nil || *bins[2].Min != 0 || bins[2].Max == nil || *bins[2].Max != 9 {
		t.Fatalf("wrong extrema across missing interval: %+v", bins)
	}
}

func TestInvalidGridInput(t *testing.T) {
	g := Grid{Rate: 1, Hour: time.Date(2025, 1, 1, 0, 0, 0, 0, time.UTC), Samples: []float32{1}}
	if WriteGrid(&bytes.Buffer{}, g) == nil {
		t.Fatal("accepted incomplete hour")
	}
	header := GridHeader(g, 1)
	for _, tc := range []struct {
		name   string
		offset int
		value  uint32
	}{
		{"version", 304, 8}, {"day", 284, 366}, {"hour", 288, 24}, {"zero interval", 0, 0}, {"NaN interval", 0, math.Float32bits(float32(math.NaN()))}, {"uneven", 420, 0}, {"missing samples", 316, 2},
	} {
		t.Run(tc.name, func(t *testing.T) {
			bad := header
			binary.LittleEndian.PutUint32(bad[tc.offset:], tc.value)
			if _, err := ReadPrefix(bytes.NewReader(bad[:]), 636); err == nil {
				t.Fatal("invalid header accepted")
			}
		})
	}
	for _, tc := range []struct {
		size int64
		n    int
	}{{636, 1}, {636, 2}, {637, 1}} {
		if _, _, err := ReadGrid(bytes.NewReader(header[:]), tc.size, tc.n); err == nil {
			t.Fatalf("accepted truncated grid %+v", tc)
		}
	}
}
