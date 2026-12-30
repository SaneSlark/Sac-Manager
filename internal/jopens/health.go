package jopens

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
)

const healthMinutes = 60
const healthSchema = `CREATE TABLE IF NOT EXISTS jopens_minutes(minute INTEGER PRIMARY KEY, body TEXT NOT NULL);`

type MinuteCounts struct {
	DecodeErrors    int    `json:"decode_errors"`
	LastDecodeError string `json:"last_decode_error,omitempty"`
	WriteRetries    int    `json:"write_retries"`
	Adjusted        int    `json:"adjusted"`
	QueuePeak       int    `json:"queue_peak"`
	WaitMaxMS       int64  `json:"wait_max_ms"`
	LockWaitMaxMS   int64  `json:"lock_wait_max_ms"`
	WriteMaxMS      int64  `json:"write_max_ms"`
	wave.WriteReport
	Enabled    bool  `json:"enabled"`
	Samples    int64 `json:"samples"`
	Failed     int   `json:"failed"`
	Reconnects int   `json:"reconnects"`
}

type Minute struct {
	Minute int64        `json:"minute"`
	Live   MinuteCounts `json:"live"`
	Auto   MinuteCounts `json:"auto"`
}

type Health struct {
	Quality     []QualityPoint   `json:"quality"`
	CurrentLive MinuteCounts     `json:"current_live"`
	RoundEnd    int64            `json:"round_window_end"`
	Rounds      []ScheduledRound `json:"rounds"`
	End         int64            `json:"window_end_minute"`
	Minutes     int              `json:"window_minutes"`
	History     []Minute         `json:"history"`
}

// One extra slot for the open minute, kept separate from completed history.
// A missing slot means the service did not observe that minute.
type healthRing struct {
	current ScheduledRound
	rounds  []ScheduledRound
	rows    [healthMinutes + 1]Minute
	dirty   [healthMinutes + 1]bool
	stop    context.CancelFunc
	done    chan struct{}
}

func minuteSlot(t int64) int { return int(t / 60 % (healthMinutes + 1)) }

// Caller holds m.mu. Count work by completion time, not waveform timestamp.
func (m *Manager) minuteLocked(now time.Time) *Minute {
	minute := now.Truncate(time.Minute).Unix()
	i := minuteSlot(minute)
	row := &m.health.rows[i]
	if row.Minute != minute {
		*row = Minute{Minute: minute}
	}
	row.Live.Enabled = row.Live.Enabled || m.status.Stream.Enabled
	row.Auto.Enabled = row.Auto.Enabled || m.status.Auto.Running
	m.health.dirty[i] = true
	return row
}

func (m *Manager) Health() Health {
	m.mu.Lock()
	defer m.mu.Unlock()
	h := m.health.snapshot(time.Now())
	h.Quality = append([]QualityPoint{}, m.quality...)
	return h
}

func (h *healthRing) snapshot(now time.Time) Health {
	end := now.Truncate(time.Minute).Unix() - 60
	out := Health{End: end, Minutes: healthMinutes, History: make([]Minute, 0, healthMinutes)}
	if r := h.rows[minuteSlot(end+60)]; r.Minute == end+60 {
		out.CurrentLive = r.Live
	}
	for t := end - (healthMinutes-1)*60; t <= end; t += 60 {
		if r := h.rows[minuteSlot(t)]; r.Minute == t {
			out.History = append(out.History, r)
		}
	}
	out.RoundEnd = now.Unix()
	out.Rounds = make([]ScheduledRound, 0, len(h.rounds))
	for _, r := range h.rounds {
		if r.End > out.RoundEnd-3600 && r.End <= out.RoundEnd {
			out.Rounds = append(out.Rounds, r)
		}
	}
	return out
}

func (m *Manager) loadHealth(ctx context.Context) error {
	now := time.Now().Truncate(time.Minute).Unix()
	rows, err := m.db.QueryContext(ctx, "SELECT minute,body FROM jopens_minutes WHERE minute BETWEEN ? AND ?", now-60*healthMinutes, now)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var minute int64
		var body string
		var r Minute
		if err := rows.Scan(&minute, &body); err != nil {
			return err
		}
		if json.Unmarshal([]byte(body), &r) == nil && r.Minute == minute && minute%60 == 0 {
			m.health.rows[minuteSlot(minute)] = r
		}
	}
	return rows.Err()
}

func (m *Manager) startHealth() {
	ctx, stop := context.WithCancel(m.ctx)
	m.health.stop = stop
	m.health.done = make(chan struct{})
	go func() {
		defer close(m.health.done)
		for {
			timer := time.NewTimer(time.Until(time.Now().Truncate(time.Minute).Add(time.Minute)))
			select {
			case <-ctx.Done():
				timer.Stop()
				return
			case <-timer.C:
				m.flushHealth(false)
			}
		}
	}()
}

// SQLite runs outside the collection lock. Failed writes are retried while
// their minutes remain in the ring. Graceful shutdown also saves the open slot.
func (m *Manager) flushHealth(closing bool) {
	m.mu.Lock()
	now := time.Now()
	if !closing {
		m.minuteLocked(now)
	}
	cutoff := now.Truncate(time.Minute).Unix()
	var pending []Minute
	for i, r := range m.health.rows {
		if m.health.dirty[i] && (closing || r.Minute < cutoff) {
			pending = append(pending, r)
			m.health.dirty[i] = false
		}
	}
	m.mu.Unlock()
	if len(pending) == 0 {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	tx, err := m.db.BeginTx(ctx, nil)
	if err == nil {
		defer tx.Rollback()
		for _, r := range pending {
			body, _ := json.Marshal(r)
			_, err = tx.ExecContext(ctx, "INSERT OR REPLACE INTO jopens_minutes VALUES(?,?)", r.Minute, string(body))
			if err != nil {
				break
			}
		}
		if err == nil {
			_, err = tx.ExecContext(ctx, "DELETE FROM jopens_minutes WHERE minute<?", cutoff-healthMinutes*60)
		}
		if err == nil {
			err = tx.Commit()
		}
	}
	if err != nil {
		log.Printf("JOPENS minute statistics: %v", err)
		m.mu.Lock()
		for _, r := range pending {
			i := minuteSlot(r.Minute)
			if m.health.rows[i].Minute == r.Minute {
				m.health.dirty[i] = true
			}
		}
		m.mu.Unlock()
	}
}

// A scheduled cycle includes all channels, catch-up passes and its retries.
// Do not derive these totals by subtracting counters that reset on the hour.
type ScheduledRound struct {
	MinuteCounts
	Start    int64 `json:"start"`
	End      int64 `json:"end"`
	Interval int   `json:"interval"`
}

// The shortest supported interval is ten seconds.
const roundLimit = 360
const roundsSchema = `CREATE TABLE IF NOT EXISTS jopens_rounds(
 id INTEGER PRIMARY KEY, source TEXT NOT NULL, finished INTEGER NOT NULL, body TEXT NOT NULL);`

func roundSource(c Config) string {
	key, _ := json.Marshal([]any{c.Address, c.Scheduled, c.Interval, c.Delay})
	return fmt.Sprintf("%x", sha256.Sum256(key))
}

func (m *Manager) loadRounds(ctx context.Context, c Config) error {
	rows, err := m.db.QueryContext(ctx, "SELECT body FROM jopens_rounds WHERE source=? AND finished>? ORDER BY id", roundSource(c), time.Now().Unix()-3600)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var raw string
		if err := rows.Scan(&raw); err != nil {
			return err
		}
		var r ScheduledRound
		if json.Unmarshal([]byte(raw), &r) == nil && r.End >= r.Start && r.Interval == c.Interval {
			m.health.rounds = append(m.health.rounds, r)
		}
	}
	return rows.Err()
}

func (m *Manager) finishRound(ctx context.Context, c Config) {
	m.mu.Lock()
	if ctx.Err() != nil {
		m.mu.Unlock()
		return
	}
	r := m.health.current
	r.End = time.Now().Unix()
	m.health.current = ScheduledRound{}
	m.health.rounds = append(m.health.rounds, r)
	if len(m.health.rounds) > roundLimit {
		m.health.rounds = m.health.rounds[len(m.health.rounds)-roundLimit:]
	}
	m.mu.Unlock()
	raw, _ := json.Marshal(r)
	if err := m.saveRound(ctx, roundSource(c), r.End, string(raw)); err != nil && ctx.Err() == nil {
		log.Printf("JOPENS scheduled statistics: %v", err)
	}
}

func (m *Manager) saveRound(ctx context.Context, key string, end int64, raw string) error {
	tx, err := m.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, "INSERT INTO jopens_rounds(source,finished,body) VALUES(?,?,?)", key, end, raw); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, "DELETE FROM jopens_rounds WHERE finished<=? OR id NOT IN (SELECT id FROM jopens_rounds ORDER BY id DESC LIMIT ?)", end-3600, roundLimit); err != nil {
		return err
	}
	return tx.Commit()
}

// Called under m.mu before each increment and snapshot. Charge a batch to
// its processing hour even if the samples themselves are much older.
func (m *Manager) rollCounters(now time.Time) {
	hour := now.In(sac.China).Truncate(time.Hour)
	if hour.Equal(m.countHour) {
		return
	}
	m.countHour = hour
	live, auto := &m.status.Stream, &m.status.Auto
	live.CountSince = hour.Format(time.DateTime)
	auto.CountSince = live.CountSince
	live.WriteReport, auto.WriteReport = wave.WriteReport{}, wave.WriteReport{}
	live.Samples, live.Records, live.Reconnects = 0, 0, 0
	auto.Samples, auto.Failed = 0, 0
	for _, stats := range []map[string]ChannelStats{m.liveStats, m.scheduledStats} {
		for id, row := range stats {
			row.Samples = 0
			row.Adjusted = 0
			row.Gaps = 0
			row.Overlaps = 0
			stats[id] = row
		}
	}
}

type ChannelStats struct {
	Adjusted int   `json:"adjusted"`
	Gaps     int64 `json:"gap_samples"`
	Overlaps int64 `json:"overlap_samples"`
	next     time.Time
	Rate     int    `json:"rate"`
	Samples  int64  `json:"samples"`
	Latest   string `json:"latest"`
	Written  string `json:"written"`
	Error    string `json:"error,omitempty"`
}

func (s *ChannelStats) noteLive(f wave.Frame, when string) {
	end := f.Start.Add(wave.SampleOffset(len(f.Samples), f.Rate))
	if s.Rate == f.Rate && !s.next.IsZero() {
		delta := f.Start.Sub(s.next)
		if delta > 0 {
			s.Gaps += wave.SampleIndex(delta, f.Rate)
		}
		if delta < 0 {
			s.Overlaps += min(int64(len(f.Samples)), -wave.SampleIndex(delta, f.Rate))
		}
	}
	if end.After(s.next) || s.Rate != f.Rate {
		s.next = end
	}
	s.note(f, when)
}

func (s *ChannelStats) note(f wave.Frame, when string) {
	s.Rate = f.Rate
	s.Samples += int64(len(f.Samples))
	s.Written = when
	sample := f.Start.Add(wave.SampleOffset(len(f.Samples)-1, f.Rate))
	s.Latest = max(s.Latest, sample.In(sac.China).Format("2006-01-02 15:04:05.000000000"))
}

type ChannelStatus struct {
	Removed   bool          `json:"removed,omitempty"`
	Backfill  string        `json:"backfill,omitempty"`
	Repair    string        `json:"repair,omitempty"`
	Check     *ChannelCheck `json:"check,omitempty"`
	Live      *ChannelStats `json:"live,omitempty"`
	Scheduled *ChannelStats `json:"scheduled,omitempty"`
	Online    bool          `json:"online"`
}

// Snapshot both acquisition modes under the same lock. A scheduled archive
// download is independent of whether the instrument is currently online.
func (m *Manager) Stations() map[string]ChannelStatus {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.rollCounters(time.Now())
	rows := map[string]ChannelStatus{}
	for _, id := range m.status.Config.Channels {
		stats := m.liveStats[id]
		rows[id] = ChannelStatus{Live: &stats, Repair: m.taskStates[id], Online: m.status.Stream.Connected && time.Since(m.active[id]) < time.Duration(m.status.Config.Timeout)*time.Second}
		if check, ok := m.checks[id]; ok {
			row := rows[id]
			row.Check = &check
			rows[id] = row
		}
	}
	for _, id := range m.status.Config.Scheduled {
		row := rows[id]
		stats := m.scheduledStats[id]
		row.Scheduled = &stats
		rows[id] = row
	}
	for job := range m.backfills {
		row := rows[job.id]
		if row.Backfill != "manual" {
			row.Backfill = job.kind
			rows[job.id] = row
		}
	}
	for key := range m.removed {
		if key.address == m.status.Config.Address {
			row := rows[key.channel]
			row.Removed = !row.Online
			rows[key.channel] = row
		}
	}
	return rows
}

type QualityPoint struct {
	End      int64 `json:"end"`
	Expected int64 `json:"expected"`
	Missing  int64 `json:"missing"`
}

// Hold the final check for each interval. Never turn missing observations
// into zeroes, or mix different channel sets or periods.
func (m *Manager) noteQuality() {
	s := m.status.Integrity
	q := m.quality
	if len(q) > 0 && q[len(q)-1].End == s.End {
		q = q[:len(q)-1]
	}
	for len(q) > 0 && q[0].End <= s.End-int64(time.Hour/time.Second) {
		q = q[1:]
	}
	m.quality = append(q, QualityPoint{s.End, s.Expected, s.Missing})
}

// Evaluate the last closed hour against the currently enabled subscriptions.
func (m *Manager) LastHour(ctx context.Context, c Config, now time.Time) (*wave.JOPENSHour, error) {
	if m.store == nil {
		return nil, nil
	}
	var ids []string
	if c.Realtime {
		ids = append(ids, c.Channels...)
	}
	if c.Enabled {
		ids = append(ids, c.Scheduled...)
	}
	return m.store.JOPENSHour(ctx, now.UTC().Truncate(time.Hour).Add(-time.Hour).Unix(), ids)
}

func (m *Manager) FileCounts(ctx context.Context) (map[string]int64, error) {
	if m.store == nil {
		return map[string]int64{}, nil
	}
	return m.store.JOPENSFileCounts(ctx)
}
