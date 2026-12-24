package wave

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"os"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"sacmanager/internal/protocol"
)

// Each queued packet keeps the decode rules that were active on arrival.
type collectionPolicy struct {
	rawLayouts                        map[string]string
	maxPast, maxFuture, archiveWindow time.Duration
}

func (c *Collector) UpdatePolicy(layouts map[string]string, past, future, window time.Duration) {
	c.policy.Store(&collectionPolicy{layouts, past, future, window})
}
func (c *Collector) currentPolicy() collectionPolicy {
	if p := c.policy.Load(); p != nil {
		return *p
	}
	return collectionPolicy{c.rawLayouts, c.maxPast, c.maxFuture, c.archiveWindow}
}
func (c *Collector) packetPolicy(m message) collectionPolicy {
	if m.policy != nil {
		return *m.policy
	}
	return c.currentPolicy()
}

type message struct {
	policy   *collectionPolicy
	shift    time.Duration // retained across backfill and write retries
	topic    string
	payload  []byte
	ack      func()
	received time.Time
}

const finalizeQueueLimit = 512
const backfillQueueLimit = 4096

// backlogBusyBytes is the ingest backlog at which hour finalization and archive
// copying yield to the live writer, mirroring the old queue-length gate.
const backlogBusyBytes = 32 * 1024 * 1024

type Collector struct {
	ioPolicy         atomic.Pointer[IOPolicy]
	archivePace      archivePacer
	CheckBuffer      func() error
	pendingBytes     atomic.Int64
	writeSince       atomic.Int64
	failedSince      atomic.Int64
	lastWritten      atomic.Int64
	lastReceived     atomic.Int64
	policy           atomic.Pointer[collectionPolicy]
	archive          *Archive
	rawLayouts       map[string]string
	archiveWindow    time.Duration
	maxPast          time.Duration
	maxFuture        time.Duration
	queue            *Queue
	writeRecovery    *Queue
	recentFrames     *recentFrames
	frameCacheView   atomic.Pointer[FrameCacheSnapshot]
	frameCacheResize atomic.Pointer[frameCacheResize]
	frameCacheWake   chan struct{}
	recentAudit      *recentAudit
	cachedGaps       chan cachedGap
	diagnostics      *ingestDiagnostics
	notify           chan struct{}
	submitMu         sync.Mutex
	submitCond       *sync.Cond
	submitters       int
	closed           bool
	submitted        atomic.Uint64
	decoded          atomic.Uint64
	invalid          atomic.Uint64
	stale            atomic.Uint64
	written          atomic.Uint64
	qos0             atomic.Uint64
	dropped          atomic.Uint64
	acksDropped      atomic.Uint64
	layoutDeferred   atomic.Uint64
	layoutOverflow   atomic.Uint64
	writeRecovered   atomic.Uint64
	recoveryLost     atomic.Uint64
	cacheReplayed    atomic.Uint64
	cacheGapDrops    atomic.Uint64
	liveWriting      atomic.Bool
	dropMu           sync.Mutex
	dropStats        map[string]*stationDrops
	stationLogNext   map[string]time.Time // owned by the minute reporter
	arrivalMu        sync.Mutex
	arrivals         map[string]arrivalState
	arrivalLast      time.Time
	readerMax        atomic.Int64
	arrivalGaps      atomic.Uint64
	arrivalMax       atomic.Int64
}

// arrivalState tracks the delivery cadence of one topic at Submit.
type arrivalState struct {
	at   time.Time
	step time.Duration
}

// noteArrival counts unusual delivery intervals. Bursts and callback delays
// can both affect the interval, so these counters are not packet loss counts.
func (c *Collector) noteArrival(topic string, now time.Time) {
	c.arrivalMu.Lock()
	if c.arrivals == nil {
		c.arrivals = make(map[string]arrivalState)
	}
	last := c.arrivalLast
	prev, seen := c.arrivals[topic]
	c.arrivalLast = now
	c.arrivals[topic] = arrivalState{at: now, step: now.Sub(prev.at)}
	if len(c.arrivals) > 4096 {
		// Station identifiers change over time; keep the map from growing without
		// bound on a long-running deployment.
		c.arrivals = map[string]arrivalState{topic: {at: now}}
	}
	c.arrivalMu.Unlock()
	if !last.IsZero() {
		noteMax(&c.readerMax, now.Sub(last))
	}
	if !seen || prev.step == 0 || prev.step >= 2*time.Second {
		return
	}
	if gap := now.Sub(prev.at); gap > 250*time.Millisecond && gap > prev.step+150*time.Millisecond {
		c.arrivalGaps.Add(1)
		noteMax(&c.arrivalMax, gap)
	}
}

// stationDrops attributes discarded frames to their station so operators can
// tell a clock-skewed device from a broken one.
type stationDrops struct {
	stale, invalid, empty      uint64
	staleDetail, invalidDetail string
}

func NewCollector(db *sql.DB, project, storage string, rawLayouts map[string]string, maxPast, maxFuture time.Duration, frameCacheBytes int64) (*Collector, error) {
	if frameCacheBytes <= 0 {
		return nil, errors.New("frame cache capacity must be positive")
	}
	archive, err := NewArchive(db, project, storage)
	if err != nil {
		return nil, err
	}
	collector := &Collector{
		archive:    archive,
		rawLayouts: rawLayouts,
		maxPast:    maxPast, archiveWindow: maxPast,
		maxFuture:      maxFuture,
		queue:          NewQueue(QueueCapacityBytes),
		writeRecovery:  NewQueue(writeRecoveryBytes),
		recentFrames:   newRecentFrames(frameCacheBytes),
		frameCacheWake: make(chan struct{}, 1),
		recentAudit:    newRecentAudit(),
		cachedGaps:     make(chan cachedGap, recentGapQueueSize),
		notify:         make(chan struct{}, 1),
		arrivals:       make(map[string]arrivalState),
	}
	archive.transfer = collector
	archive.noteCacheGap = collector.requestCachedGap
	collector.publishFrameCache(time.Now())
	return collector, nil
}

func (c collectionPolicy) layout(station Station) string {
	return c.rawLayouts[station.Network+"/"+station.Group+"/"+station.Node]
}

func (c *Collector) SetArchiveReader(reader *sql.DB) { c.archive.reader = reader }

// Close drops idle handles after the live and history workers stop.
func (c *Collector) Close() error {
	if c.archive != nil {
		c.archive.handles.resize(0)
	}
	return nil
}

// Submit copies the packet into the in-memory queue and returns. It never
// touches the disk or waits for the archive writer, because a stalled callback
// makes the broker drop QoS 0 messages for every station at once. Packets that
// do not fit the queue are dropped without acknowledging, so a QoS 1 broker
// redelivers them later.
func (c *Collector) Submit(ctx context.Context, topic string, payload []byte, ack func()) {
	c.submitMu.Lock()
	if c.closed {
		c.submitMu.Unlock()
		c.dropped.Add(1)
		return
	}
	c.submitters++
	c.submitMu.Unlock()
	defer c.finishSubmit()

	if len(payload) > MaxPacket || len(topic) > protocol.MaxMQTTTopicBytes {
		c.invalid.Add(1)
		if ack != nil {
			ack()
		}
		return
	}
	if ctx.Err() != nil {
		c.dropped.Add(1)
		return
	}
	// A zero-byte publish contains no waveform to archive. Account for it
	// before Push so it cannot be mistaken for queue overflow.
	if len(payload) == 0 {
		station, ok := Address(topic)
		if !ok {
			station = Station{"?", "?", topic}
		}
		c.noteDrop(station, "empty")
		if ack != nil {
			ack()
		}
		return
	}
	received := time.Now()
	c.lastReceived.Store(received.UnixNano())
	c.noteArrival(topic, received)
	ok := c.queue.Push(message{policy: c.policy.Load(), topic: topic, payload: payload, received: received, ack: ack})
	if c.diagnostics != nil {
		c.diagnostics.notePacket(topic, payload, ok)
	}
	if !ok {
		c.dropped.Add(1)
		if ack != nil {
			c.acksDropped.Add(1)
		}
		return
	}
	if ack == nil {
		c.qos0.Add(1)
	}
	c.submitted.Add(1)
	select {
	case c.notify <- struct{}{}:
	default:
	}
}

func (c *Collector) finishSubmit() {
	c.submitMu.Lock()
	c.submitters--
	if c.submitCond != nil {
		c.submitCond.Broadcast()
	}
	c.submitMu.Unlock()
}

func (c *Collector) submitConditionLocked() *sync.Cond {
	if c.submitCond == nil {
		c.submitCond = sync.NewCond(&c.submitMu)
	}
	return c.submitCond
}

func (c *Collector) Run(ctx context.Context) error { return c.RunReady(ctx, nil) }

func (c *Collector) RunReady(ctx context.Context, ready chan<- struct{}) error {
	root, err := os.OpenRoot(c.archive.storage)
	if err != nil {
		return err
	}
	defer root.Close()
	log.Printf("SAC recent frame cache enabled: capacity_bytes=%d, periodic_audit=%s", c.recentFrames.cap, max(recentAuditPeriod, c.IOPolicy().Delay+liveFlushInterval))
	c.archive.ingestBusy = func() bool {
		return c.liveWriting.Load() || c.BacklogBytes() >= backlogBusyBytes
	}
	finalizeCtx, stopFinalizer := context.WithCancel(ctx)
	var workers sync.WaitGroup
	workers.Go(func() { c.runReports(finalizeCtx, c.persistReport) })
	workers.Go(func() { c.runFinalization(finalizeCtx, root) })
	workers.Go(func() { c.runRecentAudit(finalizeCtx, root) })
	if c.diagnostics != nil {
		workers.Go(func() { c.diagnostics.run(finalizeCtx, c) })
	}
	if ready != nil {
		close(ready)
	}
	err = c.runLive(ctx, root)
	stopFinalizer()
	workers.Wait()
	return err
}

func (c *Collector) runFinalization(ctx context.Context, root *os.Root) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	var nextReconcile time.Time
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			if c.archive.ingestBusy() {
				continue
			}
			if err := c.archive.finalizeClosed(ctx, now); err != nil && ctx.Err() == nil {
				log.Printf("closed SAC hour finalization failed: %v", err)
			}
			if !now.Before(nextReconcile) && !c.archive.ingestBusy() {
				nextReconcile = now.Add(2 * time.Second)
				if c.CheckBuffer != nil && c.CheckBuffer() != nil {
					continue
				}
				complete, err := c.archive.reconcileDirectFiles(ctx, root, now)
				if complete {
					nextReconcile = now.Add(10 * time.Minute)
				}
				if err != nil && ctx.Err() == nil {
					log.Printf("SAC archive index reconciliation: %v", err)
				}
			}
		}
	}
}

func (c *Collector) decodeMessage(item message, count bool) (Station, []Frame, error) {
	return c.decodeWithLink(item, count, nil)
}
func (c *Collector) decodeWithLink(item message, count bool, link *int32) (Station, []Frame, error) {
	if count {
		c.decoded.Add(1)
	}
	station, ok := Address(item.topic)
	if !ok {
		if count {
			c.invalid.Add(1)
			c.noteDrop(Station{"?", "?", item.topic}, "invalid", "主题地址无效")
		}
		return station, nil, nil
	}
	p := c.packetPolicy(item)
	frames, err := decodeLinked(station, item.payload, p.layout(station), link)
	if err != nil && !errors.Is(err, errRawLayout) {
		if count {
			c.invalid.Add(1)
			c.noteDrop(station, "invalid", "解码失败："+err.Error())
		}
		return station, nil, nil
	}
	accepted := frames[:0]
	for _, frame := range frames {
		if frame.Start.Before(item.received.Add(-p.maxPast)) || frame.Start.After(item.received.Add(p.maxFuture)) {
			if count {
				c.stale.Add(1)
				c.noteDrop(station, "stale", staleDetail(frame, item.received))
			}
			continue
		}
		frame.Start = frame.Start.Add(item.shift)
		accepted = append(accepted, frame)
	}
	if len(accepted) == 0 {
		return station, nil, nil
	}
	return station, accepted, err
}

func (c *Collector) noteDrop(station Station, reason string, details ...string) {
	c.dropMu.Lock()
	defer c.dropMu.Unlock()
	if c.dropStats == nil {
		c.dropStats = make(map[string]*stationDrops)
	}
	key := station.Network + "/" + station.Group + "/" + station.Node
	entry := c.dropStats[key]
	if entry == nil {
		entry = &stationDrops{}
		c.dropStats[key] = entry
	}
	detail := ""
	if len(details) > 0 {
		detail = clipDetail(details[0])
	}
	if reason == "empty" {
		entry.empty++
	} else if reason == "stale" {
		entry.stale++
		if detail != "" {
			entry.staleDetail = detail
		}
	} else {
		entry.invalid++
		if detail != "" {
			entry.invalidDetail = detail
		}
	}
}

// staleDetail explains which side of the accepted time window a frame fell on.
func staleDetail(frame Frame, received time.Time) string {
	delta := frame.Start.Sub(received)
	label, span := "超前", delta
	if delta < 0 {
		label, span = "落后", -delta
	}
	return fmt.Sprintf("时间越界：时间%s %s（%s）", label, formatSpan(span),
		frame.Start.UTC().Format("2006-01-02 15:04:05.000"))
}

func formatSpan(span time.Duration) string {
	if span < 0 {
		span = -span
	}
	switch {
	case span < time.Minute:
		return fmt.Sprintf("%.1f秒", span.Seconds())
	case span < time.Hour:
		return fmt.Sprintf("%.1f分钟", span.Minutes())
	case span < 48*time.Hour:
		return fmt.Sprintf("%.1f小时", span.Hours())
	default:
		return fmt.Sprintf("%.1f天", span.Hours()/24)
	}
}

func clipDetail(detail string) string {
	const limit = 300
	runes := []rune(detail)
	if len(runes) <= limit {
		return detail
	}
	return string(runes[:limit]) + "…"
}

type stationDrop struct {
	Station string `json:"station"`
	Empty   int64  `json:"empty_payload"`
	Stale   int64  `json:"stale"`
	Invalid int64  `json:"invalid"`
	Detail  string `json:"detail"`
}

// takeDrops clears and returns the per-station discard counters.
func (c *Collector) takeDrops() []stationDrop {
	c.dropMu.Lock()
	stats := c.dropStats
	c.dropStats = nil
	c.dropMu.Unlock()
	if len(stats) == 0 {
		return nil
	}
	rows := make([]stationDrop, 0, len(stats))
	for key, entry := range stats {
		detail := entry.staleDetail
		if entry.invalidDetail != "" {
			if detail != "" {
				detail += "；"
			}
			detail += entry.invalidDetail
		}
		if entry.empty > 0 {
			if detail != "" {
				detail += "；"
			}
			detail += "空报文：MQTT 消息体为 0 字节，未收到波形数据"
		}
		rows = append(rows, stationDrop{Station: key, Empty: int64(entry.empty), Stale: int64(entry.stale), Invalid: int64(entry.invalid), Detail: detail})
	}
	sort.Slice(rows, func(i, j int) bool {
		return rows[i].Stale+rows[i].Invalid+rows[i].Empty > rows[j].Stale+rows[j].Invalid+rows[j].Empty
	})
	if len(rows) > 20 {
		// Keep every empty-payload count for the minute total.
		keep := rows[:20]
		for _, row := range rows[20:] {
			if row.Empty > 0 {
				keep = append(keep, row)
			}
		}
		rows = keep
	}
	return rows
}

func (c *Collector) logStationDrops(now time.Time, rows []stationDrop, verbose bool) {
	for station, next := range c.stationLogNext {
		if !now.Before(next) {
			delete(c.stationLogNext, station)
		}
	}
	var parts []string
	for _, entry := range rows {
		if !verbose {
			if _, muted := c.stationLogNext[entry.Station]; muted {
				continue
			}
			if c.stationLogNext == nil {
				c.stationLogNext = make(map[string]time.Time)
			}
			c.stationLogNext[entry.Station] = now.Add(10 * time.Minute)
		}
		var counts []string
		if entry.Stale > 0 {
			counts = append(counts, fmt.Sprintf("stale=%d", entry.Stale))
		}
		if entry.Invalid > 0 {
			counts = append(counts, fmt.Sprintf("invalid=%d", entry.Invalid))
		}
		if entry.Empty > 0 {
			counts = append(counts, fmt.Sprintf("empty_payload=%d", entry.Empty))
		}
		parts = append(parts, entry.Station+"("+strings.Join(counts, ",")+")")
		if len(parts) == 5 {
			break
		}
	}
	if len(parts) > 0 {
		log.Printf("dropped_by_station=%s", strings.Join(parts, " "))
	}
}

// BacklogBytes is the not-yet-archived size of the in-memory ingest queue.
func (c *Collector) BacklogBytes() int64 {
	return c.queue.Bytes()
}

// IngestStats is one minute of collector counters, stored for the health panel.
type IngestStats struct {
	Minute         int64 `json:"minute"`
	Submitted      int64 `json:"submitted"`
	Decoded        int64 `json:"decoded"`
	Written        int64 `json:"written"`
	Invalid        int64 `json:"invalid"`
	Stale          int64 `json:"stale"`
	Dropped        int64 `json:"dropped"`
	AcksDropped    int64 `json:"acks_dropped"`
	LayoutDeferred int64 `json:"layout_deferred"`
	LayoutOverflow int64 `json:"layout_overflow"`
	EmptyPayload   int64 `json:"empty_payload"`
	QueueBytes     int64 `json:"queue_bytes"`
	PushMaxMS      int64 `json:"push_max_ms"`
	PushWaitMS     int64 `json:"push_wait_ms"`
}

// Keep counter rotation independent of both the SAC writer and SQLite.
// The live worker exclusively owns the cache lists and publishes immutable
// snapshots. The reporter only accesses the snapshot and atomic counters.
type minuteReport struct {
	stats                            IngestStats
	drops                            []stationDrop
	snapshot                         *FrameCacheSnapshot
	evicted, replayed, checked, gaps uint64
}

// CurrentIngestStats reads the open minute without rotating any counters.
func (c *Collector) CurrentIngestStats() IngestStats {
	latency := c.queue.Latency()
	stats := IngestStats{
		Minute:         time.Now().Truncate(time.Minute).Unix(),
		Submitted:      int64(c.submitted.Load()),
		Decoded:        int64(c.decoded.Load()),
		Written:        int64(c.written.Load()),
		Invalid:        int64(c.invalid.Load()),
		Stale:          int64(c.stale.Load()),
		Dropped:        int64(c.dropped.Load()),
		AcksDropped:    int64(c.acksDropped.Load()),
		LayoutDeferred: int64(c.layoutDeferred.Load()),
		LayoutOverflow: int64(c.layoutOverflow.Load()),
		QueueBytes:     c.BacklogBytes(),
		PushMaxMS:      latency.PushMS,
		PushWaitMS:     latency.WaitMS,
	}
	c.dropMu.Lock()
	for _, entry := range c.dropStats {
		stats.EmptyPayload += int64(entry.empty)
	}
	c.dropMu.Unlock()
	return stats
}

func (c *Collector) runReports(ctx context.Context, persist func(minuteReport)) {
	pending := make(chan minuteReport, 60)
	done := make(chan struct{})
	go func() {
		defer close(done)
		for report := range pending {
			persist(report)
		}
	}()
	defer func() { close(pending); <-done }()

	// Timestamp each row by the start of the completed wall-clock minute.
	// A restart within a minute contributes a partial first interval.
	next := time.Now().Truncate(time.Minute).Add(time.Minute)
	timer := time.NewTimer(time.Until(next))
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
			now := time.Now()
			if delay := now.Sub(next); delay > time.Second {
				log.Printf("MQTT minute report delayed by %s, pending=%d", delay, len(pending))
			}
			deliverReport(pending, c.takeReport(next.Add(-time.Minute)))
			next = time.Now().Truncate(time.Minute).Add(time.Minute)
			timer.Reset(time.Until(next))
		}
	}
}

func deliverReport(pending chan<- minuteReport, report minuteReport) {
	select {
	case pending <- report:
	default:
		// Never stall SAC ingestion when SQLite is unavailable for a long
		// time; missing minutes are treated as missing stats.
		log.Printf("ingest stats queue full (capacity=%d), discarding minute %d", cap(pending), report.stats.Minute)
	}
}

func (c *Collector) takeReport(scheduledAt time.Time) minuteReport {
	queueDepth := c.queue.pendingAcks()
	latency := c.queue.TakeLatency()
	stats := IngestStats{
		// A write can delay handling the tick past a minute boundary.
		Minute:         scheduledAt.Truncate(time.Minute).Unix(),
		Submitted:      int64(c.submitted.Swap(0)),
		Decoded:        int64(c.decoded.Swap(0)),
		Written:        int64(c.written.Swap(0)),
		Invalid:        int64(c.invalid.Swap(0)),
		Stale:          int64(c.stale.Swap(0)),
		Dropped:        int64(c.dropped.Swap(0)),
		QueueBytes:     c.BacklogBytes(),
		AcksDropped:    int64(c.acksDropped.Swap(0)),
		LayoutDeferred: int64(c.layoutDeferred.Swap(0)),
		LayoutOverflow: int64(c.layoutOverflow.Swap(0)),
		PushMaxMS:      latency.PushMS,
		PushWaitMS:     latency.WaitMS,
	}
	qos0 := c.qos0.Swap(0)
	snapshot := c.FrameCacheStatus()
	evicted := c.recentFrames.evicted.Swap(0)
	replayed := c.cacheReplayed.Swap(0)
	checked, gaps := c.recentAudit.checked.Swap(0), c.recentAudit.gaps.Swap(0)
	// Rotate all counters even when the detailed minute log is disabled.
	verbose := os.Getenv("SAC_INGEST_DEBUG") == "1"
	writeFailures, retryLost := c.archive.writeFailures.Swap(0), c.recoveryLost.Swap(0)
	cacheDrops, recovered := c.cacheGapDrops.Swap(0), c.writeRecovered.Swap(0)
	readMax, arrivalGaps, arrivalMax := c.readerMax.Swap(0), c.arrivalGaps.Swap(0), c.arrivalMax.Swap(0)
	auditDrops, readFailures := c.recentAudit.dropped.Swap(0), c.recentAudit.failures.Swap(0)
	if verbose {
		log.Printf("direct MQTT submitted=%d qos0=%d decoded=%d written=%d invalid=%d stale=%d dropped=%d acks_pending=%d acks_dropped=%d push_max_ms=%d push_wait_ms=%d queue_len=%d queue_bytes=%d queue_capacity=%d sac_write_failures=%d read_gap_max_ms=%d arrival_gaps=%d arrival_max_ms=%d raw_layout_deferred=%d raw_layout_overflow=%d sac_retry_pending=%d sac_retry_bytes=%d sac_retry_recovered=%d sac_retry_dropped=%d frame_cache_bytes=%d frame_cache_packets=%d frame_cache_replayed_windows=%d frame_cache_gap_dropped=%d",
			stats.Submitted, qos0, stats.Decoded, stats.Written, stats.Invalid, stats.Stale, stats.Dropped, queueDepth,
			stats.AcksDropped, stats.PushMaxMS, stats.PushWaitMS, c.queue.Len(), stats.QueueBytes,
			c.queue.Capacity(), writeFailures, readMax/int64(time.Millisecond),
			arrivalGaps, arrivalMax/int64(time.Millisecond),
			stats.LayoutDeferred, stats.LayoutOverflow, c.writeRecovery.Len(), c.writeRecovery.Bytes(),
			recovered, retryLost,
			snapshot.Bytes, snapshot.Packets, replayed, cacheDrops)
	} else if stats.Dropped != 0 || stats.AcksDropped != 0 || stats.LayoutOverflow != 0 || writeFailures != 0 || retryLost != 0 || cacheDrops != 0 {
		log.Printf("MQTT ingest warning dropped=%d acks_dropped=%d raw_layout_overflow=%d sac_write_failures=%d sac_retry_dropped=%d frame_cache_gap_dropped=%d",
			stats.Dropped, stats.AcksDropped, stats.LayoutOverflow, writeFailures, retryLost, cacheDrops)
	}
	if verbose || gaps != 0 || auditDrops != 0 || readFailures != 0 {
		log.Printf("SAC periodic cache audit frame_cache_span_seconds=%d checked_windows=%d gaps=%d dropped_windows=%d read_failures=%d",
			snapshot.SpanSeconds, checked, gaps, auditDrops, readFailures)
	}
	drops := c.takeDrops()
	for _, drop := range drops {
		stats.EmptyPayload += drop.Empty
	}
	c.logStationDrops(scheduledAt, drops, verbose)
	return minuteReport{stats, drops, snapshot, evicted, replayed, checked, gaps}
}

func (c *Collector) persistReport(r minuteReport) {
	c.persistStats(r.stats, r.drops)
	c.persistFrameCacheStats(r.stats.Minute, r.snapshot, r.evicted, r.replayed, r.checked, r.gaps)
}

// persistStats writes the minute counters for the web health panel. Storage
// failures are logged and retried on the next minute; ingest never blocks here.
func (c *Collector) persistStats(stats IngestStats, drops []stationDrop) {
	db := c.archive.db
	if db == nil {
		return
	}
	if _, err := db.Exec(`INSERT INTO wave_ingest_stats(minute,submitted,decoded,written,invalid,stale,dropped,
		acks_dropped,layout_deferred,layout_overflow,queue_bytes,push_max_ms,push_wait_ms)
		VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(minute) DO UPDATE SET
		submitted=submitted+excluded.submitted,decoded=decoded+excluded.decoded,written=written+excluded.written,
		invalid=invalid+excluded.invalid,stale=stale+excluded.stale,dropped=dropped+excluded.dropped,
		acks_dropped=acks_dropped+excluded.acks_dropped,
		layout_deferred=layout_deferred+excluded.layout_deferred,layout_overflow=layout_overflow+excluded.layout_overflow,
		queue_bytes=excluded.queue_bytes,
		push_max_ms=MAX(push_max_ms,excluded.push_max_ms),push_wait_ms=MAX(push_wait_ms,excluded.push_wait_ms)`,
		stats.Minute, stats.Submitted, stats.Decoded, stats.Written, stats.Invalid, stats.Stale, stats.Dropped,
		stats.AcksDropped, stats.LayoutDeferred, stats.LayoutOverflow, stats.QueueBytes,
		stats.PushMaxMS, stats.PushWaitMS); err != nil {
		log.Printf("ingest stats write failed: %v", err)
		return
	}
	for _, drop := range drops {
		if _, err := db.Exec(`INSERT INTO wave_ingest_station_stats(minute,station,stale,invalid,detail,empty_payload) VALUES(?,?,?,?,?,?)
			ON CONFLICT(minute,station) DO UPDATE SET stale=stale+excluded.stale,invalid=invalid+excluded.invalid,
			empty_payload=empty_payload+excluded.empty_payload,
			detail=CASE WHEN excluded.detail<>'' THEN excluded.detail ELSE detail END`,
			stats.Minute, drop.Station, drop.Stale, drop.Invalid, drop.Detail, drop.Empty); err != nil {
			log.Printf("ingest station stats write failed: %v", err)
			break
		}
	}
	if stats.Minute%(60*60) == 0 {
		if _, err := db.Exec(`DELETE FROM wave_ingest_stats WHERE minute<?`, stats.Minute-24*60*60); err != nil {
			log.Printf("ingest stats prune failed: %v", err)
		}
		if _, err := db.Exec(`DELETE FROM wave_ingest_station_stats WHERE minute<?`, stats.Minute-24*60*60); err != nil {
			log.Printf("ingest station stats prune failed: %v", err)
		}
	}
}
