package jopens

import (
	"context"
	"encoding/binary"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestStreamTimeoutFlushesAlignmentWindow(t *testing.T) {
	m := integrityManager(t)
	start := time.Now().UTC().Truncate(time.Hour)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.Contains(r.URL.Path, "login;"):
			http.SetCookie(w, &http.Cookie{Name: "JSESSIONID", Value: "session", Path: "/"})
			fmt.Fprintln(w, "OK login")
		case strings.Contains(r.URL.Path, "retr;"):
			b := fixture(start)[:512]
			binary.BigEndian.PutUint16(b[32:], 4000)
			w.Write(b)
			w.(http.Flusher).Flush()
			<-r.Context().Done()
		}
	}))
	defer srv.Close()
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	c := Config{Address: srv.URL + "/jopens-ws/app/aws/", Username: "reader", Password: "test", Timeout: 5}
	err := m.runStream(ctx, c, "GU.B0061", map[string]bool{testID: true})
	if err == nil || !strings.Contains(err.Error(), "5 秒未收到") {
		t.Fatal(err)
	}
	w, err := m.store.InspectJOPENS(t.Context(), testID, start, start.Add(time.Second), false, false)
	if err != nil {
		t.Fatal(err)
	}
	if w.Expected != 4000 || w.Missing != 3996 || m.Status().Stream.Added != 4 {
		t.Fatalf("timeout lost the buffered packet: %+v, %v", w, err)
	}
}

func TestMixedRateBackfill(t *testing.T) {
	m := integrityManager(t)
	ctx := t.Context()
	start := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	end := start.Add(2 * time.Second)
	seed(t, m, start, 1, []int32{99})
	seed(t, m, start, 2, []int32{1, 2, 3, 4})
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b := fixture(start)
		// The first response covers the requested seconds only at the
		// already complete rate. A wider request supplies the missing rate.
		if calls.Add(1) == 1 {
			binary.BigEndian.PutUint16(b[32:], 2)
		}
		w.Write(b)
	}))
	defer srv.Close()
	opts := fillOptions{}
	_, report, missing, err := m.fill(ctx, srv.URL+"/", testID, start, end, -1, &opts)
	if err != nil {
		t.Fatal(err)
	}
	if actual := calls.Load(); actual != 2 {
		t.Fatalf("calls.Load(): got %#v, want %#v", actual, 2)
	}
	if report.Added != 1 {
		t.Fatalf("report.Added: got %#v, want %#v", report.Added, 1)
	}
	if report.Skipped != 0 {
		t.Fatalf("report.Skipped: got %#v, want %#v", report.Skipped, 0)
	}
	if report.Conflicts != 0 {
		t.Fatalf("report.Conflicts: got %#v, want %#v", report.Conflicts, 0)
	}
	if report.Duplicates != 0 {
		t.Fatalf("report.Duplicates: got %#v, want %#v", report.Duplicates, 0)
	}
	if missing != 0 {
		t.Fatalf("missing: got %#v, want %#v", missing, 0)
	}
	if opts.expected != 6 {
		t.Fatalf("opts.expected: got %#v, want %#v", opts.expected, 6)
	}
	if opts.before != 5 {
		t.Fatalf("opts.before: got %#v, want %#v", opts.before, 5)
	}
	if opts.after != 6 {
		t.Fatalf("opts.after: got %#v, want %#v", opts.after, 6)
	}
	_, report, missing, err = m.fill(ctx, srv.URL+"/", testID, start, end, -1)
	if err != nil {
		t.Fatal(err)
	}
	if actual := calls.Load(); actual != 2 {
		t.Fatalf("calls.Load(): got %#v, want %#v", actual, 2)
	}
	if report.Skipped != 1 {
		t.Fatalf("report.Skipped: got %#v, want %#v", report.Skipped, 1)
	}
	if missing != 0 {
		t.Fatalf("missing: got %#v, want %#v", missing, 0)
	}
	// The next two seconds are missing at both rates. AWS only has 1 Hz.
	_, report, missing, err = m.fill(ctx, srv.URL+"/", testID, end, end.Add(2*time.Second), 0)
	if err != nil {
		t.Fatal(err)
	}
	if report.Added != 2 {
		t.Fatalf("report.Added: got %#v, want %#v", report.Added, 2)
	}
	if missing != 4 {
		t.Fatalf("missing: got %#v, want %#v", missing, 4)
	}
}

func TestHistoryRetryCheckpoint(t *testing.T) {
	m := integrityManager(t)
	start := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write(fixture(start)) }))
	defer srv.Close()
	var visits atomic.Int32
	m.HistorySpace = func() error {
		if visits.Add(1) == 3 {
			m.StopHistory()
		}
		return nil
	}
	if err := m.History(Config{Address: srv.URL, Channels: []string{testID}}, start, start.Add(6*time.Second)); err != nil {
		t.Fatal(err)
	}
	m.workers.Wait()
	_, p, err := m.loadJob()
	if err != nil {
		t.Fatal(err)
	}
	if p.Failed != 2 {
		t.Fatalf("p.Failed: got %#v, want %#v", p.Failed, 2)
	}
	if p.DoneSeconds != 6 {
		t.Fatalf("p.DoneSeconds: got %#v, want %#v", p.DoneSeconds, 6)
	}
	if p.Added != 4 {
		t.Fatalf("p.Added: got %#v, want %#v", p.Added, 4)
	}
	if err = m.ResumeHistory(); err != nil {
		t.Fatal(err)
	}
	m.workers.Wait()
	var attempts int
	if err = m.db.QueryRow("SELECT attempts FROM jopens_gaps").Scan(&attempts); err != nil {
		t.Fatal(err)
	}
	h := m.Status().History
	if attempts != 3 || h.Failed != attempts || h.DoneSeconds != 6 || h.Expected != 6 || h.Added != 4 || h.Resumable {
		t.Fatal(attempts, h)
	}
}

func TestRetryAutoFiltersBeforeLimit(t *testing.T) {
	m := integrityManager(t)
	ctx := t.Context()
	const shared = "GU.B0062.00.EHZ"
	start := time.Now().UTC().Truncate(time.Minute).Add(-10 * time.Minute)
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		w.Write(fixture(start.Add(16 * time.Second)))
	}))
	defer srv.Close()
	c := Config{Realtime: true, Enabled: true, Address: srv.URL + "/", Interval: 10, Repair: RepairPolicy{Grace: 3600}, Channels: []string{shared}, Scheduled: []string{testID, shared}}
	m.scheduledStats = map[string]ChannelStats{}
	for i := range 17 {
		id := shared
		if i == 16 {
			id = testID
		}
		b := start.Add(time.Duration(i) * time.Second)
		if err := m.recordResult(ctx, c.Address, id, b, b.Add(time.Second), true, "gap", -1); err != nil {
			t.Fatal(err)
		}
	}
	if err := m.retryAuto(ctx, c); err != nil {
		t.Fatal(err)
	}
	var blocked int
	if err := m.db.QueryRow("SELECT count(*) FROM jopens_gaps WHERE channel=? AND attempts=1", shared).Scan(&blocked); err != nil {
		t.Fatal(err)
	}
	if actual := calls.Load(); actual != 1 {
		t.Fatalf("calls.Load(): got %#v, want %#v", actual, 1)
	}
	if blocked != 16 {
		t.Fatalf("blocked: got %#v, want %#v", blocked, 16)
	}
}

func TestMiniSEEDDay366(t *testing.T) {
	for _, year := range []int{2024, 2025, 2100} {
		b := fixture(time.Date(year, 1, 1, 0, 0, 0, 0, time.UTC))
		binary.BigEndian.PutUint16(b[22:], 366)
		f, _, err := record(b, testID)
		if year == 2024 {
			if err != nil {
				t.Fatal(err)
			}
			if actual := f.Start.Year(); actual != year {
				t.Fatalf("f.Start.Year(): got %#v, want %#v", actual, year)
			}
			if actual := f.Start.YearDay(); actual != 366 {
				t.Fatalf("f.Start.YearDay(): got %#v, want %#v", actual, 366)
			}
		} else if err == nil {
			t.Fatalf("accepted day 366 of %d as %v", year, f.Start)
		}
	}
}
