package jopens

import (
	"bufio"
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"strings"
	"sync/atomic"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
)

type StreamStatus struct {
	PendingBytes  int64 `json:"pending_bytes"`
	BufferLimit   int64 `json:"buffer_limit"`
	QueueDepth    int   `json:"queue_depth"`
	QueueCapacity int   `json:"queue_capacity"`
	Wide          bool  `json:"wide"`
	Compact       bool  `json:"compact"`
	Speed         int64 `json:"speed"`
	wave.WriteReport
	CountSince   string `json:"count_since"`
	Enabled      bool   `json:"enabled"`
	Connected    bool   `json:"connected"`
	Selected     int    `json:"selected"`
	Online       int    `json:"online"`
	Samples      int64  `json:"samples"`
	Records      int64  `json:"records"`
	Reconnects   int    `json:"reconnects"`
	LastReceived string `json:"last_received"`
	LastSample   string `json:"last_sample"`
	Error        string `json:"error"`
}

type session struct {
	client *http.Client
	base   string
}

// SSS 6.0 puts credentials in the login path. Never return the underlying
// request error, redirect the request, or reuse cookies across sessions.
func login(ctx context.Context, c Config) (*session, error) {
	base := strings.TrimSuffix(c.Address, "/jopens-ws/app/aws/") + "/jopens-sss/sss/"
	jar, _ := cookiejar.New(nil)
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.Proxy = nil
	transport.ResponseHeaderTimeout = 20 * time.Second
	s := &session{client: &http.Client{Jar: jar, Transport: transport, CheckRedirect: client.CheckRedirect}, base: base}
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, "GET", base+"login;user="+url.PathEscape(c.Username)+";pass="+url.PathEscape(c.Password), nil)
	if err != nil {
		return nil, errors.New("SSS 地址错误")
	}
	res, err := s.client.Do(req)
	if err != nil {
		s.client.CloseIdleConnections()
		return nil, errors.New("SSS 登录连接失败，请检查地址和网络")
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 1024))
	if err != nil || res.StatusCode != 200 || !strings.HasPrefix(string(body), "OK ") || len(jar.Cookies(req.URL)) == 0 {
		s.client.CloseIdleConnections()
		return nil, errors.New("SSS 登录失败，请检查账号、密码与访问权限")
	}
	return s, nil
}
func (s *session) close() {
	defer s.client.CloseIdleConnections()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, "GET", s.base+"logout", nil)
	if r, err := s.client.Do(req); err == nil {
		r.Body.Close()
	}
}

type pendingLogin struct {
	session                     *session
	timer                       *time.Timer
	address, username, password string
}

// Login keeps the authenticated session available for the next matching stream.
func (m *Manager) Login(ctx context.Context, c Config) error {
	base, err := endpoint(c.Address)
	if err != nil {
		return err
	}
	c.Address = base
	c.Realtime = true
	m.mu.Lock()
	if m.closed {
		m.mu.Unlock()
		return context.Canceled
	}
	err = m.credentials(&c)
	current := m.status.Config
	connected := m.status.Stream.Connected && c.Address == current.Address && c.Username == current.Username && c.Password == current.Password
	m.mu.Unlock()
	if err == nil && connected {
		return nil
	}
	if err != nil {
		return err
	}
	s, err := login(ctx, c)
	if err != nil {
		return err
	}
	m.mu.Lock()
	if m.closed {
		m.mu.Unlock()
		s.close()
		return context.Canceled
	}
	old := m.pendingLogin
	p := &pendingLogin{session: s, address: c.Address, username: c.Username, password: c.Password}
	m.pendingLogin = p
	p.timer = time.AfterFunc(10*time.Minute, func() {
		m.mu.Lock()
		if m.pendingLogin != p {
			m.mu.Unlock()
			return
		}
		m.pendingLogin = nil
		m.mu.Unlock()
		s.close()
	})
	m.mu.Unlock()
	if old != nil {
		old.timer.Stop()
		old.session.close()
	}
	return nil
}

func (m *Manager) streamSession(ctx context.Context, c Config) (*session, error) {
	m.mu.Lock()
	p := m.pendingLogin
	if p != nil && p.address == c.Address && p.username == c.Username && p.password == c.Password && ctx.Err() == nil {
		m.pendingLogin = nil
		p.timer.Stop()
		m.mu.Unlock()
		return p.session, nil
	}
	m.mu.Unlock()
	return login(ctx, c)
}

const stationLimit = 960

// Long enumerations can silently lose the tail of the station list on SSS.
// JOPENS 6 supports a regex selector. Always filter decoded IDs locally.
func subscription(ids []string) (string, map[string]bool) {
	stations := []string{}
	selected := map[string]bool{}
	seen := map[string]bool{}
	for _, id := range ids {
		parts := strings.Split(id, ".")
		station := parts[0] + "." + parts[1]
		if !seen[station] {
			stations = append(stations, station)
			seen[station] = true
		}
		selected[id] = true
	}
	query := strings.Join(stations, " ")
	if len(url.PathEscape(query)) > stationLimit {
		query = ".*"
	}
	return query, selected
}

// Validated station codes contain only ASCII letters and digits. Group
// identical prefixes by final character without filling unselected holes.
func compactStations(ids []string) string {
	groups := map[string]string{}
	var prefixes []string
	for _, id := range ids {
		parts := strings.Split(id, ".")
		station := parts[1]
		prefix := parts[0] + "[.]" + station[:len(station)-1]
		last := station[len(station)-1:]
		if groups[prefix] == "" {
			prefixes = append(prefixes, prefix)
		}
		if !strings.Contains(groups[prefix], last) {
			groups[prefix] += last
		}
	}
	var expressions []string
	for _, prefix := range prefixes {
		suffix := groups[prefix]
		if len(suffix) > 1 {
			suffix = "[" + suffix + "]"
		}
		expressions = append(expressions, prefix+suffix)
	}
	query := "^(" + strings.Join(expressions, "|") + ")$"
	if len(expressions) == 0 || len(url.PathEscape(query)) > stationLimit {
		return ".*"
	}
	return query
}

func (m *Manager) subscribe(ctx context.Context, c Config) {
	query, selected := subscription(c.Channels)
	if query == ".*" && c.CompactStations {
		query = compactStations(c.Channels)
	}
	for ctx.Err() == nil {
		err := m.runStream(ctx, c, query, selected)
		if strings.HasPrefix(query, "^") {
			// A server may reject regex syntax or deliver no matching data.
			// Prioritize coverage on subsequent connections.
			query = ".*"
		}
		m.mu.Lock()
		if ctx.Err() != nil {
			m.mu.Unlock()
			return
		}
		now := time.Now()
		m.rollCounters(now)
		m.minuteLocked(now).Live.Reconnects++
		m.status.Stream.Connected = false
		m.status.Stream.Error = err.Error()
		m.status.Stream.Reconnects++
		m.mu.Unlock()
		select {
		case <-ctx.Done():
			return
		case <-time.After(time.Duration(c.Reconnect) * time.Second):
		}
	}
}

func (m *Manager) runStream(parent context.Context, c Config, stations string, selected map[string]bool) error {
	ctx, cancel := context.WithCancel(parent)
	defer cancel()
	s, err := m.streamSession(ctx, c)
	if err != nil {
		return err
	}
	defer s.close()
	req, err := http.NewRequestWithContext(ctx, "GET", s.base+"retr;staList="+url.PathEscape(stations), nil)
	if err != nil {
		return errors.New("SSS 订阅请求创建失败")
	}
	resp, err := s.client.Do(req)
	if err != nil {
		return errors.New("SSS 订阅连接失败或超时")
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return fmt.Errorf("SSS 订阅失败，HTTP %d", resp.StatusCode)
	}
	m.mu.Lock()
	if parent.Err() == nil {
		m.status.Stream.Connected = true
		m.status.Stream.Wide = stations == ".*"
		m.status.Stream.Compact = strings.HasPrefix(stations, "^")
		m.status.Stream.Error = ""
		m.active = make(map[string]time.Time)
	}
	m.mu.Unlock()

	m.mu.Lock()
	frames := newStreamBuffer(m.queueLimit)
	if parent.Err() == nil {
		m.liveQueue = frames
	}
	m.mu.Unlock()
	defer func() {
		m.mu.Lock()
		if m.liveQueue == frames {
			m.liveQueue = nil
		}
		m.mu.Unlock()
	}()
	done := make(chan error, 1)
	var queue streamQueueStats
	go func() { defer close(done); done <- queue.read(ctx, resp.Body, selected, frames); frames.close() }()
	defer func() { cancel(); resp.Body.Close(); <-done }()
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	last := time.Now()
	measured := last
	var batch []wave.Frame
	var batchBytes int64
	batchStart := time.Now()

	windows := map[string]*packetWindow{}
	emit := func(f wave.Frame) {
		batch = append(batch, f)
		batchBytes += int64(4 * len(f.Samples))
		frames.pendingBytes.Store(batchBytes)
	}
	adjusted := map[string]int{}
	drain := func(all bool) {
		for id, w := range windows {
			if len(w.pending) > 0 && (all || time.Since(w.heldAt) >= alignmentWindow) {
				if n := w.drain(emit); n > 0 {
					adjusted[id] += n
				}
			}
		}
	}

	var decodeErrors int
	var lastDecodeErr error
	var invalidSinceLast bool
	flush := func() error {
		if decodeErrors > 0 {
			m.mu.Lock()
			if parent.Err() == nil {
				live := &m.minuteLocked(time.Now()).Live
				live.DecodeErrors += decodeErrors
				live.LastDecodeError = lastDecodeErr.Error()
			}
			m.mu.Unlock()
			decodeErrors = 0
		}
		if len(batch) == 0 {
			return nil
		}
		// Finish the current batch even when the administrator closes the stream.
		var budget wave.RealtimeWriteBudget
		writeCtx, finish := context.WithTimeout(budget.Context(context.WithoutCancel(ctx)), wave.QueueTimeout+wave.WriteTimeout)
		defer finish()
		var report wave.WriteReport
		started := time.Now()
		err := m.save(wave.WithWriteReport(writeCtx, &report), batch)
		// Reuse the original deadline. SAC checks existing samples again if
		// the first attempt committed only part of the batch.
		retried := false
		if err != nil && writeCtx.Err() == nil && !errors.Is(err, context.DeadlineExceeded) && budget.Queue < wave.QueueTimeout && budget.Write < wave.WriteTimeout {
			select {
			case <-writeCtx.Done():
			case <-time.After(200 * time.Millisecond):
				retried = true
				report = wave.WriteReport{}
				err = m.save(wave.WithWriteReport(writeCtx, &report), batch)
			}
		}
		writeMS := budget.Write.Milliseconds()
		if budget.Write == 0 && budget.Queue == 0 {
			writeMS = time.Since(started).Milliseconds()
		}
		if err != nil {
			log.Printf("JOPENS SSS 写入失败 frames=%d lock_wait=%s write=%s: %v", len(batch), budget.Queue, budget.Write, err)
		}
		m.mu.Lock()
		defer m.mu.Unlock()
		if parent.Err() != nil {
			// A stopped subscription may still be draining its queue.
			// Do not replay this batch or attach it to the next session.
			clear(batch)
			batch = batch[:0]
			batchBytes = 0
			frames.pendingBytes.Store(0)
			return err
		}
		now := time.Now()
		m.rollCounters(now)
		counts := &m.minuteLocked(now).Live
		if retried {
			counts.WriteRetries++
		}
		counts.QueuePeak = max(counts.QueuePeak, int(queue.peak.Swap(0)))
		counts.WaitMaxMS = max(counts.WaitMaxMS, queue.wait.Swap(0))
		counts.LockWaitMaxMS = max(counts.LockWaitMaxMS, budget.Queue.Milliseconds())
		counts.WriteMaxMS = max(counts.WriteMaxMS, writeMS)
		if err != nil {
			counts.Failed++
			if errors.Is(err, context.DeadlineExceeded) && budget.Queue >= wave.QueueTimeout {
				return fmt.Errorf("SSS 写入排队超时：%w", err)
			}
			return fmt.Errorf("SSS 写盘失败（排队 %d ms，写入 %d ms）：%w", budget.Queue.Milliseconds(), writeMS, err)
		}
		m.noteStreamProgress(c, now)
		counts.WriteReport.Add(report)
		st := &m.status.Stream
		previous := st.Samples
		st.WriteReport.Add(report)
		st.LastReceived = last.In(sac.China).Format("2006-01-02 15:04:05.000000000")
		var restored []string
		for id, n := range adjusted {
			counts.Adjusted += n
			stats := m.liveStats[id]
			stats.Adjusted += n
			m.liveStats[id] = stats
		}
		clear(adjusted)
		for _, f := range batch {
			id := strings.Join([]string{f.Station.Network, f.Station.Node, f.Station.Group, f.Channel}, ".")
			m.active[id] = last
			if len(m.removed) > 0 && m.removed[removedChannel{c.Address, id}] {
				restored = append(restored, id)
			}
			stats := m.liveStats[id]
			stats.noteLive(f, st.LastReceived)
			m.liveStats[id] = stats
			counts.Samples += int64(len(f.Samples))
			st.Records++
			st.Samples += int64(len(f.Samples))
			sample := f.Start.Add(wave.SampleOffset(len(f.Samples)-1, f.Rate))
			st.LastSample = max(st.LastSample, sample.In(sac.China).Format("2006-01-02 15:04:05.000000000"))
		}
		if len(restored) > 0 {
			m.restoreChannelsLocked(c.Address, restored)
		}
		st.Speed = int64(float64(st.Samples-previous) / max(0.001, now.Sub(measured).Seconds()))
		measured = now
		clear(batch)
		batch = batch[:0]
		batchStart = time.Now()
		batchBytes = 0
		frames.pendingBytes.Store(0)
		return nil
	}
	var timeoutErr error
	for {
		select {
		case <-frames.ready:
			f, ok := frames.pop()
			if !ok {
				drain(true)
				if err := flush(); err != nil {
					return err
				}
				if timeoutErr != nil {
					return timeoutErr
				}
				return <-done
			}
			if f.decodeErr != nil {
				decodeErrors++
				invalidSinceLast = true
				lastDecodeErr = fmt.Errorf("%s：%w", f.id, f.decodeErr)
				if w := windows[f.id]; w != nil {
					adjusted[f.id] += w.drain(emit)
				}
				continue
			}
			last = time.Now()
			invalidSinceLast = false
			w := windows[f.id]
			if w == nil {
				w = &packetWindow{}
				windows[f.id] = w
			}
			if n := w.accept(f.clock, f.Frame, emit); n > 0 {
				adjusted[f.id] += n
			}
			policy := m.store.IOPolicy()
			if len(batch) >= policy.Records || batchBytes >= int64(policy.Bytes) {
				if err := flush(); err != nil {
					return err
				}
			}
		case <-ticker.C:
			drain(false)
			if len(windows) >= 64 && len(batch) > 0 && time.Since(batchStart) < min(m.store.IOPolicy().Delay, time.Duration(c.Timeout)*time.Second) {
				continue
			}
			if err := flush(); err != nil {
				return err
			}
			if n, _ := frames.size(); n == 0 && time.Since(last) > time.Duration(c.Timeout)*time.Second {
				// Stop the reader, then take the normal EOF path. This drains
				// queued packets and alignment windows even for short timeouts.
				timeoutErr = fmt.Errorf("%d 秒未收到所选通道波形，请检查台站和订阅权限", c.Timeout)
				if invalidSinceLast {
					timeoutErr = fmt.Errorf("%d 秒未收到有效波形，最近解码失败 %w", c.Timeout, lastDecodeErr)
				}
				ticker.Stop()
				cancel()
				resp.Body.Close()
			}
		}
	}
}

type streamQueueStats struct {
	peak, wait atomic.Int64
}

func recordPeak(counter *atomic.Int64, value int64) {
	for old := counter.Load(); old < value; old = counter.Load() {
		if counter.CompareAndSwap(old, value) {
			return
		}
	}
}

// Use blockette 1000 for framing. A single HTTP read may span multiple
// MiniSEED records or contain only a fragment of a header.
func (q *streamQueueStats) read(ctx context.Context, body io.Reader, selected map[string]bool, out *streamBuffer) error {
	r := bufio.NewReaderSize(body, 65536)
	capture := openCapture(selected)
	if capture != nil {
		defer close(capture.records)
	}
	previous := -1
	var run uint64

	for ctx.Err() == nil {
		prefix, err := r.Peek(3)
		if err != nil {
			return errors.New("SSS 实时流已断开")
		}
		if string(prefix) == "ERR" {
			return errors.New("SSS 拒绝订阅，请检查台站权限")
		}
		header, err := r.Peek(48)
		if err != nil {
			return invalid
		}
		off := int(binary.BigEndian.Uint16(header[44:]))
		size := 0
		for i := int(binary.BigEndian.Uint16(header[46:])); i >= 48 && i+8 <= off; {
			b, err := r.Peek(i + 8)
			if err != nil {
				return invalid
			}
			if binary.BigEndian.Uint16(b[i:]) == 1000 {
				if b[i+6] < 8 || b[i+6] > 16 {
					return invalid
				}
				size = 1 << b[i+6]
				break
			}
			next := int(binary.BigEndian.Uint16(b[i+2:]))
			if next <= i {
				return invalid
			}
			i = next
		}
		if size <= off || size == 0 {
			return invalid
		}
		b, err := r.Peek(size)
		if err != nil {
			return invalid
		}
		// Count even unselected channels. Only bridge a gap in per-channel
		// numbers if we saw every intervening number on this connection.
		seq := recordNumber(b)
		if !nextRecord(previous, seq) {
			run++
		}
		previous = seq
		field := func(i, j int) string { return strings.TrimSpace(string(b[i:j])) }
		id := strings.Join([]string{field(18, 20), field(8, 13), field(13, 15), field(15, 18)}, ".")
		if selected[id] {
			if capture != nil && id == capture.id {
				capture.add(b)
			}
			f, clock, _, err := timedRecord(b, id)
			if err != nil {
				// Only isolate a complete, framed SSS record of a documented size.
				// Break sequence continuity even for interleaved channels.
				if size != 256 && size != 512 {
					return err
				}
				run++
				f = wave.Frame{}
			}
			clock.streamRun = run
			start := time.Now()
			packet := streamPacket{Frame: f, id: id, clock: clock, decodeErr: err}
			n, err := out.push(ctx, packet)
			if err != nil {
				return err
			}
			recordPeak(&q.peak, int64(n))
			recordPeak(&q.wait, time.Since(start).Milliseconds())
		}
		r.Discard(size)
	}
	return ctx.Err()
}
