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

type message struct {
	topic    string
	payload  []byte
	ack      func()
	received time.Time
}

const finalizeQueueLimit = 512
const backfillQueueLimit = 1024

// backlogBusyBytes is the ingest backlog at which hour finalization and archive
// copying yield to the live writer, mirroring the old queue-length gate.
const backlogBusyBytes = 32 * 1024 * 1024

type Collector struct {
	archive          *Archive
	channelMapping   string
	rawLayout        string
	rawLayouts       map[string]string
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
	stale, invalid             uint64
	staleDetail, invalidDetail string
}

func NewCollector(db *sql.DB, project, storage, channelMapping, rawLayout string, rawLayouts map[string]string, maxPast, maxFuture time.Duration, frameCacheBytes int64) (*Collector, error) {
	if frameCacheBytes <= 0 {
		return nil, errors.New("frame cache capacity must be positive")
	}
	archive, err := NewArchive(db, project, storage)
	if err != nil {
		return nil, err
	}
	collector := &Collector{
		archive:        archive,
		channelMapping: channelMapping,
		rawLayout:      rawLayout,
		rawLayouts:     rawLayouts,
		maxPast:        maxPast,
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
	archive.noteCacheGap = collector.requestCachedGap
	return collector, nil
}

func (c *Collector) layout(station Station) string {
	if layout := c.rawLayouts[station.Network+"/"+station.Group+"/"+station.Node]; layout != "" {
		return layout
	}
	return c.rawLayout
}

func (c *Collector) SetArchiveReader(reader *sql.DB) { c.archive.reader = reader }

// Close releases the collector when Run was never started.
func (c *Collector) Close() error { return nil }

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
	received := time.Now()
	c.noteArrival(topic, received)
	ok := c.queue.Push(message{topic: topic, payload: payload, received: received, ack: ack})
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

func (c *Collector) Run(ctx context.Context) error {
	root, err := os.OpenRoot(c.archive.storage)
	if err != nil {
		return err
	}
	defer root.Close()
	log.Printf("SAC recent frame cache enabled: capacity_bytes=%d, periodic_audit=%s", c.recentFrames.cap, recentAuditPeriod)
	c.archive.ingestBusy = func() bool {
		return c.liveWriting.Load() || c.BacklogBytes() >= backlogBusyBytes
	}
	finalizeCtx, stopFinalizer := context.WithCancel(ctx)
	var workers sync.WaitGroup
	workers.Go(func() { c.runFinalization(finalizeCtx, root) })
	workers.Go(func() { c.runRecentAudit(finalizeCtx, root) })
	if c.diagnostics != nil {
		workers.Go(func() { c.diagnostics.run(finalizeCtx, c) })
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
				complete, err := c.archive.reconcileDirectFiles(ctx, root, now)
				if complete {
					nextReconcile = now.Add(time.Minute)
				}
				if err != nil && ctx.Err() == nil {
					log.Printf("SAC archive index reconciliation: %v", err)
				}
			}
		}
	}
}

func (c *Collector) decodeMessage(item message, count bool) (Station, []Frame, error) {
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
	frames, err := Decode(station, item.payload, c.channelMapping, c.layout(station))
	if err != nil && !errors.Is(err, errRawLayout) {
		if count {
			c.invalid.Add(1)
			c.noteDrop(station, "invalid", "解码失败："+err.Error())
		}
		return station, nil, nil
	}
	accepted := frames[:0]
	for _, frame := range frames {
		if frame.Start.Before(item.received.Add(-c.maxPast)) || frame.Start.After(item.received.Add(c.maxFuture)) {
			if count {
				c.stale.Add(1)
				c.noteDrop(station, "stale", staleDetail(frame, item.received))
			}
			continue
		}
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
	if reason == "stale" {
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
		rows = append(rows, stationDrop{Station: key, Stale: int64(entry.stale), Invalid: int64(entry.invalid), Detail: detail})
	}
	sort.Slice(rows, func(i, j int) bool {
		return rows[i].Stale+rows[i].Invalid > rows[j].Stale+rows[j].Invalid
	})
	if len(rows) > 20 {
		rows = rows[:20]
	}
	return rows
}

func formatDrops(rows []stationDrop) string {
	if len(rows) == 0 {
		return ""
	}
	shown := rows
	if len(shown) > 5 {
		shown = shown[:5]
	}
	parts := make([]string, 0, len(shown))
	for _, entry := range shown {
		parts = append(parts, fmt.Sprintf("%s(stale=%d,invalid=%d)", entry.Station, entry.Stale, entry.Invalid))
	}
	return "dropped_by_station=" + strings.Join(parts, " ")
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
	QueueBytes     int64 `json:"queue_bytes"`
	PushMaxMS      int64 `json:"push_max_ms"`
	PushWaitMS     int64 `json:"push_wait_ms"`
}

func (c *Collector) report(scheduledAt time.Time, queueDepth int) {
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
	snapshot := c.publishFrameCache(time.Now())
	evicted := c.recentFrames.evicted
	c.recentFrames.evicted = 0
	replayed := c.cacheReplayed.Swap(0)
	checked, gaps := c.recentAudit.checked.Swap(0), c.recentAudit.gaps.Swap(0)
	log.Printf("direct MQTT submitted=%d qos0=%d decoded=%d written=%d invalid=%d stale=%d dropped=%d acks_pending=%d acks_dropped=%d push_max_ms=%d push_wait_ms=%d queue_len=%d queue_bytes=%d queue_capacity=%d sac_write_failures=%d read_gap_max_ms=%d arrival_gaps=%d arrival_max_ms=%d raw_layout_deferred=%d raw_layout_overflow=%d sac_retry_pending=%d sac_retry_bytes=%d sac_retry_recovered=%d sac_retry_dropped=%d frame_cache_bytes=%d frame_cache_packets=%d frame_cache_replayed_windows=%d frame_cache_gap_dropped=%d",
		stats.Submitted, qos0, stats.Decoded, stats.Written, stats.Invalid, stats.Stale, stats.Dropped, queueDepth,
		stats.AcksDropped, stats.PushMaxMS, stats.PushWaitMS, c.queue.Len(), stats.QueueBytes,
		c.queue.Capacity(), c.archive.writeFailures.Swap(0), c.readerMax.Swap(0)/int64(time.Millisecond),
		c.arrivalGaps.Swap(0), c.arrivalMax.Swap(0)/int64(time.Millisecond),
		stats.LayoutDeferred, stats.LayoutOverflow, c.writeRecovery.Len(), c.writeRecovery.Bytes(),
		c.writeRecovered.Swap(0), c.recoveryLost.Swap(0),
		snapshot.Bytes, snapshot.Packets, replayed, c.cacheGapDrops.Swap(0))
	log.Printf("SAC periodic cache audit frame_cache_span_seconds=%d checked_windows=%d gaps=%d dropped_windows=%d read_failures=%d",
		snapshot.SpanSeconds, checked, gaps,
		c.recentAudit.dropped.Swap(0), c.recentAudit.failures.Swap(0))
	drops := c.takeDrops()
	if summary := formatDrops(drops); summary != "" {
		log.Print(summary)
	}
	c.persistStats(stats, drops)
	c.persistFrameCacheStats(stats.Minute, snapshot, evicted, replayed, checked, gaps)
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
		if _, err := db.Exec(`INSERT INTO wave_ingest_station_stats(minute,station,stale,invalid,detail) VALUES(?,?,?,?,?)
			ON CONFLICT(minute,station) DO UPDATE SET stale=stale+excluded.stale,invalid=invalid+excluded.invalid,
			detail=CASE WHEN excluded.detail<>'' THEN excluded.detail ELSE detail END`,
			stats.Minute, drop.Station, drop.Stale, drop.Invalid, drop.Detail); err != nil {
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
