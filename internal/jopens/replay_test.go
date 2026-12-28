package jopens

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
)

func TestSyntheticAlignmentReplay(t *testing.T) {
	start := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	dir := t.TempDir()
	var packets []byte
	for i := range 5 {
		packets = append(packets, highPacket(start, i+1, i)...)
	}
	if err := os.WriteFile(filepath.Join(dir, testID+".mseed"), packets, 0600); err != nil {
		t.Fatal(err)
	}
	checkAlignmentReplay(t, dir, start)
}

// Optional local regression check. Use one NET.STA.LOC.CHA.mseed per
// channel, with context on either side of the five-minute test interval.
func TestRecordedAlignment(t *testing.T) {
	dir := os.Getenv("SAC_JOPENS_REPLAY")
	if dir == "" {
		t.Skip("optional local MiniSEED captures")
	}
	start, err := time.ParseInLocation(time.DateTime, os.Getenv("SAC_JOPENS_START"), sac.China)
	if err != nil {
		t.Fatal(err)
	}
	checkAlignmentReplay(t, dir, start)
}

func checkAlignmentReplay(t *testing.T, dir string, start time.Time) {
	t.Helper()
	files, err := filepath.Glob(filepath.Join(dir, "*.mseed"))
	if err != nil {
		t.Fatal(err)
	}
	checked := 0
	end := start.Add(5 * time.Minute)
	for _, path := range files {
		id := strings.TrimSuffix(filepath.Base(path), ".mseed")
		b, e := os.ReadFile(path)
		if e != nil {
			t.Fatal(e)
		}
		frames, e := decode(b, id, start, end)
		if e == noData {
			t.Log(id, "empty")
			continue
		}
		if e != nil {
			t.Fatal(e)
		}
		if len(frames) == 0 {
			t.Fatalf("%s returned no frames", id)
		}
		checked++
		var raw []wave.Frame
		var clocks []packetTime
		for len(b) > 128 {
			f, n, err := record(b, id)
			if err != nil {
				t.Fatal(err)
			}
			clocks = append(clocks, timing(b, f))
			raw = append(raw, f)
			b = b[n:]
		}
		// Original three-record rule, retained here as a comparison baseline.
		for i := 1; i+1 < len(raw); i++ {
			a, b, c := clocks[i-1], clocks[i], clocks[i+1]
			gap := b.start.Sub(a.end)
			if a.coarse && b.coarse && c.coarse && b.sequence == a.sequence+1 && c.sequence == b.sequence+1 && gap > 0 && gap < time.Millisecond && b.end.Sub(c.start) == gap {
				raw[i].Start = b.start.Add(-gap)
			}
		}
		var baseline []wave.Frame
		for _, f := range raw {
			stop := f.Start.Add(time.Duration(len(f.Samples)) * time.Second / time.Duration(f.Rate))
			if !stop.After(start) || !f.Start.Before(end) {
				continue
			}
			if f.Start.Before(start) {
				skip := int((start.Sub(f.Start)*time.Duration(f.Rate) + time.Second - 1) / time.Second)
				f.Samples = f.Samples[skip:]
				f.Start = f.Start.Add(time.Duration(skip) * time.Second / time.Duration(f.Rate))
			}
			baseline = append(baseline, f)
		}
		before, after := missingPoints(baseline, start, end), missingPoints(frames, start, end)
		t.Log(id, "missing before / after", before, after)
		if after > before || frames[0].Rate != 4000 && frames[0].Rate != 2000 && before != after {
			t.Error(id, "coverage regression")
		}
	}
	if checked == 0 {
		t.Fatal("no MiniSEED records overlap the replay window")
	}
}
