package wave

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"log"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
)

const archiveTestSchema = `CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,project TEXT,source TEXT,name TEXT,relative TEXT,station TEXT,channel TEXT,start TEXT,delta REAL,points INTEGER,size INTEGER,sha TEXT,received INTEGER);
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,name TEXT NOT NULL);`

func TestCollectorAcknowledgesDurablePacketAndWritesDirectSAC(t *testing.T) {
	dir := t.TempDir()
	storage := filepath.Join(dir, "storage")
	if err := os.Mkdir(storage, 0o750); err != nil {
		t.Fatal(err)
	}
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", storage, nil, 24*time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- collector.Run(ctx) }()

	start := time.Now().UTC().Truncate(time.Hour)
	acknowledged := make(chan struct{}, 1)
	collector.Submit(ctx, "AA/F00A/180101AB/U", raw24Packet(start), func() { acknowledged <- struct{}{} })
	select {
	case <-acknowledged:
	case <-time.After(5 * time.Second):
		cancel()
		t.Fatal("QoS 1 message was not acknowledged after SAC sync")
	}
	var journalExists bool
	if err := db.QueryRow(`SELECT EXISTS (SELECT 1 FROM sqlite_schema WHERE name='wave_mqtt_pending')`).Scan(&journalExists); err != nil || journalExists {
		cancel()
		t.Fatalf("fresh collector has a waveform journal: exists=%t, error=%v", journalExists, err)
	}
	var relative string
	if err := db.QueryRow(`SELECT relative FROM wave_direct_hours`).Scan(&relative); err != nil {
		cancel()
		t.Fatalf("packet was not archived at ACK: %v", err)
	}
	cancel()
	if err := <-done; err != nil {
		t.Fatal(err)
	}

	var sampleNS, seenNS int64
	if err := db.QueryRow("SELECT sample_ns,seen_ns FROM wave_stations").Scan(&sampleNS, &seenNS); err != nil ||
		sampleNS != start.Add(383*4*time.Millisecond).UnixNano() || seenNS < start.UnixNano() {
		t.Fatal("station timestamps", sampleNS, seenNS, err)
	}
	file, err := os.Open(filepath.Join(storage, filepath.FromSlash(relative)))
	if err != nil {
		t.Fatal(err)
	}
	info, err := file.Stat()
	if err != nil {
		file.Close()
		t.Fatal(err)
	}
	header, err := sac.ReadPrefix(file, info.Size())
	file.Close()
	if err != nil {
		t.Fatal(err)
	}
	if header.Points != 384 {
		t.Fatalf("direct SAC points=%d, error=%v", header.Points, err)
	}
	if _, err := os.Stat(filepath.Join(storage, ".wave-stage", ".incoming")); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("MQTT journal path exists; stat error=%v", err)
	}
	if err := filepath.WalkDir(storage, func(path string, entry os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if !entry.IsDir() && strings.HasSuffix(entry.Name(), ".mqttlog") {
			t.Errorf("unexpected MQTT log created: %s", path)
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
}

func TestUnknownRawLayoutContinuesLiveWritesAndReplaysAfterConfiguration(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", dir, nil, 24*time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
	done := make(chan struct{})
	var runErr error
	go func() {
		defer close(done)
		runErr = collector.Run(ctx)
	}()
	defer func() { cancel(); <-done }()
	start := time.Now().UTC().Truncate(time.Second)
	packet := raw24Packet(start)
	packet[16] = 3 // Add the north component to the original vertical sample mask.
	packet[3] -= 2
	const unknownTopic = "AA/F00A/180101AB/U"
	acks := make(chan struct{}, 2)
	collector.Submit(ctx, unknownTopic, packet, func() { acks <- struct{}{} })
	collector.Submit(ctx, "AA/F00A/180101AC/U", raw24Packet(start), func() { acks <- struct{}{} })
	for range 2 {
		select {
		case <-acks:
		case <-done:
			t.Fatalf("collector exited while receiving RAW: %v", runErr)
		case <-ctx.Done():
			t.Fatal("collector did not commit both packets")
		}
	}
	cancel()
	<-done
	if runErr != nil {
		t.Fatal(runErr)
	}
	var pending, traces int
	check := func(wantPending, wantTraces int) {
		t.Helper()
		if err := db.QueryRow(`SELECT (SELECT COUNT(*) FROM wave_raw_pending), (SELECT COUNT(*) FROM wave_direct_hours)`).Scan(&pending, &traces); err != nil || pending != wantPending || traces != wantTraces {
			t.Fatalf("deferred=%d traces=%d want %d/%d error=%v", pending, traces, wantPending, wantTraces, err)
		}
	}
	check(1, 1)
	configured, err := NewCollector(db, "field", dir, map[string]string{"AA/F00A/180101AB": "blocked"}, 24*time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	replayCtx, stopReplay := context.WithTimeout(context.Background(), 6*time.Second)
	replayDone := make(chan struct{})
	var replayErr error
	go func() {
		defer close(replayDone)
		replayErr = configured.Run(replayCtx)
	}()
	defer func() { stopReplay(); <-replayDone }()
	wait := time.NewTicker(20 * time.Millisecond)
	defer wait.Stop()
	for pending != 0 {
		select {
		case <-replayDone:
			t.Fatalf("collector stopped before automatic RAW replay: %v", replayErr)
		case <-replayCtx.Done():
			t.Fatal("configured collector did not automatically replay RAW")
		case <-wait.C:
			if err := db.QueryRow(`SELECT COUNT(*) FROM wave_raw_pending`).Scan(&pending); err != nil {
				t.Fatal(err)
			}
		}
	}
	check(0, 3)
}

func TestDeferredRawStopsGrowingAtCapacity(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	archive, err := NewArchive(db, "field", dir)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<?)
		INSERT INTO wave_raw_pending(project,digest,topic,payload,received) SELECT 'field',i,'',X'',0 FROM n`, maxDeferredRawRows-1); err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	data := newSegment()
	payload := raw24Packet(time.Now().UTC())
	data.Deferred = []deferredRaw{{digest: "accepted", payload: payload, receipts: 1}, {digest: "overflow", payload: payload, receipts: 2}}
	for range 2 {
		if err := archive.applyDirect(context.Background(), root, data); err != nil {
			t.Fatal(err)
		}
		var rows int
		if err := db.QueryRow(`SELECT COUNT(*) FROM wave_raw_pending`).Scan(&rows); err != nil || rows != maxDeferredRawRows || data.deferredOverflow != 2 {
			t.Fatalf("pending rows=%d overflow=%d error=%v", rows, data.deferredOverflow, err)
		}
	}
}

func TestCollectorAcknowledgesOnlySavedDeferredRawPackets(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", dir, nil, 24*time.Hour, time.Minute, 1<<20)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<?)
		INSERT INTO wave_raw_pending(project,digest,topic,payload,received) SELECT 'field',i,'',X'',0 FROM n`, maxDeferredRawRows-1); err != nil {
		t.Fatal(err)
	}
	packet := raw24Packet(time.Now().UTC().Truncate(time.Second))
	packet[16] = 3 // The two-component packet requires configured layout metadata.
	packet[3] -= 2
	ctx, cancel := context.WithCancel(context.Background())
	var saved, overflow int
	for range 2 {
		collector.Submit(ctx, "AA/F00A/180101AB/U", packet, func() { saved++ })
		collector.Submit(ctx, "AA/F00A/180101AC/U", packet, func() { overflow++ })
	}
	cancel()
	if err := collector.Run(ctx); err != nil {
		t.Fatal(err)
	}
	if saved != 2 || overflow != 0 {
		t.Fatalf("saved ACKs=%d overflow ACKs=%d, want 2/0", saved, overflow)
	}
	if got := collector.layoutOverflow.Load(); got != 2 {
		t.Fatalf("layout overflow=%d, want 2", got)
	}
	var topic string
	if err := db.QueryRow(`SELECT topic FROM wave_raw_pending WHERE length(payload)>0`).Scan(&topic); err != nil || topic != "AA/F00A/180101AB/U" {
		t.Fatalf("stored RAW topic=%q error=%v", topic, err)
	}
}

func TestFailedSACWriteKeepsTheCollectorRunningAndUnacknowledged(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", dir, nil, 24*time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	start := time.Now().UTC().Truncate(time.Hour)
	name := filepath.Join(dir, filepath.FromSlash(archiveName(Key{start.Unix(), "180101AB", "EHZ", 250})))
	if err := os.MkdirAll(filepath.Dir(name), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(name, []byte("occupied"), 0o600); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- collector.Run(ctx) }()
	acked := false
	collector.Submit(ctx, "AA/F00A/180101AB/U", raw24Packet(start), func() { acked = true })
	deadline := time.Now().Add(10 * time.Second)
	for collector.dropped.Load() == 0 && time.Now().Before(deadline) {
		time.Sleep(20 * time.Millisecond)
	}
	cancel()
	if err := <-done; err != nil {
		t.Fatalf("collector stopped on a single bad file: %v", err)
	}
	if acked {
		t.Fatal("packet whose SAC write was skipped must stay unacknowledged")
	}
	if collector.dropped.Load() == 0 {
		t.Fatal("skipped write was not reported as lost")
	}
}

func TestCollectorWritesRealtimeBeforeQueuedBackfill(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", dir, nil, 24*time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	now := time.Now().UTC().Truncate(time.Second)
	old := now.Add(-time.Hour)
	occupied := filepath.Join(dir, filepath.FromSlash(archiveName(Key{old.Truncate(time.Hour).Unix(), "180101AB", "EHZ", 250})))
	if err := os.MkdirAll(filepath.Dir(occupied), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(occupied, []byte("occupied"), 0o600); err != nil {
		t.Fatal(err)
	}
	var realAck, oldAck bool
	collector.Submit(ctx, "AA/F00A/180101AB/U", raw24Packet(old), func() { oldAck = true })
	collector.Submit(ctx, "AA/F00A/180101AC/U", raw24Packet(now), func() { realAck = true })
	if err := collector.Run(ctx); err != nil {
		t.Fatalf("backfill conflict stopped the collector: %v", err)
	}
	if !realAck || oldAck {
		t.Fatalf("realtime ACK=%t, backfill ACK=%t", realAck, oldAck)
	}
}

func TestArchiveNameIsStableAsMissingCountChanges(t *testing.T) {
	key := Key{
		Hour:    time.Date(2026, 12, 7, 6, 0, 0, 0, time.UTC).Unix(),
		Node:    "1A1800A0",
		Channel: "EHZ",
		Rate:    1000,
	}
	if got, want := archiveName(key), "2026-12-07/14/20261207.140000_1A1800A0_EHZ_1000Hz_3600000.sac"; got != want {
		t.Fatalf("archive filename %q, want %q", got, want)
	}
}

func raw24Packet(start time.Time) []byte {
	const bodySize = 1164
	packet := make([]byte, 8+bodySize)
	body := packet[8:]
	packet[0], packet[1] = 0x55, 0x80
	binary.LittleEndian.PutUint16(packet[4:6], bodySize)

	year, month, day := start.Date()
	body[0] = byte(year)
	body[1] = byte(year>>8)&0x0f | byte(month&0x0f)<<4
	body[2] = byte(day<<2) | byte(month>>4)&0x03
	body[3] = byte(start.Hour())
	body[4] = byte(start.Minute()) | byte(start.Second()&0x03)<<6
	body[5] = byte(start.Second()>>2) & 0x0f
	body[8] = 1
	binary.LittleEndian.PutUint16(body[10:12], 384)
	for i := 0; i < 384; i++ {
		value := uint32(i) & 0x00ffffff
		offset := 12 + i*3
		body[offset] = byte(value)
		body[offset+1] = byte(value >> 8)
		body[offset+2] = byte(value >> 16)
	}
	var sum byte
	for _, value := range packet {
		sum += value
	}
	packet[3] = 0xff - sum
	return packet
}

func TestQueueDrainsAfterArchive(t *testing.T) {
	dir := t.TempDir()
	storage := filepath.Join(dir, "storage")
	if err := os.MkdirAll(storage, 0o750); err != nil {
		t.Fatal(err)
	}
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", storage, nil, 24*time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- collector.Run(ctx) }()
	defer func() { cancel(); <-done }()

	collector.Submit(ctx, "AA/F00A/180101AB/U", raw24Packet(time.Now().UTC().Truncate(time.Hour)), nil)
	deadline := time.Now().Add(10 * time.Second)
	for {
		var rows int
		if err := db.QueryRow(`SELECT COUNT(*) FROM wave_direct_hours`).Scan(&rows); err != nil {
			t.Fatal(err)
		}
		if rows > 0 && collector.queue.Len() == 0 {
			return
		}
		if time.Now().After(deadline) {
			t.Fatalf("queue was not drained: rows=%d queued=%d", rows, collector.queue.Len())
		}
		time.Sleep(50 * time.Millisecond)
	}
}

func TestBrokenTraceIsSkippedWithoutStoppingTheWriter(t *testing.T) {
	dir := t.TempDir()
	storage := filepath.Join(dir, "storage")
	if err := os.MkdirAll(storage, 0o750); err != nil {
		t.Fatal(err)
	}
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	archive, err := NewArchive(db, "field", storage)
	if err != nil {
		t.Fatal(err)
	}
	station := Station{"AA", "F00A", "180101AB"}
	start := time.Now().UTC().Truncate(time.Hour)
	key := Key{start.Unix(), station.identity(), "EHZ", 250}
	// A zeroed file at the target name makes the header check fail for good.
	target := filepath.Join(storage, filepath.FromSlash(archiveName(key)))
	if err := os.MkdirAll(filepath.Dir(target), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(target, make([]byte, 632+4000), 0o640); err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(storage)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	data := newSegment()
	data.add(station, time.Now(), []Frame{{Station: station, Channel: "EHZ", Start: start, Rate: 250, Samples: make([]int32, 384)}})
	if err := archive.applyDirect(context.Background(), root, data); err != nil {
		t.Fatalf("applyDirect returned %v, want a skipped file", err)
	}
	if archive.writeFailures.Load() == 0 {
		t.Fatal("failed write was not counted")
	}
	var rows int
	if err := db.QueryRow(`SELECT COUNT(*) FROM wave_direct_hours`).Scan(&rows); err != nil {
		t.Fatal(err)
	}
	if rows != 0 {
		t.Fatalf("skipped file was indexed: rows=%d", rows)
	}
}

func TestReportDeliveryNeverBlocks(t *testing.T) {
	pending := make(chan minuteReport, 1)
	pending <- minuteReport{}
	done := make(chan struct{})
	go func() {
		deliverReport(pending, minuteReport{stats: IngestStats{Minute: 61}})
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("report delivery blocked on a full queue")
	}
}

func TestStaleDetailTemplate(t *testing.T) {
	received := time.Date(2026, 12, 10, 6, 0, 0, 0, time.UTC)
	cases := []struct {
		start time.Time
		want  string
	}{
		{received.Add(-100 * 24 * time.Hour), "时间越界：时间落后 100.0天（2026-09-01 06:00:00.000）"},
		{received.Add(2 * time.Minute), "时间越界：时间超前 2.0分钟（2026-12-10 06:02:00.000）"},
	}
	for _, tc := range cases {
		if got := staleDetail(Frame{Start: tc.start}, received); got != tc.want {
			t.Errorf("staleDetail(%s)=%q, want %q", tc.start, got, tc.want)
		}
	}
}

func TestEmptyPayloadStationDetail(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	c, err := NewCollector(db, "field", dir, nil, time.Hour, time.Minute, 1<<20)
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	acks := 0
	for range 71 {
		c.Submit(t.Context(), "0/0/19010047/U", nil, nil)
	}
	c.Submit(t.Context(), "0/0/19010047/U", nil, func() { acks++ })
	if acks != 1 || c.queue.Len() != 0 || c.dropped.Load() != 0 || c.invalid.Load() != 0 || c.submitted.Load() != 0 {
		t.Fatal("empty publish counted as waveform or queue loss")
	}
	c.persistReport(c.takeReport(time.Unix(120, 0)))
	var count int
	var detail string
	if err := db.QueryRow(`SELECT empty_payload,detail FROM wave_ingest_station_stats WHERE station='0/0/19010047'`).Scan(&count, &detail); err != nil || count != 72 || !strings.Contains(detail, "0 字节") || len(c.takeDrops()) != 0 {
		t.Fatal(err, count, detail)
	}
}

func TestMinuteReportLogging(t *testing.T) {
	t.Setenv("SAC_INGEST_DEBUG", "")
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	c, err := NewCollector(db, "field", dir, nil, time.Hour, time.Minute, 1<<20)
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	var out bytes.Buffer
	defer log.SetOutput(log.Writer())
	log.SetOutput(&out)
	start := time.Now().Truncate(time.Minute).Add(-15 * time.Minute)
	report := func(minute int) minuteReport {
		out.Reset()
		return c.takeReport(start.Add(time.Duration(minute) * time.Minute))
	}
	c.submitted.Add(42)
	c.arrivalGaps.Add(7)
	c.recentAudit.checked.Add(3)
	if r := report(0); out.Len() != 0 || r.stats.Submitted != 42 || r.checked != 3 {
		t.Fatalf("normal minute: %+v log=%q", r, out.String())
	}
	station := Station{"AA", "F00A", "180101AB"}
	c.noteDrop(station, "empty")
	report(1)
	if !strings.Contains(out.String(), "180101AB(empty_payload=1)") {
		t.Fatal(out.String())
	}
	c.noteDrop(station, "empty")
	c.noteDrop(Station{"AA", "F00A", "180101AC"}, "invalid")
	r := report(2)
	c.persistReport(r)
	var empty int
	err = db.QueryRow("SELECT empty_payload FROM wave_ingest_station_stats WHERE minute=? AND station=?", r.stats.Minute, "AA/F00A/180101AB").Scan(&empty)
	if err != nil {
		t.Fatal(err)
	}
	if empty != 1 || strings.Contains(out.String(), "180101AB") || !strings.Contains(out.String(), "180101AC(invalid=1)") {
		t.Fatalf("empty=%d err=%v log=%q", empty, err, out.String())
	}
	c.noteDrop(station, "empty")
	c.archive.writeFailures.Add(2)
	c.recoveryLost.Add(1)
	c.recentAudit.failures.Add(3)
	report(11)
	for _, want := range []string{"180101AB", "sac_write_failures=2", "sac_retry_dropped=1", "read_failures=3"} {
		if !strings.Contains(out.String(), want) {
			t.Fatalf("missing %s in %q", want, out.String())
		}
	}
	t.Setenv("SAC_INGEST_DEBUG", "1")
	report(12)
	for _, want := range []string{"direct MQTT submitted=0", "arrival_gaps=0", "sac_write_failures=0", "SAC periodic cache audit", "read_failures=0"} {
		if !strings.Contains(out.String(), want) {
			t.Fatalf("missing %s in %q", want, out.String())
		}
	}
}

func TestReportPersistsIngestStats(t *testing.T) {
	dir := t.TempDir()
	storage := filepath.Join(dir, "storage")
	if err := os.MkdirAll(storage, 0o750); err != nil {
		t.Fatal(err)
	}
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", storage, nil, 24*time.Hour, time.Minute, 512<<20)
	if err != nil {
		t.Fatal(err)
	}
	defer collector.Close()
	collector.submitted.Store(120)
	collector.decoded.Store(118)
	collector.written.Store(110)
	collector.invalid.Store(2)
	collector.stale.Store(3)
	collector.dropped.Store(4)
	collector.queue.pushMax.Store(int64(742 * time.Millisecond))
	collector.queue.waitMax.Store(int64(37 * time.Millisecond))
	collector.noteDrop(Station{"0", "0", "191B00AA"}, "stale", "时间落后 1.0天")
	collector.noteDrop(Station{"0", "0", "191B00AA"}, "invalid", "解码失败：bad")
	collector.noteDrop(Station{"0", "0", "191B00AA"}, "empty")
	current := collector.CurrentIngestStats()
	if current.Submitted != 120 || current.Decoded != 118 || current.Written != 110 || current.Invalid != 2 ||
		current.Stale != 3 || current.Dropped != 4 || current.EmptyPayload != 1 || current.PushMaxMS != 742 || current.PushWaitMS != 37 {
		t.Fatalf("current ingest stats = %+v", current)
	}
	if again := collector.CurrentIngestStats(); again.Submitted != 120 || again.PushMaxMS != 742 {
		t.Fatalf("current ingest snapshot reset counters: %+v", again)
	}
	collector.recentFrames.bytes = 8192
	collector.recentFrames.packets = 8
	collector.recentFrames.evicted.Store(3)
	collector.publishFrameCache(time.Now())
	collector.cacheReplayed.Store(2)
	collector.recentAudit.checked.Store(8)
	collector.recentAudit.gaps.Store(2)
	scheduledAt := time.Now().Truncate(time.Minute).Add(-2*time.Second - time.Minute)
	collector.persistReport(collector.takeReport(scheduledAt))
	wantMinute := scheduledAt.Truncate(time.Minute).Unix()

	var cacheBytes, cacheLimit, packets, evicted, replayed, checked, gaps int64
	if err := db.QueryRow(`SELECT bytes,capacity_bytes,packets,evicted,replayed_windows,checked_windows,gaps FROM wave_frame_cache_stats WHERE minute=?`, wantMinute).
		Scan(&cacheBytes, &cacheLimit, &packets, &evicted, &replayed, &checked, &gaps); err != nil ||
		cacheBytes != 8192 || cacheLimit != 512<<20 || packets != 8 || evicted != 3 || replayed != 2 || checked != 8 || gaps != 2 {
		t.Fatalf("cache stats=%d/%d packets=%d evicted=%d replayed=%d checked=%d gaps=%d err=%v",
			cacheBytes, cacheLimit, packets, evicted, replayed, checked, gaps, err)
	}
	if current := collector.FrameCacheStatus(); current == nil || current.Bytes != cacheBytes {
		t.Fatalf("current cache snapshot = %+v", current)
	}

	var submitted, written, invalid, stale, dropped, queueBytes, pushMaxMS int64
	var minute int64
	if err := db.QueryRow(`SELECT minute,submitted,written,invalid,stale,dropped,queue_bytes,push_max_ms FROM wave_ingest_stats`).
		Scan(&minute, &submitted, &written, &invalid, &stale, &dropped, &queueBytes, &pushMaxMS); err != nil {
		t.Fatal(err)
	}
	if submitted != 120 || written != 110 || invalid != 2 || stale != 3 || dropped != 4 {
		t.Fatalf("stats submitted=%d written=%d invalid=%d stale=%d dropped=%d", submitted, written, invalid, stale, dropped)
	}
	if pushMaxMS != 742 {
		t.Fatalf("queue push latency=%d", pushMaxMS)
	}
	if minute != wantMinute {
		t.Fatalf("minute = %d, want scheduled minute %d", minute, wantMinute)
	}
	var stationStale, stationInvalid, stationEmpty int64
	var stationDetail string
	if err := db.QueryRow(`SELECT stale,invalid,empty_payload,detail FROM wave_ingest_station_stats WHERE station=?`, "0/0/191B00AA").
		Scan(&stationStale, &stationInvalid, &stationEmpty, &stationDetail); err != nil {
		t.Fatal(err)
	}
	if stationStale != 1 || stationInvalid != 1 || stationEmpty != 1 {
		t.Fatalf("station drops stale=%d invalid=%d empty=%d", stationStale, stationInvalid, stationEmpty)
	}
	if stationDetail != "时间落后 1.0天；解码失败：bad；空报文：MQTT 消息体为 0 字节，未收到波形数据" {
		t.Fatalf("station detail=%q", stationDetail)
	}
	if collector.submitted.Load() != 0 || collector.stale.Load() != 0 {
		t.Fatal("report did not reset the counters")
	}
	collector.submitted.Store(91)
	collector.persistReport(collector.takeReport(scheduledAt.Add(time.Minute)))
	for i, want := range []int64{120, 91} {
		var got int64
		if err := db.QueryRow(`SELECT submitted FROM wave_ingest_stats WHERE minute=?`, wantMinute+int64(i)*60).Scan(&got); err != nil || got != want {
			t.Fatalf("window %d submitted=%d, want %d, err=%v", i, got, want, err)
		}
	}
}
