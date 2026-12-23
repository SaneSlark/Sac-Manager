package wave

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"testing"
	"testing/synctest"
	"time"

	"sacmanager/internal/state"
)

func newQueueCollector(t *testing.T) *Collector {
	t.Helper()
	return &Collector{queue: NewQueue(QueueCapacityBytes), notify: make(chan struct{}, 1)}
}

func TestBusyQueueKeepsMinuteReportsAndCacheMaintenance(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		c := newQueueCollector(t)
		c.archive = &Archive{}
		c.recentFrames = newRecentFrames(1 << 20)
		c.recentAudit = newRecentAudit()
		c.publishFrameCache(time.Now())
		ctx, cancel := context.WithCancel(t.Context())
		defer cancel()
		start := time.Now()
		// Simulate a slow archive consumer without real disk I/O. There is only
		// one wakeup for the whole queue, including the tail of the last batch.
		const count = 370*queueTurnSize + 17
		acks := 0
		ack := func() {
			acks++
			if acks%queueTurnSize == 0 {
				time.Sleep(time.Second)
			}
		}
		for range count {
			c.Submit(ctx, "0/0/19010047/U", []byte{1}, ack)
		}
		persistReady := make(chan struct{})
		var reports []minuteReport
		go c.runReports(ctx, func(r minuteReport) {
			<-persistReady
			reports = append(reports, r)
		})
		done := make(chan error, 1)
		go func() { done <- c.runLive(ctx, nil) }()
		time.Sleep(6*time.Minute + time.Second)
		close(persistReady)
		synctest.Wait()
		if c.queue.Len() == 0 || len(reports) != 6 {
			t.Fatalf("queue=%d reports=%d", c.queue.Len(), len(reports))
		}
		for i, r := range reports {
			want := start.Add(time.Duration(i) * time.Minute).Unix()
			if r.stats.Minute != want || r.stats.Decoded == 0 || r.stats.QueueBytes == 0 || r.snapshot.UpdatedAt < want+58 {
				t.Fatalf("minute %d: %+v, snapshot=%+v", i, r.stats, r.snapshot)
			}
		}
		if c.recentAudit.next.Before(time.Now().Add(-recentAuditPeriod)) {
			t.Fatal("audit starved")
		}
		// Cancel with multiple turns still queued. The shutdown drain must
		// consume every packet, including the final incomplete turn.
		cancel()
		if err := <-done; err != nil || acks != count || c.queue.Len() != 0 {
			t.Fatalf("drain: %v acks=%d queue=%d", err, acks, c.queue.Len())
		}
	})
}

func TestSubmitQueuesPacketWithoutTouchingDisk(t *testing.T) {
	collector := newQueueCollector(t)
	received := time.Now().Truncate(time.Microsecond)
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", []byte("payload"), nil)

	if got := collector.submitted.Load(); got != 1 {
		t.Fatalf("submitted=%d, want 1", got)
	}
	if got := collector.qos0.Load(); got != 1 {
		t.Fatalf("qos0=%d, want 1", got)
	}
	if got := collector.queue.Len(); got != 1 {
		t.Fatalf("queued=%d, want 1", got)
	}
	record, ok := collector.queue.Next()
	if !ok {
		t.Fatal("queued packet missing")
	}
	if record.topic != "AA/F00A/180101AB/U" || string(record.payload) != "payload" || record.received.Before(received) {
		t.Fatalf("unexpected record %+v", record)
	}
	select {
	case <-collector.notify:
	default:
		t.Fatal("submit did not wake the queue reader")
	}
}

func TestSubmitHoldsQoS1AcknowledgementUntilTheRecordIsArchived(t *testing.T) {
	collector := newQueueCollector(t)
	var firstAcked, secondAcked bool
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", []byte("first"), func() { firstAcked = true })
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", []byte("second"), func() { secondAcked = true })
	if firstAcked || secondAcked {
		t.Fatal("submit acknowledged before the archive write")
	}
	first, ok := collector.queue.Next()
	if !ok || string(first.payload) != "first" || first.ack == nil {
		t.Fatal("first packet must be queued with its acknowledgement")
	}
	second, ok := collector.queue.Next()
	if !ok || string(second.payload) != "second" || second.ack == nil {
		t.Fatal("second packet must be queued with its acknowledgement")
	}
	second.ack()
	if firstAcked || !secondAcked {
		t.Fatalf("first ACK=%t second ACK=%t", firstAcked, secondAcked)
	}
	first.ack()
	if !firstAcked {
		t.Fatal("first packet's acknowledgement was lost")
	}
}

func TestSubmitWithoutQueueDropsAndLeavesPacketUnacknowledged(t *testing.T) {
	collector := &Collector{notify: make(chan struct{}, 1)}
	var acked bool
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", []byte("payload"), func() { acked = true })
	if acked {
		t.Fatal("packet without a queue must stay unacknowledged")
	}
	if got := collector.dropped.Load(); got != 1 {
		t.Fatalf("dropped=%d, want 1", got)
	}
}

func TestSubmitRejectsOversizedPacketButAcknowledges(t *testing.T) {
	collector := newQueueCollector(t)
	var acked bool
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", make([]byte, MaxPacket+1), func() { acked = true })
	if !acked {
		t.Fatal("oversized packet must be acknowledged so the broker drops it")
	}
	if got := collector.invalid.Load(); got != 1 {
		t.Fatalf("invalid=%d, want 1", got)
	}
	if collector.queue.Len() != 0 {
		t.Fatal("oversized packet was queued")
	}
}

func TestSubmitAfterCloseDrops(t *testing.T) {
	collector := newQueueCollector(t)
	collector.closed = true
	collector.Submit(context.Background(), "AA/F00A/180101AB/U", []byte("payload"), nil)
	if got := collector.dropped.Load(); got != 1 || collector.queue.Len() != 0 {
		t.Fatalf("dropped=%d queued=%d", got, collector.queue.Len())
	}
}

func TestQueueDropsPacketsThatDoNotFit(t *testing.T) {
	queue := NewQueue(4096)
	var accepted, rejected int
	for i := 0; i < 200; i++ {
		if queue.Push(message{topic: "AA/F00A/180101AB/U", payload: make([]byte, 512), received: time.Now()}) {
			accepted++
		} else {
			rejected++
		}
	}
	if accepted == 0 || rejected == 0 {
		t.Fatalf("accepted=%d rejected=%d", accepted, rejected)
	}
	if queue.Bytes() > queue.Capacity() {
		t.Fatalf("queue holds %d bytes of %d", queue.Bytes(), queue.Capacity())
	}
	for i := 0; i < accepted; i++ {
		if _, ok := queue.Next(); !ok {
			t.Fatalf("queue drained after %d of %d records", i, accepted)
		}
	}
	if queue.Bytes() != 0 || queue.Len() != 0 {
		t.Fatalf("queue not empty: bytes=%d len=%d", queue.Bytes(), queue.Len())
	}
}

func TestQueueNextReturnsRecordsInOrder(t *testing.T) {
	queue := NewQueue(QueueCapacityBytes)
	for _, topic := range []string{"A/1", "A/2", "A/3"} {
		if !queue.Push(message{topic: topic, payload: []byte("data-" + topic), received: time.Now()}) {
			t.Fatalf("push %s rejected", topic)
		}
	}
	var topics []string
	for {
		record, ok := queue.Next()
		if !ok {
			break
		}
		topics = append(topics, record.topic)
	}
	if len(topics) != 3 || topics[0] != "A/1" || topics[2] != "A/3" {
		t.Fatalf("order=%v", topics)
	}
}

func TestQueueSealStopsPushes(t *testing.T) {
	queue := NewQueue(QueueCapacityBytes)
	if !queue.Push(message{topic: "A/1", payload: []byte("first"), received: time.Now()}) {
		t.Fatal("push rejected before seal")
	}
	queue.Seal()
	if queue.Push(message{topic: "A/2", payload: []byte("second"), received: time.Now()}) {
		t.Fatal("sealed queue accepted a packet")
	}
	if record, ok := queue.Next(); !ok || record.topic != "A/1" {
		t.Fatalf("drain after seal returned %+v ok=%v", record, ok)
	}
}

func TestQueueLatencyReportsWorstPush(t *testing.T) {
	queue := NewQueue(QueueCapacityBytes)
	queue.pushMax.Store(int64(742 * time.Millisecond))
	queue.waitMax.Store(int64(37 * time.Millisecond))
	latency := queue.TakeLatency()
	if latency.PushMS != 742 || latency.WaitMS != 37 {
		t.Fatalf("latency=%+v", latency)
	}
	if next := queue.TakeLatency(); next.PushMS != 0 || next.WaitMS != 0 {
		t.Fatalf("latency counters were not reset: %+v", next)
	}
}

func TestQoS0PathConflictIsolatedToOneFile(t *testing.T) {
	dir := t.TempDir()
	collector, db, root := openQoS0TestCollector(t, dir)
	ctx := context.Background()
	start := qos0TestStart()
	hour := start.Truncate(time.Hour).Unix()
	blocked := archiveName(Key{hour, "180101AB", "EHZ", 250})
	healthy := archiveName(Key{hour, "180101AC", "EHZ", 250})
	if err := os.MkdirAll(filepath.Dir(filepath.Join(dir, blocked)), 0750); err != nil {
		t.Fatal(err)
	}
	if err := root.WriteFile(blocked, []byte("occupied"), 0600); err != nil {
		t.Fatal(err)
	}

	collector.Submit(ctx, "AA/F00A/180101AB/U", raw24Packet(start), nil)
	collector.Submit(ctx, "AA/F00A/180101AC/U", raw24Packet(start), nil)
	runCtx, cancel := context.WithCancel(ctx)
	cancel()
	if err := collector.Run(runCtx); err != nil {
		t.Fatal(err)
	}
	if body, err := root.ReadFile(blocked); err != nil || string(body) != "occupied" {
		t.Fatalf("conflicting file changed: %q, %v", body, err)
	}
	if _, err := root.Stat(healthy); err != nil {
		t.Fatalf("healthy SAC was skipped: %v", err)
	}
	var relative string
	if err := db.QueryRow("SELECT relative FROM wave_direct_hours").Scan(&relative); err != nil || relative != healthy {
		t.Fatalf("healthy SAC index = %q, %v", relative, err)
	}
	if failures := collector.archive.writeFailures.Load(); failures != 2 {
		t.Fatalf("SAC write failures = %d, want initial and shutdown attempts", failures)
	}
	if dropped := collector.dropped.Load(); dropped != 1 || collector.written.Load() != 1 {
		t.Fatalf("unrecoverable conflict dropped=%d written=%d, want 1/1", dropped, collector.written.Load())
	}
	if collector.recentFrames.packets != 2 {
		t.Fatalf("recent frame cache retained %d original packets, want 2", collector.recentFrames.packets)
	}
}

func TestQoS0RetriesReceivedFrameAfterSACPathRecovers(t *testing.T) {
	collector, db, root := openQoS0TestCollector(t, t.TempDir())
	start := qos0TestStart()
	hour, index, _ := sampleGrid(start, 1000)
	topic := "AA/F00A/180101AB/U"
	station, _ := Address(topic)
	blocked := archiveName(Key{hour.Unix(), station.identity(), "EHZ", 1000})
	if err := root.MkdirAll(blocked, 0750); err != nil {
		t.Fatal(err)
	}
	frame := raw24Packet(start)
	frame[16] |= 2 << 3 // 1000 Hz.
	frame[3] -= 2 << 3
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	done := make(chan error, 1)
	// Keep per-minute counters stable while testing write recovery.
	go func() { done <- collector.runLive(ctx, root) }()
	defer func() {
		cancel()
		if err := <-done; err != nil {
			t.Errorf("collector stopped: %v", err)
		}
	}()
	wait := func(condition func() bool) {
		t.Helper()
		for !condition() {
			select {
			case <-ctx.Done():
				t.Fatalf("timed out: written=%d dropped=%d pending=%d recovered=%d",
					collector.written.Load(), collector.dropped.Load(), collector.writeRecovery.Len(), collector.writeRecovered.Load())
			case <-time.After(10 * time.Millisecond):
			}
		}
	}
	collector.Submit(ctx, topic, frame, nil)
	collector.Submit(ctx, "AA/F00A/180101AC/U", frame, nil)
	wait(func() bool { return collector.written.Load() == 1 && collector.archive.writeFailures.Load() > 0 })
	if _, err := root.Stat(archiveName(Key{hour.Unix(), "180101AC", "EHZ", 1000})); err != nil {
		t.Fatalf("healthy station did not continue: %v", err)
	}
	if err := root.Remove(blocked); err != nil {
		t.Fatal(err)
	}
	wait(func() bool { return collector.writeRecovered.Load() == 1 })
	if dropped := collector.dropped.Load(); dropped != 0 || collector.written.Load() != 2 {
		t.Fatalf("recovery dropped=%d written=%d, want 0/2", dropped, collector.written.Load())
	}
	file, err := root.Open(blocked)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	var samples [384 * 4]byte
	if _, err := file.ReadAt(samples[:], sampleOffset(index)); err != nil {
		t.Fatal(err)
	}
	for i := range 384 {
		if got := math.Float32frombits(little.Uint32(samples[4*i:])); got != float32(i) {
			t.Fatalf("recovered sample %d = %v, want %d", i, got, i)
		}
	}
	var frames int
	if err := db.QueryRow("SELECT frames FROM wave_stations WHERE node=?", station.identity()).Scan(&frames); err != nil || frames != 1 {
		t.Fatalf("station counted %d frames for one packet: %v", frames, err)
	}
}

func TestQoS0CollectorContinuesAfterSQLiteBusy(t *testing.T) {
	dir := t.TempDir()
	collector, db, root := openQoS0TestCollector(t, dir)
	if _, err := db.Exec("PRAGMA busy_timeout=0"); err != nil {
		t.Fatal(err)
	}
	start := qos0TestStart()
	hour := start.Truncate(time.Hour).Unix()
	topic := "AA/F00A/180101AB/U"
	station, _ := Address(topic)
	key := Key{hour, station.identity(), "EHZ", 250}
	if rejected, err := collector.archive.reserveLivePaths(context.Background(), root, hour, []Key{key}); err != nil || len(rejected) != 0 {
		t.Fatalf("reserve test path: %v, %v", rejected, err)
	}

	other, err := sql.Open("sqlite", filepath.Join(dir, "manager.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer other.Close()
	lock, err := other.Begin()
	if err != nil {
		t.Fatal(err)
	}
	defer lock.Rollback()
	if _, err := lock.Exec("INSERT INTO projects(id,name) VALUES('lock-test','lock-test')"); err != nil {
		t.Fatal(err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	done := make(chan struct{})
	var runErr error
	go func() {
		defer close(done)
		runErr = collector.Run(ctx)
	}()
	t.Cleanup(func() {
		cancel()
		<-done
	})
	collector.Submit(ctx, topic, raw24Packet(start), nil)
	ticker := time.NewTicker(5 * time.Millisecond)
	defer ticker.Stop()
waitForSAC:
	for {
		_, err := root.Stat(archiveName(key))
		switch {
		case err == nil:
			break waitForSAC
		case !errors.Is(err, os.ErrNotExist):
			t.Fatal(err)
		}
		select {
		case <-done:
			t.Fatalf("collector stopped before writing SAC: %v", runErr)
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		case <-ticker.C:
		}
	}
	// Keep the fault in place after the SAC has been written so SQLite returns
	// SQLITE_BUSY before the metadata transaction can commit.
	select {
	case <-done:
		t.Fatalf("collector stopped on SQLite contention: %v", runErr)
	case <-time.After(50 * time.Millisecond):
	}
	if err := lock.Rollback(); err != nil {
		t.Fatal(err)
	}
	collector.Submit(ctx, topic, raw24Packet(start.Add(2*time.Second)), nil)
	// Minute reports reset written, even between these two commits.
	for {
		var frames int
		err := db.QueryRowContext(ctx, "SELECT frames FROM wave_stations WHERE project='field' AND node=?", station.identity()).Scan(&frames)
		if err == nil && frames >= 2 {
			break
		}
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			t.Fatal(err)
		}
		select {
		case <-done:
			t.Fatalf("collector stopped before both packets were indexed: %v", runErr)
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		case <-ticker.C:
		}
	}
	cancel()
	<-done
	if runErr != nil {
		t.Fatal(runErr)
	}
	var frames int
	if err := db.QueryRow("SELECT frames FROM wave_stations WHERE project='field' AND node=?", station.identity()).Scan(&frames); err != nil || frames != 2 {
		t.Fatalf("station frames = %d, want 2: %v", frames, err)
	}
	if dropped := collector.dropped.Load(); dropped != 0 {
		t.Fatalf("packets dropped = %d, want 0", dropped)
	}
}

func qos0TestStart() time.Time {
	start := time.Now().UTC().Truncate(time.Second).Add(-10 * time.Second)
	if start.Minute() == 59 && start.Second() >= 55 {
		start = start.Add(-5 * time.Second)
	}
	return start
}

func TestDeferredRAWRetainsPacketUntilAllComponentsAreWritten(t *testing.T) {
	ctx := context.Background()
	c, db, root := openQoS0TestCollector(t, t.TempDir())
	c.rawLayouts = map[string]string{"AA/F00A/180101AB": "blocked", "AA/F00A/180101AC": "blocked"}
	start := qos0TestStart()
	topic := "AA/F00A/180101AB/U"
	station, _ := Address(topic)
	hour := start.UTC().Truncate(time.Hour)
	blockedPath := archiveName(Key{hour.Unix(), station.identity(), "EHZ", 250})
	if err := root.MkdirAll(blockedPath, 0750); err != nil {
		t.Fatal(err)
	}
	packet := raw24Packet(start)
	packet[16] = 3 // EHZ and EHN, 192 samples each.
	packet[3] -= 2
	data := newSegment()
	data.deferRaw(message{topic: topic, payload: packet}, station, time.Now())
	goodTopic := "AA/F00A/180101AC/U"
	goodStation, _ := Address(goodTopic)
	data.deferRaw(message{topic: goodTopic, payload: packet}, goodStation, time.Now())
	if err := c.archive.applyDirect(ctx, root, data); err != nil {
		t.Fatal(err)
	}
	check := func(wantPending int, wantWritten uint64) {
		t.Helper()
		var count int
		if err := db.QueryRow("SELECT COUNT(*) FROM wave_raw_pending").Scan(&count); err != nil ||
			count != wantPending || c.written.Load() != wantWritten {
			t.Fatalf("pending=%d written=%d, want %d/%d: %v", count, c.written.Load(), wantPending, wantWritten, err)
		}
	}
	if _, err := c.replayDeferredRaw(ctx, root, 0); err != nil {
		t.Fatal(err)
	}
	check(1, 1)
	if _, err := root.Stat(archiveName(Key{hour.Unix(), station.identity(), "EHN", 250})); err != nil {
		t.Fatalf("healthy component was not written: %v", err)
	}
	if err := root.Remove(blockedPath); err != nil {
		t.Fatal(err)
	}
	if _, err := c.replayDeferredRaw(ctx, root, 0); err != nil {
		t.Fatal(err)
	}
	check(0, 2)
	file, err := root.Open(blockedPath)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	var samples [192 * 4]byte
	_, index, _ := sampleGrid(start, 250)
	if _, err := file.ReadAt(samples[:], sampleOffset(index)); err != nil {
		t.Fatal(err)
	}
	for i := range 192 {
		if got := math.Float32frombits(little.Uint32(samples[4*i:])); got != float32(i) {
			t.Fatalf("retried sample %d = %v", i, got)
		}
	}
	var frames int
	if err := db.QueryRow("SELECT frames FROM wave_stations WHERE node=?", station.identity()).Scan(&frames); err != nil ||
		frames != 2 {
		t.Fatalf("replay counted components %d times, want 2: %v", frames, err)
	}
}

func openQoS0TestCollector(t *testing.T, dir string) (*Collector, *sql.DB, *os.Root) {
	t.Helper()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	collector, err := NewCollector(db, "field", dir, nil, time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { collector.Close() })
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { root.Close() })
	return collector, db, root
}

func TestMaximumDrainBeforeAck(t *testing.T) {
	c, db, _ := openQoS0TestCollector(t, t.TempDir())
	c.ConfigureIO("maximum", 20)
	if _, _, limit := c.WriteBuffer(); limit != 256<<20 || c.IOPolicy().Delay != 30*time.Second {
		t.Fatal(c.IOPolicy())
	}
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	start := qos0TestStart()
	ack := make(chan struct{}, 128)
	for i := range 64 {
		for j := range 2 {
			c.Submit(ctx, fmt.Sprintf("AA/F00A/%08d/U", 18010000+i), raw24Packet(start.Add(time.Duration(j)*2*time.Second)), func() { ack <- struct{}{} })
		}
	}
	done := make(chan error, 1)
	go func() { done <- c.Run(ctx) }()
	deadline := time.Now().Add(5 * time.Second)
	for c.decoded.Load() < 128 && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	time.Sleep(850 * time.Millisecond)
	pending := c.pendingBytes.Load()
	early := len(ack)
	cancel()
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	if early != 0 || pending == 0 || len(ack) != 128 || c.IOStats().SyncsLastMinute != 64 || c.pendingBytes.Load() != 0 {
		t.Fatalf("early=%d pending=%d ack=%d stats=%+v", early, pending, len(ack), c.IOStats())
	}
	var files int
	if err := db.QueryRow("SELECT count(*) FROM wave_direct_hours").Scan(&files); err != nil || files != 64 {
		t.Fatalf("files=%d err=%v", files, err)
	}
}
