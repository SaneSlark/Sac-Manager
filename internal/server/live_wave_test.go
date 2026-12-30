package server

import (
	"math"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/config"
	"sacmanager/internal/sac"
	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func TestLiveWaveformAcrossHour(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err = wave.NewArchive(db, "field", dir); err != nil {
		t.Fatal(err)
	}
	s := &Server{db: db, cfg: config.Server{Storage: dir, Direct: &config.Direct{Project: "field"}}}
	hour := time.Date(2026, 12, 29, 0, 0, 0, 0, time.UTC)
	station := wave.Station{Network: "AA", Group: "01", Node: "ABCD"}
	add := func(name, node, channel string, stamp time.Time, samples []float32) {
		t.Helper()
		f, err := os.Create(filepath.Join(dir, name))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if err = sac.WriteGrid(f, sac.Grid{Station: station.Node, Channel: channel, Hour: stamp, Rate: 1, Samples: samples}); err != nil {
			t.Fatal(err)
		}
		if _, err = db.Exec("INSERT INTO wave_hours(project,hour,node,channel,rate,relative) VALUES('field',?,?,?,1,?)", stamp.Unix(), node, channel, name); err != nil {
			t.Fatal(err)
		}
	}
	samples := make([]float32, 3600)
	samples[3599] = 42
	add("prev.sac", "AA/01:ABCD", "EHZ", hour.Add(-time.Hour), samples)
	samples[0], samples[1], samples[2] = -17, float32(math.NaN()), 21
	add("now.sac", "AA/01:ABCD", "EHZ", hour, samples)
	add("other.sac", "AA/02:ABCD", "EHN", hour, samples)
	add("jo-n.sac", "jopens/AA/01:ABCD", "EHN", hour, samples)
	samples[0] = 99
	add("jo-z.sac", "jopens/AA/01:ABCD", "EHZ", hour, samples)
	add("jo-other.sac", "jopens/AA/02:ABCD", "EHZ", hour, samples)
	traces, err := s.liveTraces(t.Context(), station, "", hour.Add(3*time.Second))
	if err != nil || len(traces) != 1 {
		t.Fatalf("traces=%d err=%v", len(traces), err)
	}
	h, tr := traces[0].Header, traces[0].Trace
	if !h.Start.Equal(hour.Add(-57*time.Second)) || h.Points != 60 || h.Channel != "EHZ" || tr.Missing != 1 || len(tr.Gaps) != 1 || tr.Gaps[0] != 58 || tr.Values[56] != 42 || tr.Values[57] != -17 || tr.Values[59] != 21 {
		t.Fatalf("header=%+v trace=%+v", h, tr)
	}
	traces, err = s.liveTraces(t.Context(), station, "EHZ", hour.Add(3*time.Second))
	if err != nil || len(traces) != 1 || traces[0].Header.Channel != "EHZ" || traces[0].Trace.Values[57] != 99 {
		t.Fatalf("JOPENS traces=%+v err=%v", traces, err)
	}
	traces, err = s.liveTraces(t.Context(), station, "", hour.Add(2*time.Hour))
	if err != nil || len(traces) != 0 {
		t.Fatalf("stale traces=%d err=%v", len(traces), err)
	}
}
