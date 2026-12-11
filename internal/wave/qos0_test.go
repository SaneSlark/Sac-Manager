package wave

import (
	"context"
	"database/sql"
	"errors"
	"math"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/state"
)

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
	go func() { done <- collector.Run(ctx) }()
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
	for collector.written.Load() < 2 {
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
	c.rawLayout = "blocked"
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
	collector, err := NewCollector(db, "field", dir, "collector", "", nil, time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { root.Close() })
	return collector, db, root
}
