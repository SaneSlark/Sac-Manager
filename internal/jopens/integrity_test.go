package jopens

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"

	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func integrityManager(t *testing.T) *Manager {
	t.Helper()
	path := t.TempDir()
	db, err := state.Open(filepath.Join(path, "test.db"), `CREATE TABLE files(id TEXT PRIMARY KEY,project TEXT,source TEXT,name TEXT,relative TEXT,station TEXT,channel TEXT,start TEXT,delta REAL,points INTEGER,size INTEGER,sha TEXT,received INTEGER);
 CREATE TABLE projects(id TEXT PRIMARY KEY,name TEXT NOT NULL);`)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	c, err := wave.NewCollector(db, "field", path, nil, 24*time.Hour, time.Minute, 1<<20)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { c.Close() })
	m, err := NewWithCollector(t.Context(), db, c, nil, false)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(m.Close)
	return m
}
func TestPauseIngestKeepsSubscriptions(t *testing.T) {
	m := integrityManager(t)
	m.PauseIngest(true)
	c := m.Status().Config
	c.Address, c.Username, c.Password = "http://127.0.0.1:1", "test", "test"
	c.Channels, c.Scheduled = []string{testID}, []string{testID}
	c.Realtime, c.Enabled = true, true
	if err := m.Update(t.Context(), c); err != nil {
		t.Fatal(err)
	}
	for _, paused := range []bool{true, false, true} {
		m.PauseIngest(paused)
		status := m.Status()
		if !status.Config.Enabled || !status.Config.Realtime || status.Stream.Enabled == paused || status.Auto.Running == paused || status.Integrity.Running == paused {
			t.Fatalf("paused=%v: %+v", paused, status)
		}
	}
}

func seed(t *testing.T, m *Manager, start time.Time, rate int, samples []int32) {
	t.Helper()
	if err := m.save(t.Context(), []wave.Frame{{Station: wave.Station{Network: "GU", Node: "B0061", Group: "00"}, Channel: "EHZ", Rate: rate, Start: start, Samples: samples}}); err != nil {
		t.Fatal(err)
	}
}

func TestStationBackfillActivity(t *testing.T) {
	m := integrityManager(t)
	start := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	seed(t, m, start, 2, []int32{1})
	for _, tc := range []struct {
		want      string
		scheduled bool
		attempt   int
	}{{"manual", false, -1}, {"automatic", false, 0}, {"", true, -1}} {
		var called atomic.Bool
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			called.Store(true)
			row := m.Stations()[testID]
			if row.Backfill != tc.want || row.Online {
				t.Errorf("got %+v, want %q and offline", row, tc.want)
			}
			http.Error(w, "unavailable", http.StatusServiceUnavailable)
		}))
		m.fill(t.Context(), srv.URL+"/", testID, start, start.Add(time.Second), tc.attempt, &fillOptions{scheduled: tc.scheduled})
		srv.Close()
		if !called.Load() || m.Stations()[testID].Backfill != "" {
			t.Fatalf("invalid activity lifetime for %+v", tc)
		}
	}
}

func TestLateStreamRepairsSnapshot(t *testing.T) {
	m := integrityManager(t)
	ctx := t.Context()
	hour := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	seed(t, m, hour, 1, []int32{0})
	cfg := Config{Channels: []string{testID}, Address: "unused"}
	if err := m.scan(ctx, cfg, hour.Unix()+30); err != nil {
		t.Fatal(err)
	}
	if s := m.Status().Integrity; s.Missing != 29 || s.Partial != 1 {
		t.Fatal(s)
	}
	seed(t, m, hour.Add(time.Second), 1, make([]int32, 29))
	m.refreshChecks(ctx)
	if s := m.Status().Integrity; s.Missing != 0 || s.Complete != 1 || s.Added != 0 {
		t.Fatal(s)
	}
}

func TestRepairFromSAC(t *testing.T) {
	m := integrityManager(t)
	ctx := t.Context()
	hour := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	seed(t, m, hour, 1, []int32{999})
	seed(t, m, hour.Add(3*time.Second), 1, make([]int32, 27))
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		w.Write(fixture(hour))
	}))
	defer srv.Close()
	cfg := Config{Channels: []string{testID, "GU.B9999.00.EHZ"}, Address: srv.URL + "/"}
	if err := m.scan(ctx, cfg, hour.Unix()+30); err != nil {
		t.Fatal(err)
	}
	s := m.Status().Integrity
	if s.Missing != 2 {
		t.Fatalf("s.Missing: got %#v, want %#v", s.Missing, 2)
	}
	if s.Expected != 30 {
		t.Fatalf("s.Expected: got %#v, want %#v", s.Expected, 30)
	}
	if s.Partial != 1 {
		t.Fatalf("s.Partial: got %#v, want %#v", s.Partial, 1)
	}
	if s.Unknown != 1 {
		t.Fatalf("s.Unknown: got %#v, want %#v", s.Unknown, 1)
	}
	ids, _ := json.Marshal(cfg.Channels)
	j, err := m.nextRepair(ctx, cfg.Address, string(ids))
	if err != nil {
		t.Fatal(err)
	}
	used, err := m.runRepair(ctx, cfg.Address, j)
	if err != nil {
		t.Fatal(err)
	}
	if !used || calls.Load() != 1 {
		t.Fatal(err, calls.Load())
	}
	s = m.Status().Integrity
	if s.Added != 2 {
		t.Fatalf("s.Added: got %#v, want %#v", s.Added, 2)
	}
	if s.Missing != 0 {
		t.Fatalf("s.Missing: got %#v, want %#v", s.Missing, 0)
	}
	if s.Complete != 1 {
		t.Fatalf("s.Complete: got %#v, want %#v", s.Complete, 1)
	}
	if s.Unknown != 1 {
		t.Fatalf("s.Unknown: got %#v, want %#v", s.Unknown, 1)
	}
	m.mu.Lock()
	m.status.Config.FetchFull = true
	m.status.Config.Channels = []string{testID}
	m.status.Config.Realtime = true
	m.mu.Unlock()
	for _, auto := range []bool{true, false} {
		p := &m.status.Auto
		if !auto {
			p = &m.status.History
		}
		if !m.collect(ctx, p, cfg.Address, testID, hour, hour.Add(30*time.Second), auto) || p.Skipped != 1 || p.Missing != 0 || calls.Load() != 1 {
			t.Fatal(p, calls.Load())
		}
	}
	var report wave.WriteReport
	if err = m.save(wave.WithWriteReport(ctx, &report), []wave.Frame{{Station: wave.Station{Network: "GU", Node: "B0061", Group: "00"}, Channel: "EHZ", Rate: 1, Start: hour, Samples: []int32{999, 12, 11, 0}}}); err != nil || report.Duplicates != 4 {
		t.Fatal(err, report)
	}
}

func TestRepairQueueExtensionAndMissingSource(t *testing.T) {
	m := integrityManager(t)
	ctx := t.Context()
	hour := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	seed(t, m, hour, 4000, []int32{0, 1})
	seed(t, m, hour.Add(time.Millisecond), 4000, []int32{2})
	w, err := m.store.InspectJOPENS(ctx, testID, hour, hour.Add(time.Second), true, true)
	trace := w.Traces[4000]
	if err != nil {
		t.Fatal(err)
	}
	if trace == nil || w.Missing != 3997 || trace.First != 2 || trace.Last != 4000 || trace.Holes[4] || !trace.Holes[2] {
		t.Fatal(err, w.Missing, trace)
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("OK 0 packets\r\n")) }))
	defer srv.Close()
	base := srv.URL + "/"
	j := repairJob{id: testID, begin: hour.Unix(), end: hour.Unix() + 30}
	if err := m.queue(ctx, base, []repairJob{j}, "", 0); err != nil {
		t.Fatal(err)
	}
	later := j
	later.end += 30
	if err := m.queue(ctx, base, []repairJob{later}, "", 0); err != nil {
		t.Fatal(err)
	}
	if _, err := m.runRepair(ctx, base, j); err != nil {
		t.Fatal(err)
	}
	ids, _ := json.Marshal([]string{testID})
	got, err := m.nextRepair(ctx, base, string(ids))
	if err != nil {
		t.Fatal(err)
	}
	if got != later {
		t.Fatalf("got: got %#v, want %#v", got, later)
	}
	for attempt := 0; attempt < 3; attempt++ {
		later.attempt = attempt
		if _, err := m.runRepair(ctx, base, later); err != nil {
			t.Fatal(err)
		}
	}
	if err := m.repairCounts(ctx, base, string(ids)); err != nil {
		t.Fatal(err)
	}
	if m.status.Integrity.Unresolved != 1 {
		t.Fatalf("m.status.Integrity.Unresolved: got %#v, want %#v", m.status.Integrity.Unresolved, 1)
	}
	if m.status.Integrity.Added != 0 {
		t.Fatalf("m.status.Integrity.Added: got %#v, want %#v", m.status.Integrity.Added, 0)
	}
	cancelCtx, cancel := context.WithCancel(ctx)
	cancel()
	if _, _, _, err := m.fill(cancelCtx, base, testID, hour, hour.Add(time.Second), 0); err == nil {
		t.Fatal("canceled work continued")
	}
}

func TestMonitorOnly4000Hz(t *testing.T) {
	m := integrityManager(t)
	ctx := t.Context()
	c := m.Status().Config
	c.Channels = []string{testID}
	c.Address = "unused"
	c.Repair.Enabled = false
	c.Repair.Period = 10
	m.mu.Lock()
	m.status.Config = c
	m.mu.Unlock()
	start := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	seed(t, m, start, 4000, make([]int32, 39999))
	if err := m.scan(ctx, c, start.Unix()+10); err != nil {
		t.Fatal(err)
	}
	q := m.Health().Quality
	if actual := len(q); actual != 1 {
		t.Fatalf("len(q): got %#v, want %#v", actual, 1)
	}
	if actual := q[0].Expected; actual != 40000 {
		t.Fatalf("q[0].Expected: got %#v, want %#v", actual, 40000)
	}
	if actual := q[0].Missing; actual != 1 {
		t.Fatalf("q[0].Missing: got %#v, want %#v", actual, 1)
	}
	page, err := m.Tasks(ctx, "", "all", 1)
	if err != nil {
		t.Fatal(err)
	}
	if page.Total != 0 {
		t.Fatalf("page.Total: got %#v, want %#v", page.Total, 0)
	}
	seed(t, m, start.Add(9999750*time.Microsecond), 4000, []int32{0})
	m.refreshChecks(ctx)
	if q = m.Health().Quality; len(q) != 1 || q[0].Missing != 0 {
		t.Fatal(q)
	}
}

func TestTaskPriorityAndExclusion(t *testing.T) {
	m := integrityManager(t)
	ctx := t.Context()
	c := m.Status().Config
	c.Address = "unused"
	c.Channels = []string{testID}
	c.Realtime = true
	m.mu.Lock()
	m.status.Config = c
	m.mu.Unlock()
	start := time.Now().Unix()/300*300 - 600
	if err := m.queue(ctx, c.Address, []repairJob{{id: testID, begin: start, end: start + 300}, {id: testID, begin: start + 300, end: start + 600}}, "", 0); err != nil {
		t.Fatal(err)
	}
	if _, err := m.db.Exec("UPDATE jopens_repairs SET due=-1,attempts=3 WHERE begin=?", start); err != nil {
		t.Fatal(err)
	}
	page, err := m.Tasks(ctx, testID, "issues", 1)
	if err != nil {
		t.Fatal(err)
	}
	if page.Total != 1 {
		t.Fatalf("page.Total: got %#v, want %#v", page.Total, 1)
	}
	if actual := page.Items[0].State; actual != "failed" {
		t.Fatalf("page.Items[0].State: got %#v, want %#v", actual, "failed")
	}
	key := page.Items[0].TaskKey
	if err = m.RetryTasks(ctx, []TaskKey{key, key}); err == nil {
		t.Fatal("duplicate accepted")
	}
	if err = m.RetryTasks(ctx, []TaskKey{key}); err != nil {
		t.Fatal(err)
	}
	ids := "[\"" + testID + "\"]"
	j, err := m.claim(ctx, c, ids)
	if err != nil {
		t.Fatal(err)
	}
	if j.begin != start {
		t.Fatalf("j.begin: got %#v, want %#v", j.begin, start)
	}
	if j.attempt != 0 {
		t.Fatalf("j.attempt: got %#v, want %#v", j.attempt, 0)
	}
	if _, err = m.claim(ctx, c, ids); !errors.Is(err, sql.ErrNoRows) {
		t.Fatal(err)
	}
}

func TestDelayedTailAndClosedBucket(t *testing.T) {
	m := integrityManager(t)
	ctx := t.Context()
	start := time.Now().Unix()/300*300 + 300
	policy := m.policy()
	j := liveRepair(testID, start, start+30, policy, time.Time{})
	if j.ready != start+300+int64(policy.Grace) {
		t.Fatalf("j.ready: got %#v, want %#v", j.ready, start+300+int64(policy.Grace))
	}
	ids := "[\"" + testID + "\"]"
	push := func(j repairJob) {
		t.Helper()
		if err := m.queue(ctx, "unused", []repairJob{j}, "", 0); err != nil {
			t.Fatal(err)
		}
	}
	push(j)
	if _, err := m.nextRepair(ctx, "unused", ids); !errors.Is(err, sql.ErrNoRows) {
		t.Fatal(err)
	}
	push(liveRepair(testID, start, start+60, policy, time.Unix(start+61, 0)))
	if got, err := m.nextRepair(ctx, "unused", ids); err != nil || got.end != start+60 {
		t.Fatal(got, err)
	}
	if _, err := m.db.Exec("UPDATE jopens_repairs SET due=?, attempts=2", start+3600); err != nil {
		t.Fatal(err)
	}
	push(liveRepair(testID, start, start+300, policy, time.Time{}))
	if got, err := m.nextRepair(ctx, "unused", ids); err != nil || got.end != start+300 || got.attempt != 0 {
		t.Fatal(got, err)
	}
}

func TestLivePriorityAndScheduledDelay(t *testing.T) {
	c := Config{Enabled: true, Realtime: true, Channels: []string{testID}, Scheduled: []string{testID, "GU.B0062.00.EHZ"}, Repair: defaultPolicy(), Delay: 10}
	if actual := c.SharedCount(); actual != 1 {
		t.Fatalf("c.SharedCount(): got %#v, want %#v", actual, 1)
	}
	if actual := c.scheduleDelay(testID); actual != 30 {
		t.Fatalf("c.scheduleDelay(testID): got %#v, want %#v", actual, 30)
	}
	if actual := c.scheduleDelay(c.Scheduled[1]); actual != 10 {
		t.Fatalf("c.scheduleDelay(c.Scheduled[1]): got %#v, want %#v", actual, 10)
	}
	c.Delay = 300
	if c.scheduleDelay(testID) != 300 {
		t.Fatal("shortened scheduled delay")
	}
	c.Realtime = false
	if c.SharedCount() != 0 || c.shared(testID) {
		t.Fatal("disabled live subscription")
	}
}

func TestManualLiveTailCanPause(t *testing.T) {
	m := integrityManager(t)
	m.mu.Lock()
	m.status.Config.Channels = []string{testID}
	m.status.Config.Realtime = true
	m.mu.Unlock()
	ctx, cancel := context.WithTimeout(t.Context(), 100*time.Millisecond)
	defer cancel()
	end := time.Now().Truncate(time.Second)
	if m.collect(ctx, &m.status.History, "unused", testID, end.Add(-time.Minute), end, false) || ctx.Err() == nil {
		t.Fatal("manual fill did not wait for live input")
	}
	if m.Status().History.DoneSeconds != 0 {
		t.Fatal("advanced an interrupted manual job")
	}
}
