package jopens

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"sync"
	"sync/atomic"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
)

type Config struct {
	Version         int          `json:"version"`
	Reconnect       int          `json:"reconnect"`
	Timeout         int          `json:"timeout"`
	Repair          RepairPolicy `json:"repair"`
	FetchFull       bool         `json:"fetch_full"`
	Realtime        bool         `json:"realtime"`
	CompactStations bool         `json:"compact_stations"`
	Username        string       `json:"username"`
	Password        string       `json:"password,omitempty"`
	Address         string       `json:"address"`
	Enabled         bool         `json:"enabled"`
	Channels        []string     `json:"channels"`
	Scheduled       []string     `json:"scheduled_channels"`
	Interval        int          `json:"interval"`
	Delay           int          `json:"delay"`
}
type Progress struct {
	TotalSeconds int64 `json:"total_seconds"`
	DoneSeconds  int64 `json:"done_seconds"`
	Expected     int64 `json:"expected"`
	Before       int64 `json:"before"`
	After        int64 `json:"after"`
	wave.WriteReport
	CountSince string `json:"count_since,omitempty"`
	Resumable  bool   `json:"resumable"`
	Missing    int64  `json:"last_missing"`

	Next      string `json:"next,omitempty"`
	LastWrite string `json:"last_write,omitempty"`
	Running   bool   `json:"running"`
	Current   string `json:"current"`
	Last      string `json:"last"`
	Samples   int64  `json:"samples"`
	Failed    int    `json:"failed"`
	Error     string `json:"error"`
}
type Status struct {
	Integrity   IntegrityStatus `json:"integrity"`
	PasswordSet bool            `json:"password_set"`
	Stream      StreamStatus    `json:"stream"`
	Config      Config          `json:"config"`
	Auto        Progress        `json:"auto"`
	History     Progress        `json:"history"`
}
type Manager struct {
	repairCancel              context.CancelFunc
	quality                   []QualityPoint
	claims                    sync.Mutex
	inflight                  map[string]repairJob
	taskStates                map[string]string
	backfills                 map[*backfill]struct{}
	store                     *wave.Collector
	fills                     [128]sync.Mutex
	checks                    map[string]ChannelCheck
	mu                        sync.Mutex
	ctx                       context.Context
	db                        *sql.DB
	save                      func(context.Context, []wave.Frame) error
	status                    Status
	countHour                 time.Time
	health                    healthRing
	auto, history             context.CancelFunc
	stream                    context.CancelFunc
	pendingLogin              *pendingLogin
	liveQueue                 *streamBuffer
	queueLimit                int
	streamDeadline            atomic.Int64
	active                    map[string]time.Time
	removed                   map[removedChannel]bool
	liveStats, scheduledStats map[string]ChannelStats
	workers                   sync.WaitGroup
	closed                    bool
	paused                    bool
	// Set at startup, before accepting history jobs.
	HistorySpace func() error
}

func (c *Config) validate(require bool) error {
	if err := c.validatePolicy(); err != nil {
		return err
	}
	if c.Interval < 10 || c.Interval > 300 || c.Delay < 0 || c.Delay > 3600 {
		return errors.New("采集周期应为 10–300 秒，延迟应为 0–3600 秒")
	}
	if c.Address != "" || require {
		address, err := endpoint(c.Address)
		if err != nil {
			return err
		}
		c.Address = address
	}
	if require && c.Realtime && len(c.Channels) == 0 {
		return errors.New("请为实时采集选择通道")
	}
	if require && c.Enabled && len(c.Scheduled) == 0 {
		return errors.New("请为定时采集选择通道")
	}
	if require && !c.Enabled && !c.Realtime && len(c.Channels) == 0 {
		return errors.New("请至少选择一个通道")
	}
	for _, list := range [][]string{c.Channels, c.Scheduled} {
		unique := map[string]bool{}
		for _, id := range list {
			if !channelID.MatchString(id) || unique[id] {
				return fmt.Errorf("通道无效或重复 %q", id)
			}
			unique[id] = true
		}
	}
	return nil
}

func New(ctx context.Context, db *sql.DB, save func(context.Context, []wave.Frame) error) (*Manager, error) {
	return newManager(ctx, db, save, nil, nil, false)
}

func NewWithCollector(ctx context.Context, db *sql.DB, store *wave.Collector, space func() error, paused bool) (*Manager, error) {
	return newManager(ctx, db, store.SaveJOPENS, store, space, paused)
}

func newManager(ctx context.Context, db *sql.DB, save func(context.Context, []wave.Frame) error, store *wave.Collector, space func() error, paused bool) (*Manager, error) {
	_, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS jopens_settings(id INTEGER PRIMARY KEY,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS jopens_removed(address TEXT,channel TEXT,PRIMARY KEY(address,channel));
 CREATE TABLE IF NOT EXISTS jopens_cursor(address TEXT,channel TEXT,until_time INTEGER,PRIMARY KEY(address,channel));`+jobSchema+healthSchema+roundsSchema+repairSchema)
	if err != nil {
		return nil, err
	}
	m := &Manager{ctx: ctx, db: db, save: save, store: store, HistorySpace: space, inflight: map[string]repairJob{}}
	if err := m.loadRemoved(ctx); err != nil {
		return nil, err
	}
	var c Config
	var raw string
	err = db.QueryRowContext(ctx, "SELECT body FROM jopens_settings WHERE id=1").Scan(&raw)
	if err == nil {
		if err = json.Unmarshal([]byte(raw), &c); err != nil {
			return nil, err
		}
	} else if errors.Is(err, sql.ErrNoRows) {
		c = Config{Version: 2, Timeout: 30, Reconnect: 5, Repair: defaultPolicy(), Interval: 60, Delay: 60, Channels: []string{}, Scheduled: []string{}}
	} else {
		return nil, err
	}
	if err = c.validate(c.Enabled || c.Realtime); err != nil {
		return nil, err
	}
	if _, p, err := m.loadJob(); err == nil {
		m.status.History = p
	} else if !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}
	if err = m.loadHealth(ctx); err != nil {
		return nil, err
	}
	if err = m.loadRounds(ctx, c); err != nil {
		return nil, err
	}
	m.mu.Lock()
	m.apply(c, paused)
	m.mu.Unlock()
	m.startHealth()
	return m, nil
}

func (m *Manager) Close() {
	m.mu.Lock()
	m.closed = true
	pending := m.pendingLogin
	m.pendingLogin = nil
	if m.repairCancel != nil {
		m.repairCancel()
	}
	if m.stream != nil {
		m.stream()
	}
	if m.auto != nil {
		m.auto()
	}
	if m.history != nil {
		m.history()
	}
	m.mu.Unlock()
	if pending != nil {
		pending.timer.Stop()
		pending.session.close()
	}
	m.workers.Wait()
	if m.health.stop != nil {
		m.health.stop()
		<-m.health.done
		m.flushHealth(true)
	}
}
func (m *Manager) Status() Status {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.rollCounters(time.Now())
	s := m.status
	s.PasswordSet = s.Config.Password != ""
	s.Config.Password = ""
	s.Stream.Selected = len(s.Config.Channels)
	s.Stream.QueueDepth, s.Stream.QueueCapacity = m.liveQueue.size()
	s.Stream.BufferLimit = int64(m.store.IOPolicy().Bytes)
	if m.liveQueue != nil {
		s.Stream.PendingBytes = m.liveQueue.pendingBytes.Load()
	}
	fresh := false
	if s.Stream.Connected {
		for _, t := range m.active {
			fresh = fresh || time.Since(t) < 3*time.Second
			if time.Since(t) < time.Duration(s.Config.Timeout)*time.Second {
				s.Stream.Online++
			}
		}
	}
	if !fresh {
		s.Stream.Speed = 0
	}
	return s
}

func (m *Manager) credentials(c *Config) error {
	old := m.status.Config
	if c.Password == "" && c.Username == old.Username && c.Address == old.Address {
		c.Password = old.Password
	}
	if c.Realtime && (c.Username == "" || c.Password == "") {
		return errors.New("实时采集需要 SSS 用户名和密码")
	}
	if c.Password != "" && (c.Username == "" || c.Address == "") {
		return errors.New("请填写服务器地址和用户名")
	}
	return nil
}

func (m *Manager) Update(ctx context.Context, c Config) error {
	if err := c.validate(c.Enabled || c.Realtime); err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.closed {
		return context.Canceled
	}
	if c.Channels == nil {
		c.Channels = []string{}
	}
	if c.Scheduled == nil {
		c.Scheduled = []string{}
	}
	if err := m.credentials(&c); err != nil {
		return err
	}
	body, err := json.Marshal(c)
	if err != nil {
		return err
	}
	if _, err = m.db.ExecContext(ctx, "INSERT OR REPLACE INTO jopens_settings VALUES(1,?)", string(body)); err != nil {
		return err
	}
	if roundSource(m.status.Config) != roundSource(c) {
		m.health.rounds = nil
	}
	m.apply(c, m.paused)
	return nil
}

func (m *Manager) PauseIngest(paused bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if !m.closed && paused != m.paused {
		m.apply(m.status.Config, paused)
	}
}

func (m *Manager) apply(c Config, paused bool) {
	now := time.Now()
	m.rollCounters(now)
	defer m.minuteLocked(now)
	since := now.In(sac.China).Format(time.DateTime)
	old := m.status.Config
	// Compare effective worker settings while retaining the configured subscriptions.
	if m.paused {
		old.Realtime, old.Enabled = false, false
	}
	m.status.Config, m.paused = c, paused
	if paused {
		c.Realtime, c.Enabled = false, false
	}
	sameSource := old.Address == c.Address && slices.Equal(old.Channels, c.Channels)
	if !sameSource || old.Realtime != c.Realtime || old.Username != c.Username || old.Password != c.Password || old.Timeout != c.Timeout || old.Reconnect != c.Reconnect || old.CompactStations != c.CompactStations {
		if m.stream != nil {
			m.stream()
		}
		m.active = make(map[string]time.Time)
		m.liveStats = make(map[string]ChannelStats)
		m.noteStreamProgress(c, time.Now())
		m.status.Stream = StreamStatus{Enabled: c.Realtime, CountSince: since}
		if c.Realtime {
			ctx, cancel := context.WithCancel(m.ctx)
			m.stream = cancel
			m.workers.Go(func() { m.subscribe(ctx, c) })
		}
	}
	if !sameSource || old.Realtime != c.Realtime || old.Repair != c.Repair {
		if m.repairCancel != nil {
			m.repairCancel()
		}
		m.status.Integrity = IntegrityStatus{Running: c.Realtime && m.store != nil, Enabled: c.Repair.Enabled, Period: c.Repair.Period, Grace: c.Repair.Grace}
		m.checks = nil
		m.quality = nil
		m.taskStates = nil
		if c.Realtime && m.store != nil {
			ctx, cancel := context.WithCancel(m.ctx)
			m.repairCancel = cancel
			m.workers.Go(func() { m.audit(ctx, c) })
			m.workers.Go(func() { m.repairLoop(ctx, c) })
		}
	}
	if sameSource && old.Realtime == c.Realtime && old.Repair.Grace == c.Repair.Grace && slices.Equal(old.Scheduled, c.Scheduled) && old.Enabled == c.Enabled && old.Interval == c.Interval && old.Delay == c.Delay && old.FetchFull == c.FetchFull {
		return
	}
	if m.auto != nil {
		m.auto()
	}
	m.health.current = ScheduledRound{}
	m.status.Auto = Progress{Running: c.Enabled, CountSince: since}
	m.scheduledStats = make(map[string]ChannelStats)
	if !c.Enabled {
		return
	}
	ctx, cancel := context.WithCancel(m.ctx)
	m.auto = cancel
	m.workers.Go(func() { m.poll(ctx, c) })
}

type RepairPolicy struct {
	Enabled    bool `json:"enabled"`
	Period     int  `json:"period"`
	Grace      int  `json:"grace"`
	Attempts   int  `json:"attempts"`
	Workers    int  `json:"workers"`
	Lookback   int  `json:"lookback"`
	Hourly     bool `json:"hourly"`
	Daily      bool `json:"daily"`
	PreArchive bool `json:"pre_archive"`
}

func defaultPolicy() RepairPolicy {
	return RepairPolicy{Enabled: true, Period: 30, Grace: 30, Attempts: 3, Workers: 1, Lookback: 24, Hourly: true, Daily: true, PreArchive: true}
}

func (c *Config) validatePolicy() error {
	if c.Version != 2 {
		return errors.New("JOPENS 设置需要新版格式，请刷新页面后重新保存")
	}
	if c.Timeout < 5 || c.Timeout > 600 || c.Reconnect < 1 || c.Reconnect > 300 {
		return errors.New("收数超时应为 5–600 秒，重连间隔应为 1–300 秒")
	}
	p := c.Repair
	switch p.Period {
	case 10, 15, 30, 60, 150, 300:
	default:
		return errors.New("请选择有效的完整性检查周期")
	}
	if p.Grace < 0 || p.Grace > 3600 || p.Attempts < 1 || p.Attempts > 10 || p.Workers < 1 || p.Workers > 4 || p.Lookback < 1 || p.Lookback > 168 {
		return errors.New("等待时间应为 0–3600 秒，尝试次数 1–10，并发数 1–4，追溯范围 1–168 小时")
	}
	return nil
}

func (m *Manager) policy() RepairPolicy {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.status.Config.Repair
}
