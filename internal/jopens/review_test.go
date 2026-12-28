package jopens

import (
	"bytes"
	"context"
	"encoding/binary"
	"fmt"
	"math"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"sync/atomic"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func highPacket(start time.Time, seq, ms int) []byte {
	b := fixture(start)[:512]
	copy(b, fmt.Sprintf("%06d", seq))
	binary.BigEndian.PutUint16(b[28:], uint16(ms*10))
	binary.BigEndian.PutUint16(b[32:], 4000)
	return b
}
func TestAbsoluteClockAndComplementaryCoverage(t *testing.T) {
	start := time.Date(2020, 1, 1, 0, 0, 0, 0, time.UTC)
	end := start.Add(3 * time.Millisecond)
	a, b := highPacket(start, 1, 0), highPacket(start, 2, 2)
	pair := append(append([]byte{}, a...), b...)
	f, err := decode(pair, testID, start, end)
	if err != nil {
		t.Fatal(err)
	}
	if actual := len(f); actual != 2 {
		t.Fatalf("len(f): got %#v, want %#v", actual, 2)
	}
	if actual := missingPoints(f, start, end); actual != 4 {
		t.Fatalf("missingPoints(f, start, end): got %#v, want %#v", actual, 4)
	}
	solo, err := decode(b, testID, start, end)
	if err != nil {
		t.Fatal(err)
	}
	if !solo[0].Start.Equal(f[1].Start) {
		t.Fatal(err, solo)
	}
	out := newStreamBuffer(2)
	new(streamQueueStats).read(t.Context(), bytes.NewReader(pair), map[string]bool{testID: true}, out)
	if len(out.items) != 2 || !out.items[0].Start.Equal(start) || !out.items[1].Start.Equal(solo[0].Start) {
		t.Fatal("inconsistent stream")
	}
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if calls.Add(1) == 1 {
			w.Write(pair)
		} else {
			w.Write(highPacket(start, 3, 1))
		}
	}))
	defer srv.Close()
	frames, err := fetchCovered(t.Context(), srv.URL+"/", testID, start, end)
	if err != nil {
		t.Fatal(err)
	}
	if actual := len(frames); actual != 3 {
		t.Fatalf("len(frames): got %#v, want %#v", actual, 3)
	}
	if actual := missingPoints(frames, start, end); actual != 0 {
		t.Fatalf("missingPoints(frames, start, end): got %#v, want %#v", actual, 0)
	}
	if actual := calls.Load(); actual != 2 {
		t.Fatalf("calls.Load(): got %#v, want %#v", actual, 2)
	}
}
func TestRebuild4000(t *testing.T) {
	dir := t.TempDir()
	hour := time.Date(2020, 1, 1, 0, 0, 0, 0, time.UTC)
	name := filepath.Join(dir, "input.mseed")
	dest := filepath.Join(dir, "candidate.sac")
	packet := highPacket(hour, 1, 0)
	data := append(append([]byte{}, packet...), packet...)
	data = append(data, highPacket(hour, 2, 2)...)
	if err := os.WriteFile(name, data, 0600); err != nil {
		t.Fatal(err)
	}
	report, err := Rebuild4000(testID, hour, []string{name}, dest)
	if err != nil {
		t.Fatal(err)
	}
	if report.Covered != 8 {
		t.Fatalf("report.Covered: got %#v, want %#v", report.Covered, 8)
	}
	if report.Duplicates != 4 {
		t.Fatalf("report.Duplicates: got %#v, want %#v", report.Duplicates, 4)
	}
	if report.Missing != 14399992 {
		t.Fatalf("report.Missing: got %#v, want %#v", report.Missing, 14399992)
	}
	if report.Conflicts != 0 {
		t.Fatalf("report.Conflicts: got %#v, want %#v", report.Conflicts, 0)
	}
	file, err := os.Open(dest)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	h, x, err := sac.ReadGrid(file, 57600632, 14400000)
	if err != nil {
		t.Fatal(err)
	}
	if !h.Start.Equal(hour) || x[0] != 10 || !math.IsNaN(float64(x[4])) || x[8] != 10 {
		t.Fatal(err, h)
	}
	if _, err = Rebuild4000(testID, hour, []string{name}, dest); !os.IsExist(err) {
		t.Fatal(err)
	}
}

func TestCollectionWindowBoundaries(t *testing.T) {
	hour := time.Date(2020, 1, 1, 1, 0, 0, 0, time.UTC)
	for _, tc := range []struct{ start, end, want time.Duration }{
		{-4 * time.Second, 4 * time.Second, 0},
		{0, 6 * time.Minute, 5 * time.Minute},
		{0, time.Second, time.Second},
	} {
		if got := windowEnd(hour.Add(tc.start), hour.Add(tc.end)); !got.Equal(hour.Add(tc.want)) {
			t.Fatalf("window %+v ended at %v", tc, got)
		}
	}
}

func TestFailureLedger(t *testing.T) {
	start := time.Date(2020, 1, 1, 0, 0, 0, 0, time.UTC)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write(fixture(start)) }))
	defer srv.Close()
	db, err := state.Open(filepath.Join(t.TempDir(), "tmp.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	var writes atomic.Int32
	m, err := New(t.Context(), db, func(context.Context, []wave.Frame) error {
		if writes.Add(1) == 1 {
			return fmt.Errorf("write failure")
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	cfg := Config{Address: srv.URL, Channels: []string{testID}, Interval: 60}
	if err = m.History(cfg, start, start.Add(4*time.Second)); err != nil {
		t.Fatal(err)
	}
	m.workers.Wait()
	var n int
	if err = db.QueryRow("SELECT count(*) FROM jopens_gaps").Scan(&n); err != nil || n != 0 || writes.Load() != 2 {
		t.Fatal(n, err, m.Status().History)
	}
	if err = m.History(cfg, start, start.Add(6*time.Second)); err != nil {
		t.Fatal(err)
	}
	m.workers.Wait()
	if err = db.QueryRow("SELECT attempts FROM jopens_gaps WHERE missing=2").Scan(&n); err != nil || n != 3 {
		t.Fatal(n, err, m.Status().History)
	}
	if err = m.History(cfg, start, start.Add(6*time.Second)); err != nil {
		t.Fatal(err)
	}
	m.workers.Wait()
	if m.Status().History.Failed != 3 {
		t.Fatal("new job inherited previous failures", m.Status().History)
	}
}

func TestScheduledRetryAfterRestart(t *testing.T) {
	start := time.Date(2020, 1, 1, 0, 0, 0, 0, time.UTC)
	end := start.Add(4 * time.Second)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write(fixture(start)) }))
	defer srv.Close()
	db, err := state.Open(filepath.Join(t.TempDir(), "scheduled.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	base := srv.URL + "/"
	ctx := t.Context()
	m, err := New(ctx, db, nil)
	if err != nil {
		t.Fatal(err)
	}
	if err = m.recordResult(ctx, base, testID, start, end, true, "delayed", -1); err != nil {
		t.Fatal(err)
	}
	next := end.Add(time.Minute)
	if err = m.recordResult(ctx, base, testID, end, next, true, "", 0); err != nil {
		t.Fatal(err)
	}
	m.Close()
	m, err = New(ctx, db, func(context.Context, []wave.Frame) error { return nil })
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	m.scheduledStats = make(map[string]ChannelStats)
	if err = m.retryAuto(ctx, Config{Address: base, Scheduled: []string{testID}}); err != nil {
		t.Fatal(err)
	}
	var gaps int
	var cursor int64
	if err = db.QueryRow("SELECT (SELECT count(*) FROM jopens_gaps),until_time FROM jopens_cursor").Scan(&gaps, &cursor); err != nil || gaps != 0 || cursor != next.Unix() {
		t.Fatal(gaps, cursor, err)
	}
}

func TestResumeMidWindow(t *testing.T) {
	const other = "GU.B0062.00.EHZ"
	start := time.Date(2020, 1, 1, 0, 0, 0, 0, time.UTC)
	var first atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b := fixture(start)
		if bytes.Contains([]byte(r.URL.Path), []byte(other)) {
			copy(b[8:], "B0062")
		} else {
			first.Add(1)
		}
		w.Write(b)
	}))
	defer srv.Close()
	db, err := state.Open(filepath.Join(t.TempDir(), "job.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	save := func(context.Context, []wave.Frame) error { return nil }
	m, err := New(t.Context(), db, save)
	if err != nil {
		t.Fatal(err)
	}
	wait := make(chan struct{}, 1)
	m.HistorySpace = func() error {
		if first.Load() > 0 {
			wait <- struct{}{}
			return fmt.Errorf("wait")
		}
		return nil
	}
	if err = m.History(Config{Address: srv.URL, Channels: []string{testID, other}, Interval: 60}, start, start.Add(4*time.Second)); err != nil {
		t.Fatal(err)
	}
	select {
	case <-wait:
	case <-time.After(3 * time.Second):
		t.Fatal("no checkpoint")
	}
	m.Close()
	m, err = New(t.Context(), db, save)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	if !m.Status().History.Resumable {
		t.Fatal("checkpoint not restored")
	}
	if err = m.ResumeHistory(); err != nil {
		t.Fatal(err)
	}
	m.workers.Wait()
	if h := m.Status().History; first.Load() != 1 || h.Samples != 8 || h.Resumable {
		t.Fatal(h, first.Load())
	}
}

func TestBoundedTiming(t *testing.T) {
	start := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	// Three, five and four samples. The middle record has a one-tick gap
	// before it and the same overlap at its end.
	packet := func(seq, ms, n int) []byte {
		b := highPacket(start, seq, ms)
		binary.BigEndian.PutUint16(b[30:], uint16(n))
		b[52] = 3
		for i := range n {
			binary.BigEndian.PutUint32(b[64+i*4:], uint32(10*seq+i))
		}
		return b
	}
	for _, tc := range []struct {
		name            string
		seq, ms         int
		precise, adjust bool
	}{
		{"closed", 3, 2, false, true}, {"break", 4, 2, false, false}, {"unmatched", 3, 3, false, false}, {"precise", 3, 2, true, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			a, b, c := packet(1, 0, 3), packet(2, 1, 5), packet(tc.seq, tc.ms, 4)
			if tc.precise {
				b[51] = 56
				binary.BigEndian.PutUint16(b[56:], 1001)
			}
			frames, err := decode(slices.Concat(a, b, c), testID, start, start.Add(5*time.Millisecond))
			if err != nil {
				t.Fatal(err)
			}
			if actual := len(frames); actual != 3 {
				t.Fatalf("len(frames): got %#v, want %#v", actual, 3)
			}
			want := time.Millisecond
			if tc.adjust {
				want = 750 * time.Microsecond
			}
			if frames[1].Start.Sub(start) != want || !slices.Equal(frames[1].Samples, []int32{20, 21, 22, 23, 24}) {
				t.Fatal(frames)
			}
			var stats ChannelStats
			for _, f := range frames {
				stats.noteLive(f, "")
			}
			if tc.adjust && (stats.Gaps != 0 || stats.Overlaps != 0) {
				t.Fatal(stats)
			}
			if !tc.adjust && stats.Gaps == 0 {
				t.Fatal(stats)
			}
		})
	}
	var window packetWindow
	var got []wave.Frame
	emit := func(f wave.Frame) { got = append(got, f) }
	for i, b := range [][]byte{packet(1, 0, 3), packet(2, 1, 5), packet(3, 2, 4)} {
		f, _, err := record(b, testID)
		if err != nil {
			t.Fatal(err)
		}
		if window.accept(timing(b, f), f, emit) != 0 {
			t.Fatal("corrected after timeout")
		}
		if i == 1 {
			window.drain(emit)
		}
	}
	// A fresh run waits for its own timing evidence after the timeout.
	if actual := window.drain(emit); actual != 0 {
		t.Fatalf("window.drain(emit): got %#v, want %#v", actual, 0)
	}
	if actual := len(got); actual != 3 {
		t.Fatalf("len(got): got %#v, want %#v", actual, 3)
	}
	if actual := got[1].Start.Sub(start); actual != time.Millisecond {
		t.Fatalf("got[1].Start.Sub(start): got %#v, want %#v", actual, time.Millisecond)
	}
}
