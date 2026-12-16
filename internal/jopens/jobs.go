package jopens

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
)

const jobSchema = `
CREATE TABLE IF NOT EXISTS jopens_job(id INTEGER PRIMARY KEY, address TEXT, start_time INTEGER, channels TEXT, until_time INTEGER, next_time INTEGER, idx INTEGER, progress TEXT);
CREATE TABLE IF NOT EXISTS jopens_gaps(address TEXT, auto INTEGER, channel TEXT, begin INTEGER, until_time INTEGER, attempts INTEGER, reason TEXT, missing INTEGER, PRIMARY KEY(address,auto,channel,begin,until_time));
CREATE INDEX IF NOT EXISTS jopens_pending ON jopens_gaps(address,auto,attempts,begin);
CREATE INDEX IF NOT EXISTS jopens_due ON jopens_gaps(address,auto,begin) WHERE attempts<3;`

// Store the list once. Only a small checkpoint changes between channels.
// Interrupted writes replay the same interval. The SAC writer is idempotent.
type historyJob struct {
	Address   string
	Channels  []string
	Next, End int64
	Index     int
}

func (m *Manager) loadJob() (historyJob, Progress, error) {
	var j historyJob
	var ids, raw string
	var p Progress
	var start int64
	err := m.db.QueryRow("SELECT address,channels,until_time,next_time,idx,progress,start_time FROM jopens_job WHERE id=1").Scan(&j.Address, &ids, &j.End, &j.Next, &j.Index, &raw, &start)
	if err != nil {
		return j, p, err
	}
	if json.Unmarshal([]byte(ids), &j.Channels) != nil || json.Unmarshal([]byte(raw), &p) != nil || j.Index < 0 || j.Index >= len(j.Channels) || j.Next > j.End {
		return j, p, errors.New("补采断点无效")
	}
	if p.TotalSeconds == 0 {
		p.TotalSeconds = (j.End - start) * int64(len(j.Channels))
		p.DoneSeconds = (j.Next-start)*int64(len(j.Channels)) + (windowEnd(time.Unix(j.Next, 0), time.Unix(j.End, 0)).Unix()-j.Next)*int64(j.Index)
	}
	p.Running = false
	p.Resumable = true
	p.Current = ""
	return j, p, nil
}

func (m *Manager) ResumeHistory() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.closed || m.status.History.Running {
		return errors.New("当前无法恢复补采")
	}
	j, p, err := m.loadJob()
	if err != nil {
		return err
	}
	m.startJob(j, p)
	return nil
}

func (m *Manager) DiscardHistory() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.status.History.Running {
		return errors.New("请先暂停补采")
	}
	if _, err := m.db.Exec("DELETE FROM jopens_job WHERE id=1"); err != nil {
		return err
	}
	m.status.History = Progress{}
	return nil
}

func (m *Manager) startJob(j historyJob, p Progress) {
	ctx, cancel := context.WithCancel(m.ctx)
	m.history = cancel
	p.Running = true
	p.Resumable = false
	if p.Error == "已暂停补采" {
		p.Error = ""
	}
	m.status.History = p
	m.workers.Go(func() {
		defer cancel()
		err := m.runJob(ctx, j)
		m.mu.Lock()
		defer m.mu.Unlock()
		status := &m.status.History
		status.Running = false
		status.Current = ""
		status.Resumable = err != nil
		if err != nil && ctx.Err() == nil {
			status.Error = err.Error()
		}
	})
}

func (m *Manager) space(ctx context.Context, id string, t time.Time) error {
	for m.HistorySpace != nil {
		if err := ctx.Err(); err != nil {
			return err
		}
		err := m.HistorySpace()
		if err == nil {
			break
		}
		m.mu.Lock()
		m.status.History.Current = fmt.Sprintf("%s %s 补采暂停，等待转存：%v", id, t.In(sac.China).Format(time.DateTime), err)
		m.mu.Unlock()
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(30 * time.Second):
		}
	}
	return ctx.Err()
}

type historyCheckpoint struct {
	next     int64
	index    int
	retry    bool
	progress Progress
}

func (m *Manager) runJob(ctx context.Context, j historyJob) error {
	p := &m.status.History
	for j.Next < j.End {
		id := j.Channels[j.Index]
		start := time.Unix(j.Next, 0)
		end := windowEnd(start, time.Unix(j.End, 0))
		if err := m.space(ctx, id, start); err != nil {
			return err
		}
		j.Index++
		if j.Index == len(j.Channels) {
			j.Index = 0
			j.Next = end.Unix()
		}
		cp := &historyCheckpoint{next: j.Next, index: j.Index}
		if !m.collect(ctx, p, j.Address, id, start, end, false, cp) {
			return errors.New("未能保存补采结果，已保留断点")
		}
	}
	// Revisit only this job's gaps, never another operator's paused task.
	for {
		var id string
		var from, to int64
		err := m.db.QueryRowContext(ctx, `SELECT channel,begin,g.until_time FROM jopens_gaps g JOIN jopens_job j ON j.id=1 AND g.address=j.address
 WHERE auto=0 AND attempts>0 AND attempts<3 AND begin>=j.start_time AND begin<j.until_time AND g.until_time<=j.until_time
 AND channel IN (SELECT value FROM json_each(j.channels)) ORDER BY begin LIMIT 1`).Scan(&id, &from, &to)
		if errors.Is(err, sql.ErrNoRows) {
			break
		}
		if err != nil {
			return err
		}
		if err = m.space(ctx, id, time.Unix(from, 0)); err != nil {
			return err
		}
		if !m.collect(ctx, p, j.Address, id, time.Unix(from, 0), time.Unix(to, 0), false, &historyCheckpoint{next: j.Next, index: j.Index, retry: true}) {
			return errors.New("重试未记录，已保留断点")
		}
	}
	_, err := m.db.ExecContext(ctx, "DELETE FROM jopens_job WHERE id=1")
	return err
}

// Commit the failure ledger and scheduled high-water mark together.
// A missing interval remains queryable even after its retry budget is exhausted.
func (m *Manager) recordResult(ctx context.Context, base, id string, start, end time.Time, auto bool, reason string, missing int64, checkpoint ...*historyCheckpoint) error {
	tx, err := m.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	args := []any{base, auto, id, start.Unix(), end.Unix()}
	if reason == "" {
		_, err = tx.ExecContext(ctx, "DELETE FROM jopens_gaps WHERE address=? AND auto=? AND channel=? AND begin=? AND until_time=?", args...)
		if err == nil && m.store != nil {
			// A scheduled or manual readback may already have verified an
			// entire queued interval. Never dismiss a partially covered job.
			_, err = tx.ExecContext(ctx, `UPDATE jopens_repairs SET due=0,missing=0,reason='' WHERE address=? AND channel=? AND begin>=? AND begin<? AND until_time<=? AND due<>0`, base, id, start.Unix(), end.Unix(), end.Unix())
		}
	} else {
		_, err = tx.ExecContext(ctx, `INSERT INTO jopens_gaps VALUES(?,?,?,?,?,1,?,?) ON CONFLICT(address,auto,channel,begin,until_time) DO UPDATE SET attempts=attempts+1,reason=excluded.reason,missing=excluded.missing`, append(args, reason, missing)...)
	}
	if err != nil {
		return err
	}
	if auto {
		_, err = tx.ExecContext(ctx, `INSERT INTO jopens_cursor VALUES(?,?,?) ON CONFLICT(address,channel) DO UPDATE SET until_time=max(until_time,excluded.until_time)`, base, id, end.Unix())
		if err != nil {
			return err
		}
	}
	// A pause may cancel either write. Commit the retry budget and its
	// displayed counters together so resuming cannot lose an attempt.
	if len(checkpoint) > 0 {
		cp := checkpoint[0]
		raw, err := json.Marshal(cp.progress)
		if err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx, "UPDATE jopens_job SET next_time=?,idx=?,progress=? WHERE id=1", cp.next, cp.index, string(raw)); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (m *Manager) retryAuto(ctx context.Context, c Config) error {
	ids, _ := json.Marshal(c.Scheduled)
	live := []string{}
	if c.Realtime && len(c.Channels) > 0 {
		live = c.Channels
	}
	liveIDs, _ := json.Marshal(live)
	now := time.Now().Unix()
	rows, err := m.db.QueryContext(ctx, `SELECT channel,begin,until_time FROM jopens_gaps
 WHERE address=? AND auto=1 AND attempts<3 AND until_time<=?
 AND channel IN (SELECT value FROM json_each(?))
 AND (until_time<=? OR channel NOT IN (SELECT value FROM json_each(?)))
 ORDER BY begin,channel LIMIT 16`, c.Address, now-int64(c.Delay+c.Interval), string(ids), now-int64(c.Repair.Grace), string(liveIDs))
	if err != nil {
		return err
	}
	type gap struct {
		id         string
		start, end int64
	}
	var batch []gap
	for rows.Next() {
		var g gap
		if err := rows.Scan(&g.id, &g.start, &g.end); err != nil {
			rows.Close()
			return err
		}
		batch = append(batch, g)
	}
	if err := errors.Join(rows.Err(), rows.Close()); err != nil {
		return err
	}
	for _, g := range batch {
		if !m.collect(ctx, &m.status.Auto, c.Address, g.id, time.Unix(g.start, 0), time.Unix(g.end, 0), true) {
			return errors.New("定时重试结果保存失败")
		}
	}
	return nil
}

func (m *Manager) History(c Config, begin, end time.Time) error {
	c = Config{Version: 2, Address: c.Address, Channels: c.Channels, Interval: 60, Reconnect: 5, Timeout: 30, Repair: defaultPolicy()}
	if err := c.validate(true); err != nil {
		return err
	}
	if begin.Nanosecond() != 0 || end.Nanosecond() != 0 || begin.Year() < 1970 || !begin.Before(end) || end.After(time.Now()) {
		return errors.New("请选择有效的历史时间范围")
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.closed {
		return context.Canceled
	}
	if m.status.History.Running {
		return errors.New("已有补采任务在运行")
	}
	if m.status.History.Resumable {
		return errors.New("已有暂停的补采任务，请继续或清除断点")
	}
	ids, _ := json.Marshal(c.Channels)
	tx, err := m.db.BeginTx(m.ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(m.ctx, "INSERT INTO jopens_job(id,address,start_time,channels,until_time,next_time,idx,progress) VALUES(1,?,?,?,?,?,0,'{}')", c.Address, begin.Unix(), string(ids), end.Unix(), begin.Unix()); err != nil {
		return err
	}
	// Zero marks an old gap not yet encountered by this job. ResumeHistory
	// bypasses this transaction so a pause never renews the retry budget.
	if _, err := tx.ExecContext(m.ctx, `UPDATE jopens_gaps SET attempts=0
 WHERE address=? AND auto=0 AND begin>=? AND until_time<=?
 AND channel IN (SELECT value FROM json_each(?))`, c.Address, begin.Unix(), end.Unix(), string(ids)); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	m.startJob(historyJob{Address: c.Address, Channels: c.Channels, Next: begin.Unix(), End: end.Unix()}, Progress{TotalSeconds: (end.Unix() - begin.Unix()) * int64(len(c.Channels))})
	return nil
}
func (m *Manager) StopHistory() {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.history != nil && m.status.History.Running {
		m.history()
		m.status.History.Error = "已暂停补采"
	}
}

func earlier(a, b time.Time) time.Time {
	if a.Before(b) {
		return a
	}
	return b
}

// A verified complete SAC covers only its own hour.
func windowEnd(start, end time.Time) time.Time {
	return earlier(earlier(start.Add(5*time.Minute), end), start.Truncate(time.Hour).Add(time.Hour))
}

func (c Config) shared(id string) bool {
	return c.Realtime && slices.Contains(c.Channels, id)
}

func (c Config) SharedCount() int {
	if !c.Enabled {
		return 0
	}
	n := 0
	for _, id := range c.Scheduled {
		if c.shared(id) {
			n++
		}
	}
	return n
}

// A scheduled pass must leave the live tail to SSS. Only non-live
// channels can opt into full downloads of already covered intervals.
func (c Config) scheduleDelay(id string) int {
	if c.shared(id) {
		return max(c.Delay, c.Repair.Grace)
	}
	return c.Delay
}

func (m *Manager) poll(ctx context.Context, c Config) {
	interval := time.Duration(c.Interval) * time.Second
	for {
		next := time.Now().Add(interval)
		m.mu.Lock()
		if ctx.Err() != nil {
			m.mu.Unlock()
			return
		}
		if m.health.current.Start == 0 {
			m.health.current = ScheduledRound{Start: time.Now().Unix(), Interval: c.Interval, MinuteCounts: MinuteCounts{Enabled: true}}
		}
		m.status.Auto.Next = ""
		m.mu.Unlock()
		roundTime := time.Now().Truncate(time.Second)
		// Rotate across channels during catch-up so one backlog cannot starve others.
		more := false
		for _, id := range c.Scheduled {
			if ctx.Err() != nil {
				return
			}
			end := roundTime.Add(-time.Duration(c.scheduleDelay(id)) * time.Second)
			var cursor int64
			err := m.db.QueryRowContext(ctx, "SELECT until_time FROM jopens_cursor WHERE address=? AND channel=?", c.Address, id).Scan(&cursor)
			if errors.Is(err, sql.ErrNoRows) {
				cursor = end.Add(-interval).Unix()
				_, err = m.db.ExecContext(ctx, "INSERT OR IGNORE INTO jopens_cursor VALUES(?,?,?)", c.Address, id, cursor)
			}
			if err != nil {
				m.fail(ctx, &m.status.Auto, id, id, err)
				continue
			}
			start := time.Unix(cursor, 0)
			if !start.Before(end) {
				continue
			}
			until := windowEnd(start, end)
			if m.collect(ctx, &m.status.Auto, c.Address, id, start, until, true) && until.Before(end) {
				more = true
			}
		}
		if !more {
			if err := m.retryAuto(ctx, c); err != nil {
				m.fail(ctx, &m.status.Auto, "", "重试", err)
			}
			m.finishRound(ctx, c)
			m.mu.Lock()
			if ctx.Err() != nil {
				m.mu.Unlock()
				return
			}
			m.status.Auto.Next = next.In(sac.China).Format(time.DateTime)
			m.mu.Unlock()
			select {
			case <-ctx.Done():
				return
			case <-time.After(time.Until(next)):
			}
		}
	}
}
func (m *Manager) fail(ctx context.Context, p *Progress, id, label string, err error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if ctx.Err() != nil {
		return
	}
	now := time.Now()
	m.rollCounters(now)
	if p == &m.status.Auto {
		m.minuteLocked(now).Auto.Failed++
		m.health.current.Failed++
	}
	p.Current = ""
	p.Failed++
	p.Missing = -1
	p.Error = label + " " + err.Error()
	if p == &m.status.Auto {
		stats := m.scheduledStats[id]
		stats.Error = err.Error()
		m.scheduledStats[id] = stats
	}
}

func (m *Manager) collect(ctx context.Context, p *Progress, base, id string, start, end time.Time, auto bool, checkpoint ...*historyCheckpoint) bool {
	label := id + " " + start.In(sac.China).Format(time.DateTime) + " – " + end.In(sac.China).Format(time.DateTime)
	m.mu.Lock()
	if ctx.Err() != nil {
		m.mu.Unlock()
		return false
	}
	// A manual range ending at "now" must not race SSS for the live
	// tail. Wait before taking the per-channel lock and allow pause.
	for !auto && m.status.Config.shared(id) {
		wait := time.Until(end.Add(time.Duration(m.status.Config.Repair.Grace) * time.Second))
		if wait <= 0 {
			break
		}
		p.Current = id + " 等待实时数据到达"
		m.mu.Unlock()
		select {
		case <-ctx.Done():
			return false
		case <-time.After(min(wait, time.Second)):
		}
		m.mu.Lock()
		if ctx.Err() != nil {
			m.mu.Unlock()
			return false
		}
	}
	p.Current = label
	opts := fillOptions{scheduled: auto, full: auto && m.status.Config.FetchFull && !m.status.Config.shared(id)}
	m.mu.Unlock()
	frames, report, missing, err := m.fill(ctx, base, id, start, end, -1, &opts)
	partial := err == nil && missing != 0
	if ctx.Err() != nil {
		return false
	}
	reason := ""
	if err != nil {
		if m.store == nil {
			missing = -1
		}
		reason = err.Error()
	} else if partial {
		reason = "波形不完整"
	}
	if m.store == nil && !end.After(start.Truncate(time.Hour).Add(time.Hour)) && report.Skipped > 0 && report.Added == 0 && report.Duplicates == 0 && report.Conflicts == 0 && err == nil {
		reason = ""
		partial = false
		missing = 0
	}
	now := time.Now()
	if !auto {
		m.mu.Lock()
		next := *p
		m.mu.Unlock()
		if len(checkpoint) == 0 || !checkpoint[0].retry {
			next.DoneSeconds += end.Unix() - start.Unix()
			next.Expected += opts.expected
			next.Before += opts.before
			next.After += opts.after
		}
		if err != nil {
			next.Current = ""
			next.Failed++
			next.Missing = -1
			next.Error = label + " " + err.Error()
		} else {
			next.noteResult(label, now, report, frames, missing, partial)
		}
		if len(checkpoint) > 0 {
			checkpoint[0].progress = next
		}
		if dbErr := m.recordResult(ctx, base, id, start, end, false, reason, missing, checkpoint...); dbErr != nil {
			m.fail(ctx, p, id, label, dbErr)
			return false
		}
		m.mu.Lock()
		if ctx.Err() == nil {
			*p = next
		}
		m.mu.Unlock()
		return true
	}
	if dbErr := m.recordResult(ctx, base, id, start, end, true, reason, missing); dbErr != nil {
		m.fail(ctx, p, id, label, dbErr)
		return false
	}
	if err != nil {
		m.fail(ctx, p, id, label, err)
		return true
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if ctx.Err() != nil {
		return false
	}
	now = time.Now()
	m.rollCounters(now)
	p.noteResult(label, now, report, frames, missing, partial)
	counts := &m.minuteLocked(now).Auto
	counts.WriteReport.Add(report)
	m.health.current.WriteReport.Add(report)
	if partial {
		m.health.current.Failed++
		counts.Failed++
	}
	stats := m.scheduledStats[id]
	stats.Error = ""
	stats.Written = p.LastWrite
	for _, f := range frames {
		counts.Samples += int64(len(f.Samples))
		m.health.current.Samples += int64(len(f.Samples))
		stats.note(f, p.LastWrite)
	}
	if partial {
		stats.Error = "波形不完整"
	}
	m.scheduledStats[id] = stats
	return true
}

func (p *Progress) noteResult(label string, now time.Time, report wave.WriteReport, frames []wave.Frame, missing int64, partial bool) {
	p.Current = ""
	p.WriteReport.Add(report)
	p.Missing = missing
	p.Last = label
	p.LastWrite = now.In(sac.China).Format("2006-01-02 15:04:05.000000000")
	if partial {
		p.Failed++
		p.Error = label + " 波形不完整，已保存可用样本，可稍后手动补采"
	}
	for _, f := range frames {
		p.Samples += int64(len(f.Samples))
	}
}
