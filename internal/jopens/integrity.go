package jopens

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"sacmanager/internal/sac"
)

// A slot groups small gaps into one bounded request. Completed slots retain
// their review stage so a restart does not reset the retry budget.
const repairSchema = `
CREATE TABLE IF NOT EXISTS jopens_repairs(
 address TEXT,channel TEXT,begin INTEGER,until_time INTEGER,stage INTEGER,
 attempts INTEGER,due INTEGER,missing INTEGER,reason TEXT,added INTEGER,
 PRIMARY KEY(address,channel,begin));
CREATE INDEX IF NOT EXISTS jopens_repair_due ON jopens_repairs(address,due,begin);
CREATE TABLE IF NOT EXISTS jopens_audit_cursor(source TEXT PRIMARY KEY,checked INTEGER);`

type ChannelCheck struct {
	End      int64  `json:"end"`
	Expected int64  `json:"expected"`
	Missing  int64  `json:"missing"`
	Error    string `json:"error,omitempty"`
}

type IntegrityStatus struct {
	Enabled    bool   `json:"enabled"`
	Period     int    `json:"period"`
	Grace      int    `json:"grace"`
	Fixed      int    `json:"fixed"`
	Running    bool   `json:"running"`
	End        int64  `json:"end"`
	Expected   int64  `json:"expected"`
	Missing    int64  `json:"missing"`
	Complete   int    `json:"complete"`
	Partial    int    `json:"partial"`
	Unknown    int    `json:"unknown"`
	Pending    int    `json:"pending"`
	Retrying   int    `json:"retrying"`
	Unresolved int    `json:"unresolved"`
	Added      int64  `json:"added"`
	Current    string `json:"current,omitempty"`
	Error      string `json:"error,omitempty"`
	ScanError  string `json:"scan_error,omitempty"`
}

func (s *IntegrityStatus) summarize(checks map[string]ChannelCheck) {
	s.Expected, s.Missing, s.Complete, s.Partial, s.Unknown = 0, 0, 0, 0, 0
	for _, r := range checks {
		if r.Expected == 0 {
			s.Unknown++
			continue
		}
		s.Expected += r.Expected
		s.Missing += r.Missing
		if r.Missing > 0 {
			s.Partial++
		} else {
			s.Complete++
		}
	}
}

func (m *Manager) checkChannel(ctx context.Context, id string, end int64) ChannelCheck {
	result := ChannelCheck{End: end}
	period := int64(m.policy().Period)
	w, err := m.store.InspectJOPENS(ctx, id, time.Unix(end-period, 0), time.Unix(end, 0), true, false)
	if err != nil {
		result.Error = err.Error()
	} else if !w.Archived {
		result.Expected = int64(w.Expected)
		result.Missing = int64(w.Missing)
	}
	return result
}

// A late SSS packet, scheduled job or manual backfill can change an already
// checked slice. Never hold the stream mutex while reading the files.
func (m *Manager) refreshChecks(ctx context.Context) {
	m.mu.Lock()
	pending := map[string]ChannelCheck{}
	for id, check := range m.checks {
		if check.Missing > 0 || check.Error != "" || check.Expected == 0 && (m.liveStats[id].Samples > 0 || m.scheduledStats[id].Samples > 0) {
			pending[id] = check
		}
	}
	m.mu.Unlock()
	for id, old := range pending {
		if ctx.Err() != nil || (m.streamBusy() || m.store.RepairBusy()) {
			return
		}
		next := m.checkChannel(ctx, id, old.End)
		if next == old {
			continue
		}
		m.mu.Lock()
		if ctx.Err() == nil && m.checks[id] == old {
			m.checks[id] = next
			m.status.Integrity.summarize(m.checks)
			m.noteQuality()
		}
		m.mu.Unlock()
	}
}

func (m *Manager) audit(ctx context.Context, c Config) {
	var last, reviewed int64
	for ctx.Err() == nil {
		now := time.Now()
		// Leave a grace period for reordered packets and in-progress SAC writes.
		period := int64(c.Repair.Period)
		end := (now.Unix() - int64(c.Repair.Grace)) / period * period
		var err error
		if end > last && !(m.streamBusy() || m.store.RepairBusy()) {
			err = m.scan(ctx, c, end)
			if err == nil {
				last = end
			}
		} else if end == last {
			m.refreshChecks(ctx)
		}
		if c.Repair.Enabled && err == nil && now.Unix()/300 != reviewed && !(m.streamBusy() || m.store.RepairBusy()) {
			err = m.planReviews(ctx, c, now)
			if err == nil {
				reviewed = now.Unix() / 300
			}
		}
		busy := m.streamBusy() || m.store.RepairBusy()
		m.mu.Lock()
		if ctx.Err() == nil {
			s := &m.status.Integrity
			s.ScanError = ""
			if err != nil {
				s.ScanError = err.Error()
			} else if busy {
				s.ScanError = "采集积压，暂缓核查"
			}
		}
		m.mu.Unlock()
		select {
		case <-ctx.Done():
			return
		case <-time.After(3 * time.Second):
		}
	}
}

type repairJob struct {
	id             string
	begin, end     int64
	stage, attempt int
	ready          int64
}

// One upsert per channel and five-minute bucket, with a monotonic end and
// stage. An old in-flight attempt cannot clear a newly extended interval.
func (m *Manager) queue(ctx context.Context, address string, jobs []repairJob, source string, checked int64) error {
	tx, err := m.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	stmt, err := tx.PrepareContext(ctx, `INSERT INTO jopens_repairs(address,channel,begin,until_time,stage,attempts,due,missing,reason) VALUES(?,?,?,?,?,0,?,-1,'')
 ON CONFLICT(address,channel,begin) DO UPDATE SET
 until_time=max(until_time,excluded.until_time),stage=max(stage,excluded.stage),
		attempts=CASE WHEN excluded.stage>stage OR due<=0 OR excluded.until_time=begin+300 THEN 0 ELSE attempts END,
		due=CASE WHEN excluded.stage>stage OR due<=0 OR excluded.until_time=begin+300 THEN excluded.due
        WHEN attempts=0 THEN min(due,excluded.due) ELSE due END,missing=-1,reason=''
 WHERE excluded.stage>stage OR excluded.until_time>until_time`)
	if err != nil {
		return err
	}
	defer stmt.Close()
	now := time.Now().Unix()
	for _, j := range jobs {
		if _, err = stmt.ExecContext(ctx, address, j.id, j.begin, j.end, j.stage, max(now, j.ready)); err != nil {
			return err
		}
	}
	if source != "" {
		if _, err = tx.ExecContext(ctx, "INSERT OR REPLACE INTO jopens_audit_cursor VALUES(?,?)", source, checked); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// If the live stream has not reached this interval, its tail may still
// arrive. Coalesce these checks until the bucket closes. Interior gaps
// with newer live samples are eligible immediately after the grace period.
func liveRepair(id string, begin, end int64, p RepairPolicy, next time.Time) repairJob {
	j := repairJob{id: id, begin: begin, end: end}
	if end < begin+300 && next.Before(time.Unix(end, 0)) {
		j.ready = begin + 300 + int64(p.Grace)
	}
	return j
}

func (m *Manager) scan(ctx context.Context, c Config, end int64) error {
	p := m.policy()
	source := roundSource(Config{Address: c.Address, Scheduled: c.Channels})
	var cursor int64
	err := m.db.QueryRowContext(ctx, "SELECT checked FROM jopens_audit_cursor WHERE source=?", source).Scan(&cursor)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	checks := make(map[string]ChannelCheck, len(c.Channels))
	var jobs []repairJob
	begin := (end - 1) / 300 * 300
	for _, id := range c.Channels {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		r := m.checkChannel(ctx, id, end)
		checks[id] = r
		if p.Enabled && (r.Missing > 0 || r.Error != "") {
			m.mu.Lock()
			next := m.liveStats[id].next
			m.mu.Unlock()
			jobs = append(jobs, liveRepair(id, begin, end, p, next))
		}
	}
	if p.Enabled {
		// A stopped service has no incoming packets to trigger a gap event. Resume
		// from its durable checkpoint, limited to local data and the configured lookback.
		if cursor == 0 {
			cursor = (end - 1) / 3600 * 3600
		}
		cursor = max(cursor, end-int64(p.Lookback)*3600, m.store.RepairCutoff(time.Now())+3600)
		for t := cursor; t < end-int64(p.Period); {
			b := t / 300 * 300
			until := min(b+300, end)
			for id, r := range checks {
				if r.Expected > 0 {
					jobs = append(jobs, liveRepair(id, b, until, p, time.Time{}))
				}
			}
			t = until
			if len(jobs) >= 512 {
				if err := m.queue(ctx, c.Address, jobs, source, t); err != nil {
					return err
				}
				jobs = nil
			}
		}
		if err := m.queue(ctx, c.Address, jobs, source, end); err != nil {
			return err
		}
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if ctx.Err() != nil {
		return ctx.Err()
	}
	m.checks = checks
	m.status.Integrity.End = end
	m.status.Integrity.summarize(checks)
	m.noteQuality()
	return nil
}

func (m *Manager) planReviews(ctx context.Context, c Config, now time.Time) error {
	cutoff := m.store.RepairCutoff(now)
	if _, err := m.db.ExecContext(ctx, "DELETE FROM jopens_repairs WHERE begin<?", cutoff+3600); err != nil {
		return err
	}
	// Closed SAC files have a full-hour missing count from the finalizer.
	// Review after five minutes, again the next day, and before transfer.
	current := now.Add(-5 * time.Minute).Truncate(time.Hour).Unix()
	day := now.Add(-5 * time.Minute).In(sac.China)
	midnight := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, sac.China).Unix()
	hours, err := m.store.IncompleteJOPENS(ctx, cutoff+3600, current)
	if err != nil {
		return err
	}
	selected := map[string]bool{}
	for _, id := range c.Channels {
		selected[id] = true
	}
	var jobs []repairJob
	for hour, ids := range hours {
		stage := 0
		if c.Repair.Hourly {
			stage = 1
		}
		if c.Repair.Daily && hour < midnight {
			stage = 2
		}
		if c.Repair.PreArchive && hour == cutoff+3600 {
			stage = 3
		}
		if stage == 0 {
			continue
		}
		for _, id := range ids {
			if !selected[id] {
				continue
			}
			for b := hour; b < hour+3600; b += 300 {
				jobs = append(jobs, repairJob{id: id, begin: b, end: b + 300, stage: stage})
			}
			if len(jobs) >= 256 {
				if err := m.queue(ctx, c.Address, jobs, "", 0); err != nil {
					return err
				}
				jobs = nil
			}
		}
	}
	return m.queue(ctx, c.Address, jobs, "", 0)
}

func (m *Manager) nextRepair(ctx context.Context, base, ids string, busy ...string) (repairJob, error) {
	occupied := "[]"
	if len(busy) > 0 {
		occupied = busy[0]
	}
	var j repairJob
	err := m.db.QueryRowContext(ctx, `SELECT channel,begin,until_time,stage,attempts FROM jopens_repairs
 WHERE address=? AND due BETWEEN 1 AND ? AND channel IN (SELECT value FROM json_each(?))
 AND channel NOT IN (SELECT value FROM json_each(?)) ORDER BY CASE WHEN due=1 THEN -1 WHEN stage=0 AND until_time>=? THEN 0 WHEN stage=3 THEN 1 WHEN stage=0 THEN 2 WHEN stage=1 THEN 3 ELSE 4 END,due,begin DESC LIMIT 1`, base, time.Now().Unix(), ids, occupied, time.Now().Unix()-600-int64(m.policy().Grace)).Scan(&j.id, &j.begin, &j.end, &j.stage, &j.attempt)
	return j, err
}

func (m *Manager) repairCounts(ctx context.Context, base, ids string) error {
	var pending, retrying, failed, fixed int
	states := map[string]string{}
	rows, err := m.db.QueryContext(ctx, `SELECT channel,count(*) FILTER(WHERE due>0 AND attempts=0), count(*) FILTER(WHERE due>0 AND attempts>0),count(*) FILTER(WHERE due=-1),count(*) FILTER(WHERE due=0 AND added>0) FROM jopens_repairs WHERE address=? AND channel IN (SELECT value FROM json_each(?)) GROUP BY channel`, base, ids)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var a, b, c, d int
		if err := rows.Scan(&id, &a, &b, &c, &d); err != nil {
			return err
		}
		pending += a
		retrying += b
		failed += c
		fixed += d
		switch {
		case c > 0:
			states[id] = "failed"
		case b > 0:
			states[id] = "retry"
		case a > 0:
			states[id] = "pending"
		case d > 0:
			states[id] = "fixed"
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	rows.Close()
	m.claims.Lock()
	for id := range m.inflight {
		states[id] = "running"
	}
	m.claims.Unlock()
	m.mu.Lock()
	defer m.mu.Unlock()
	if ctx.Err() == nil {
		m.status.Integrity.Pending = pending
		m.status.Integrity.Fixed = fixed
		m.taskStates = states
		m.status.Integrity.Retrying = retrying
		m.status.Integrity.Unresolved = failed
	}
	return ctx.Err()
}

func (m *Manager) runRepair(ctx context.Context, base string, j repairJob) (bool, error) {
	begin, end := time.Unix(j.begin, 0), time.Unix(j.end, 0)
	_, report, missing, fetchErr := m.fill(ctx, base, j.id, begin, end, j.attempt)
	if ctx.Err() != nil {
		return false, ctx.Err()
	}
	reason := ""
	if fetchErr != nil {
		reason = fetchErr.Error()
	}
	var due int64
	if fetchErr != nil || missing > 0 {
		switch {
		case j.attempt+1 >= m.policy().Attempts:
			due = -1
		case j.attempt == 0:
			due = time.Now().Add(5 * time.Minute).Unix()
		default:
			due = time.Now().Add(time.Hour).Unix()
		}
	}
	_, err := m.db.ExecContext(ctx, `UPDATE jopens_repairs SET attempts=attempts+1,due=?,missing=?,reason=?,added=coalesce(added,0)+?
 WHERE address=? AND channel=? AND begin=? AND until_time=? AND stage=? AND attempts=? AND due>0`, due, missing, reason, report.Added, base, j.id, j.begin, j.end, j.stage, j.attempt)
	m.mu.Lock()
	check := m.checks[j.id]
	m.mu.Unlock()
	recheck := check.End > j.begin && check.End <= j.end
	if recheck {
		check = m.checkChannel(ctx, j.id, check.End)
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if ctx.Err() == nil {
		s := &m.status.Integrity

		s.Added += report.Added
		if recheck && check.End != 0 && check.End == s.End {
			m.checks[j.id] = check
			s.summarize(m.checks)
			m.noteQuality()
		}
	}
	if err != nil {
		return true, err
	}
	if errors.Is(fetchErr, noData) {
		fetchErr = nil
	}
	return report.Skipped == 0, fetchErr
}

func upgradeRepairs(ctx context.Context, db *sql.DB) error {
	var exists bool
	if err := db.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM pragma_table_info('jopens_repairs') WHERE name='added')").Scan(&exists); err != nil {
		return err
	}
	if !exists {
		_, err := db.ExecContext(ctx, "ALTER TABLE jopens_repairs ADD COLUMN added INTEGER")
		return err
	}
	return nil
}

type TaskKey struct {
	Channel string `json:"channel"`
	Begin   int64  `json:"begin"`
	End     int64  `json:"end"`
}
type RepairTask struct {
	TaskKey
	Stage    int    `json:"stage"`
	Attempts int    `json:"attempts"`
	Due      int64  `json:"due"`
	Missing  int64  `json:"missing"`
	Reason   string `json:"reason"`
	Added    *int64 `json:"added"`
	State    string `json:"state"`
}
type TaskPage struct {
	Items   []RepairTask `json:"items"`
	Total   int          `json:"total"`
	Enabled bool         `json:"enabled"`
}

func (m *Manager) Tasks(ctx context.Context, search, state string, page int) (TaskPage, error) {
	c := m.Status().Config
	result := TaskPage{Enabled: c.Realtime && c.Repair.Enabled, Items: []RepairTask{}}
	if page < 1 || page > 1000000 || len(search) > 100 {
		return result, errors.New("无效的查询范围")
	}
	filters := map[string]string{"all": "1", "pending": "due>0 AND attempts=0", "retry": "due>0 AND attempts>0", "failed": "due=-1", "fixed": "due=0 AND added>0", "verified": "due=0 AND missing=0 AND coalesce(added,0)=0", "issues": "due=-1 OR (due>0 AND attempts>0)"}
	clause, ok := filters[state]
	if !ok {
		return result, errors.New("无效的任务状态")
	}
	ids, _ := json.Marshal(c.Channels)
	where := " FROM jopens_repairs WHERE address=? AND channel IN (SELECT value FROM json_each(?)) AND instr(channel,?)>0 AND (" + clause + ")"
	args := []any{c.Address, string(ids), strings.ToUpper(strings.TrimSpace(search))}
	if err := m.db.QueryRowContext(ctx, "SELECT count(*)"+where, args...).Scan(&result.Total); err != nil {
		return result, err
	}
	rows, err := m.db.QueryContext(ctx, `SELECT channel,begin,until_time,stage,attempts,due,missing,reason,added,
 CASE WHEN due=-1 THEN 'failed' WHEN due=0 AND missing<0 THEN 'skipped' WHEN due=0 THEN CASE WHEN added>0 THEN 'fixed' ELSE 'verified' END WHEN attempts>0 THEN 'retry' ELSE 'pending' END`+where+" ORDER BY begin DESC,channel LIMIT 50 OFFSET ?", append(args, (page-1)*50)...)
	if err != nil {
		return result, err
	}
	defer rows.Close()
	for rows.Next() {
		var r RepairTask
		if err := rows.Scan(&r.Channel, &r.Begin, &r.End, &r.Stage, &r.Attempts, &r.Due, &r.Missing, &r.Reason, &r.Added, &r.State); err != nil {
			return result, err
		}
		result.Items = append(result.Items, r)
	}
	if err := rows.Err(); err != nil {
		return result, err
	}
	rows.Close()
	m.claims.Lock()
	defer m.claims.Unlock()
	for i, r := range result.Items {
		if j, ok := m.inflight[r.Channel]; ok && j.begin == r.Begin {
			result.Items[i].State = "running"
		}
	}
	return result, nil
}

func (m *Manager) RetryTasks(ctx context.Context, keys []TaskKey) error {
	if len(keys) < 1 || len(keys) > 100 {
		return errors.New("请选择 1 至 100 个待重试或未修复任务")
	}
	m.claims.Lock()
	defer m.claims.Unlock()
	c := m.Status().Config
	if !c.Realtime || !c.Repair.Enabled || m.store == nil {
		return errors.New("请先开启实时采集和自动修复")
	}
	selected := map[string]bool{}
	for _, id := range c.Channels {
		selected[id] = true
	}
	tx, err := m.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, k := range keys {
		j, active := m.inflight[k.Channel]
		if !selected[k.Channel] || active && j.begin == k.Begin || k.Begin < m.store.RepairCutoff(time.Now())+3600 {
			return errors.New("任务正在执行、已超出本地修复范围或通道已取消")
		}
		result, err := tx.ExecContext(ctx, `UPDATE jopens_repairs SET attempts=0,due=1 WHERE address=? AND channel=? AND begin=? AND until_time=? AND (due=-1 OR (due>0 AND attempts>0))`, c.Address, k.Channel, k.Begin, k.End)
		if err != nil {
			return err
		}
		if n, err := result.RowsAffected(); err != nil || n != 1 {
			return errors.New("任务状态已变化，请刷新后重新选择")
		}
	}
	return tx.Commit()
}

func (m *Manager) claim(ctx context.Context, c Config, ids string) (repairJob, error) {
	m.claims.Lock()
	defer m.claims.Unlock()
	occupied := []string{}
	for id := range m.inflight {
		occupied = append(occupied, id)
	}
	raw, _ := json.Marshal(occupied)
	j, err := m.nextRepair(ctx, c.Address, ids, string(raw))
	if err == nil {
		m.inflight[j.id] = j
		m.showActive(ctx)
	}
	return j, err
}
func (m *Manager) showActive(ctx context.Context) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if ctx.Err() != nil {
		return
	}
	s := &m.status.Integrity
	s.Current = ""
	for _, j := range m.inflight {
		s.Current = j.id + " " + time.Unix(j.begin, 0).In(sac.China).Format("01-02 15:04:05")
		if len(m.inflight) > 1 {
			s.Current += fmt.Sprintf(" 等 %d 个任务", len(m.inflight))
		}
		break
	}
}
func (m *Manager) repairLoop(ctx context.Context, c Config) {
	raw, _ := json.Marshal(c.Channels)
	ids := string(raw)
	var workers sync.WaitGroup
	defer workers.Wait()
	if c.Repair.Enabled {
		for range c.Repair.Workers {
			workers.Go(func() { m.repairWorker(ctx, c, ids) })
		}
	}
	for ctx.Err() == nil {
		if err := m.repairCounts(ctx, c.Address, ids); err != nil && ctx.Err() == nil {
			m.mu.Lock()
			if ctx.Err() == nil {
				m.status.Integrity.Error = err.Error()
			}
			m.mu.Unlock()
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(3 * time.Second):
		}
	}
}

// Yield background reads and writes when the SSS writer falls behind.
func (m *Manager) streamBusy() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.liveQueue != nil && len(m.liveQueue) >= cap(m.liveQueue)/2
}

func (m *Manager) repairWorker(ctx context.Context, c Config, ids string) {
	delay := time.Duration(0)
	for ctx.Err() == nil {
		select {
		case <-ctx.Done():
			return
		case <-time.After(delay):
		}
		delay = time.Second
		var err error
		if m.streamBusy() || m.store.RepairBusy() {
			err = errors.New("采集积压，暂缓修复")
		}
		if err == nil && m.HistorySpace != nil {
			err = m.HistorySpace()
		}
		if err == nil {
			var j repairJob
			j, err = m.claim(ctx, c, ids)
			if errors.Is(err, sql.ErrNoRows) {
				err = nil
			} else if err == nil {
				var used bool
				used, err = m.runRepair(ctx, c.Address, j)
				m.claims.Lock()
				delete(m.inflight, j.id)
				m.showActive(ctx)
				m.claims.Unlock()
				delay = 250 * time.Millisecond
				if !used {
					delay = 20 * time.Millisecond
				}
			}
		}
		m.mu.Lock()
		if ctx.Err() == nil {
			m.status.Integrity.Error = ""
			if err != nil {
				m.status.Integrity.Error = err.Error()
				delay = 5 * time.Second
			}
		}
		m.mu.Unlock()
	}
}
