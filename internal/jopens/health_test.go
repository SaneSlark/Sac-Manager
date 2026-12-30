package jopens

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func TestMinuteWindow(t *testing.T) {
	m := &Manager{}
	now := time.Date(2026, 12, 13, 0, 0, 21, 0, sac.China)
	for i := 65; i >= 0; i-- {
		if i == 2 {
			continue
		}
		r := m.minuteLocked(now.Add(-time.Duration(i) * time.Minute))
		r.Live.Samples = int64(i)
		r.Auto.Added = int64(i + 100)
	}
	m.rollCounters(now)
	h := m.health.snapshot(now)
	if actual := len(h.History); actual != 59 {
		t.Fatalf("len(h.History): got %#v, want %#v", actual, 59)
	}
	if h.Minutes != 60 {
		t.Fatalf("h.Minutes: got %#v, want %#v", h.Minutes, 60)
	}
	if h.End != now.Truncate(time.Minute).Unix()-60 {
		t.Fatalf("h.End: got %#v, want %#v", h.End, now.Truncate(time.Minute).Unix()-60)
	}
	first, last := h.History[0], h.History[58]
	if first.Live.Samples != 60 {
		t.Fatalf("first.Live.Samples: got %#v, want %#v", first.Live.Samples, 60)
	}
	if last.Minute != h.End {
		t.Fatalf("last.Minute: got %#v, want %#v", last.Minute, h.End)
	}
	if last.Live.Samples != 1 {
		t.Fatalf("last.Live.Samples: got %#v, want %#v", last.Live.Samples, 1)
	}
	if last.Auto.Added != 101 {
		t.Fatalf("last.Auto.Added: got %#v, want %#v", last.Auto.Added, 101)
	}
	if len(m.health.snapshot(now.Add(62*time.Minute)).History) != 0 {
		t.Fatal("stale rows")
	}
}

func TestCurrentLiveRefresh(t *testing.T) {
	m := &Manager{}
	m.status.Stream.Enabled = true
	now := time.Date(2026, 12, 13, 0, 0, 56, 0, sac.China)
	m.minuteLocked(now).Live.Samples = 10
	first := m.health.snapshot(now)
	now = now.Add(3 * time.Second)
	m.minuteLocked(now).Live.Samples += 5
	second := m.health.snapshot(now)
	if first.CurrentLive.Samples != 10 {
		t.Fatalf("first.CurrentLive.Samples: got %#v, want %#v", first.CurrentLive.Samples, 10)
	}
	if second.CurrentLive.Samples != 15 {
		t.Fatalf("second.CurrentLive.Samples: got %#v, want %#v", second.CurrentLive.Samples, 15)
	}
	if actual := len(second.History); actual != 0 {
		t.Fatalf("len(second.History): got %#v, want %#v", actual, 0)
	}
	next := m.health.snapshot(now.Add(3 * time.Second))
	if next.CurrentLive.Samples != 0 {
		t.Fatalf("next.CurrentLive.Samples: got %#v, want %#v", next.CurrentLive.Samples, 0)
	}
	if actual := len(next.History); actual != 1 {
		t.Fatalf("len(next.History): got %#v, want %#v", actual, 1)
	}
	if actual := next.History[0].Live.Samples; actual != 15 {
		t.Fatalf("next.History[0].Live.Samples: got %#v, want %#v", actual, 15)
	}
}

func TestOfflineChannelRemovalAndLiveRestore(t *testing.T) {
	db, err := state.Open(filepath.Join(t.TempDir(), "test.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	const address = "http://localhost"
	const first, second = "GU.B0061..EHZ", "GU.B0061.01.EHZ"
	open := func() *Manager {
		m, err := New(t.Context(), db, nil)
		if err != nil {
			t.Fatal(err)
		}
		m.mu.Lock()
		m.status.Config.Address = address
		m.status.Config.Channels = []string{first, second}
		m.status.Config.Realtime = true
		m.status.Stream.Connected = true
		m.active = map[string]time.Time{second: time.Now()}
		m.mu.Unlock()
		return m
	}
	m := open()
	if err := m.RemoveOfflineChannels(t.Context(), address, []string{first, second}); !errors.Is(err, ErrChannelChanged) || m.Stations()[first].Removed {
		t.Fatalf("online channel did not prevent removal: %v", err)
	}
	if err := m.RemoveOfflineChannels(t.Context(), address, []string{first}); err != nil {
		t.Fatal(err)
	}
	if !m.Stations()[first].Removed || m.Stations()[second].Removed || len(m.Status().Config.Channels) != 2 {
		t.Fatal("unexpected subscription or visibility")
	}
	m.Close()
	m = open()
	if !m.Stations()[first].Removed {
		t.Fatal("restart lost the removal")
	}
	m.mu.Lock()
	m.restoreChannelsLocked(address, []string{first})
	m.mu.Unlock()
	m.Close()
	m = open()
	defer m.Close()
	if m.Stations()[first].Removed {
		t.Fatal("restored channel still removed after restart")
	}
}

func TestHealthRestart(t *testing.T) {
	db, err := state.Open(filepath.Join(t.TempDir(), "test.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	m, err := New(t.Context(), db, nil)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	prev := now.Add(-time.Minute)
	m.mu.Lock()
	minute := m.minuteLocked(prev)
	minute.Live.Samples = 325
	minute.Auto.Failed = 3
	m.mu.Unlock()
	m.fail(context.Background(), &m.status.History, "x", "test", errors.New("manual"))
	m.Close()
	other, err := New(t.Context(), db, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer other.Close()
	rows := other.Health().History
	if len(rows) < 1 || rows[0].Live.Samples != 325 || rows[0].Auto.Failed != 3 {
		t.Fatal(rows)
	}
	other.mu.Lock()
	defer other.mu.Unlock()
	if other.minuteLocked(now).Auto.Failed != 0 {
		t.Error("manual task counted")
	}
}

func TestRoundWindow(t *testing.T) {
	now := time.Date(2026, 12, 13, 0, 0, 21, 0, sac.China)
	var h healthRing
	for i := 12; i >= 0; i-- {
		end := now.Unix() - int64(i*300)
		h.rounds = append(h.rounds, ScheduledRound{Start: end - 80, End: end, Interval: 300})
	}
	rows := h.snapshot(now).Rounds
	if actual := len(rows); actual != 12 {
		t.Fatalf("len(rows): got %#v, want %#v", actual, 12)
	}
	if actual := rows[0].End; actual != now.Unix()-3300 {
		t.Fatalf("rows[0].End: got %#v, want %#v", actual, now.Unix()-3300)
	}
	if actual := rows[11].End; actual != now.Unix() {
		t.Fatalf("rows[11].End: got %#v, want %#v", actual, now.Unix())
	}
}

func TestCompletedRoundRestart(t *testing.T) {
	db, err := state.Open(filepath.Join(t.TempDir(), "test.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	m, err := New(t.Context(), db, nil)
	if err != nil {
		t.Fatal(err)
	}
	c := m.Status().Config
	m.mu.Lock()
	m.health.current = ScheduledRound{Start: time.Now().Unix() - 75, Interval: c.Interval, MinuteCounts: MinuteCounts{Enabled: true, Samples: 123}}
	m.mu.Unlock()
	m.fail(t.Context(), &m.status.History, "x", "manual", errors.New("manual"))
	if len(m.Health().Rounds) != 0 {
		t.Error("unfinished round visible")
	}
	m.finishRound(t.Context(), c)
	m.Close()
	other, err := New(t.Context(), db, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer other.Close()
	rows := other.Health().Rounds
	if actual := len(rows); actual != 1 {
		t.Fatalf("len(rows): got %#v, want %#v", actual, 1)
	}
	if actual := rows[0].Samples; actual != 123 {
		t.Fatalf("rows[0].Samples: got %#v, want %#v", actual, 123)
	}
	if actual := rows[0].Failed; actual != 0 {
		t.Fatalf("rows[0].Failed: got %#v, want %#v", actual, 0)
	}
	c.Interval = 300
	if err := other.Update(t.Context(), c); err != nil {
		t.Fatal(err)
	}
	if len(other.Health().Rounds) != 0 {
		t.Error("old interval still visible")
	}
}

func TestSeparateChannelsAndFreshSettings(t *testing.T) {
	const other = "GU.B0062.00.EHZ"
	db, err := state.Open(filepath.Join(t.TempDir(), "m.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/jopens-ws/app/aws/menu" {
			fmt.Fprint(w, "ERR no data")
			return
		}
		fmt.Fprintln(w, "OK "+testID)
	}))
	defer srv.Close()
	ctx := t.Context()
	m, err := New(ctx, db, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	c := m.Status().Config
	if c.Version != 2 || len(c.Scheduled)+len(c.Channels) != 0 || c.Address != "" || c.Enabled || c.Realtime {
		t.Fatal("unexpected defaults")
	}
	old := c
	old.Version = 0
	if m.Update(ctx, old) == nil {
		t.Fatal("accepted outdated settings")
	}
	c.Address = srv.URL
	c.Channels = []string{testID}
	c.Scheduled = []string{other}
	if err = m.Update(ctx, c); err != nil {
		t.Fatal(err)
	}
	rows := m.Stations()
	if rows[other].Scheduled == nil || rows[other].Live != nil || rows[testID].Live == nil || rows[testID].Scheduled != nil {
		t.Fatal(rows)
	}
	c.Scheduled = []string{}
	c.Enabled = true
	if err = m.Update(ctx, c); err == nil {
		t.Fatal("scheduled collection without channels")
	}
}

func TestScheduledStationStats(t *testing.T) {
	const other = "GU.B0062.00.EHZ"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.Contains(r.URL.Path, testID) {
			t.Error("wrong channel")
			return
		}
		_, begin, _ := strings.Cut(r.URL.Path, ";beg=")
		begin, _, _ = strings.Cut(begin, ";end=")
		start, err := time.ParseInLocation(time.DateTime, begin, time.FixedZone("China", 8*3600))
		if err != nil {
			t.Error(err)
			return
		}
		w.Write(fixture(start.UTC()))
	}))
	defer srv.Close()
	db, err := state.Open(filepath.Join(t.TempDir(), "s.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	m, err := New(t.Context(), db, func(context.Context, []wave.Frame) error { return nil })
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	c := Config{Version: 2, Timeout: 30, Reconnect: 5, Repair: defaultPolicy(), Address: srv.URL, Interval: 10, Channels: []string{other}, Scheduled: []string{testID}, Enabled: true}
	if err = m.Update(t.Context(), c); err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(8 * time.Second)
	for m.Status().Auto.Next == "" && time.Now().Before(deadline) {
		time.Sleep(20 * time.Millisecond)
	}
	h := m.Health()
	if len(h.Rounds) != 1 || h.Rounds[0].Samples != 4 || h.Rounds[0].Failed != 1 || h.Rounds[0].Interval != 10 {
		t.Fatalf("rounds: %+v", h.Rounds)
	}
	row := m.Stations()[testID]
	if row.Online || row.Scheduled.Samples != 4 || row.Scheduled.Written == "" || row.Scheduled.Rate != 1 || row.Scheduled.Error == "" {
		t.Fatalf("%+v", row.Scheduled)
	}
}

func TestHourlyCounters(t *testing.T) {
	for _, h := range []int{11, 23} {
		start := time.Date(2026, 12, 12, h, 59, 59, 0, sac.China)
		m := &Manager{}
		m.rollCounters(start)
		r := wave.WriteReport{Added: 2, Conflicts: 3, Duplicates: 4, Skipped: 5}
		live := StreamStatus{Enabled: true, Connected: true, LastReceived: "received", LastSample: "sample"}
		auto := Progress{Running: true, Last: "previous", Next: "next", Current: "batch", LastWrite: "processed", Error: "last error", Missing: 7}
		history := Progress{Running: true, Samples: 1000, Failed: 5, WriteReport: r, Current: "historical"}
		m.status = Status{Stream: live, Auto: auto, History: history}
		m.status.Stream.WriteReport = r
		m.status.Stream.Records, m.status.Stream.Samples, m.status.Stream.Reconnects = 11, 12, 13
		m.status.Auto.WriteReport = r
		m.status.Auto.Samples, m.status.Auto.Failed = 14, 15
		ch := ChannelStats{Rate: 4000, Written: "processed", Latest: "sample"}
		m.liveStats = map[string]ChannelStats{testID: ch}
		m.scheduledStats = map[string]ChannelStats{testID: ch}
		m.active = map[string]time.Time{testID: start}
		for _, stats := range []map[string]ChannelStats{m.liveStats, m.scheduledStats} {
			row := stats[testID]
			row.Samples = 42
			stats[testID] = row
		}
		m.rollCounters(start.Add(time.Second - time.Nanosecond).UTC())
		if m.status.Auto.Samples != 14 || m.status.Stream.Records != 11 || m.liveStats[testID].Samples != 42 {
			t.Fatal("early reset")
		}
		boundary := start.Add(time.Second)
		m.rollCounters(boundary.UTC())
		live.CountSince = boundary.Format(time.DateTime)
		auto.CountSince = live.CountSince
		if m.status.Stream != live || m.status.Auto != auto || m.status.History != history || m.liveStats[testID] != ch || m.scheduledStats[testID] != ch || m.active[testID] != start {
			t.Fatalf("unexpected state %+v", m.status)
		}
		m.status.Stream.Samples = 123
		m.rollCounters(boundary.Add(30 * time.Minute))
		if m.status.Stream.Samples != 123 {
			t.Fatal("second reset in same hour")
		}
		m.rollCounters(boundary.Add(4*time.Hour + time.Second))
		if m.status.Stream.Samples != 0 || m.status.Stream.CountSince != boundary.Add(4*time.Hour).Format(time.DateTime) {
			t.Fatal("idle hours")
		}
	}
}

func TestIdleSnapshotsRotateCounters(t *testing.T) {
	for _, stationsFirst := range []bool{true, false} {
		m := &Manager{liveStats: map[string]ChannelStats{testID: {Samples: 9}}}
		m.status.Config.Channels = []string{testID}
		m.status.Auto.Failed = 7
		m.countHour = time.Now().Add(-time.Hour).Truncate(time.Hour)
		if stationsFirst && m.Stations()[testID].Live.Samples != 0 {
			t.Fatal("stale station count")
		}
		if m.Status().Auto.Failed != 0 || m.Stations()[testID].Live.Samples != 0 {
			t.Fatal("stale status")
		}
	}
}
