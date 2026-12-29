package wave

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
)

func TestLivePathOwnersKeepsAdjacentHoursAcrossBackfill(t *testing.T) {
	a := &Archive{}
	previous := Key{3600, "191B000A", "EHZ", 1000}
	current := Key{7200, previous.Node, previous.Channel, previous.Rate}
	a.livePathOwners(previous.Hour)[previous] = true
	a.livePathOwners(current.Hour)[current] = true
	if !a.livePathOwners(previous.Hour)[previous] || !a.livePathOwners(current.Hour)[current] {
		t.Fatal("switching between adjacent hours must preserve path reservations")
	}
	a.livePathOwners(0)[Key{}] = true
	if a.livePathOwners(0)[Key{}] || !a.livePathOwners(current.Hour)[current] {
		t.Fatal("older backfill must neither grow nor evict the live path cache")
	}
	a.livePathOwners(current.Hour + 3600)
	if a.livePathOwners(previous.Hour)[previous] || !a.livePathOwners(current.Hour)[current] || len(a.liveOwners) != 2 {
		t.Fatal("hour rollover must evict only the expired hour")
	}
}

func TestDirectWriterFillsLateSamplesIntoOneSAC(t *testing.T) {
	dir := t.TempDir()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	a, err := NewArchive(db, "field", dir)
	if err != nil {
		t.Fatal(err)
	}
	start := time.Now().UTC().Truncate(time.Hour)
	station := Station{"0", "0", "191B000A"}
	key := Key{start.Unix(), station.Node, "EHZ", 1}
	ctx := context.Background()
	memory := newSegment()
	memory.addPart(station, Part{Key: key, Index: 2, Samples: []int32{10}})
	if err = a.applyDirect(ctx, root, memory); err != nil {
		t.Fatal(err)
	}
	file, err := root.Open(archiveName(key))
	if err != nil {
		t.Fatalf("current-hour projection did not create its SAC: %v", err)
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
	if header.Points != 3 {
		t.Fatalf("current-hour SAC points=%d err=%v", header.Points, err)
	}
	memory = newSegment()
	memory.addPart(station, Part{Key: key, Index: 2, Samples: []int32{10}})
	memory.addPart(station, Part{Key: key, Index: 0, Samples: []int32{20}})
	if err = a.applyDirect(ctx, root, memory); err != nil {
		t.Fatal(err)
	}
	read := func(n int) []float32 {
		t.Helper()
		f, err := root.Open(archiveName(key))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		info, err := f.Stat()
		if err != nil {
			t.Fatal(err)
		}
		_, samples, err := sac.ReadGrid(f, info.Size(), n)
		if err != nil {
			t.Fatal(err)
		}
		return samples
	}
	samples := read(3)
	if samples[0] != 20 || !math.IsNaN(float64(samples[1])) || samples[2] != 10 {
		t.Fatalf("preview samples: %v", samples)
	}
	late := newSegment()
	late.add(station, start, []Frame{{station, "EHZ", start.Add(time.Second), 1, true, []int32{30}}})
	if err := a.applyDirect(ctx, root, late); err != nil {
		t.Fatal(err)
	}
	samples = read(3)
	if samples[0] != 20 || samples[1] != 30 || samples[2] != 10 {
		t.Fatalf("late packet did not fill the SAC gap: %v", samples)
	}
}

func TestLiveIngestDecodesStationAndWritesCurrentSAC(t *testing.T) {
	hour := time.Now().UTC().Truncate(time.Hour)
	t.Run("within hour", func(t *testing.T) {
		checkLivePacketSAC(t, hour.Add(time.Minute), 60*250+384)
	})
	t.Run("across hour", func(t *testing.T) {
		// At 250 Hz, only the first 250 of 384 samples fit in the last second.
		checkLivePacketSAC(t, hour.Add(time.Hour-time.Second), 3600*250, 384-250)
	})
}

func checkLivePacketSAC(t *testing.T, now time.Time, pointsByHour ...int) {
	t.Helper()
	dir := t.TempDir()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	archive, err := NewArchive(db, "field", dir)
	if err != nil {
		t.Fatal(err)
	}
	hour := now.Truncate(time.Hour)
	collector := &Collector{
		archive: archive,
		maxPast: time.Hour, maxFuture: time.Minute,
	}
	buffer := newSegment()
	station, frames, err := collector.decodeMessage(message{
		topic: "0/0/191B000A/U", payload: raw24Packet(now), received: now,
	}, true)
	if err != nil {
		t.Fatal(err)
	}
	if len(frames) == 0 {
		t.Fatalf("decoded frames=%d error=%v", len(frames), err)
	}
	buffer.add(station, now, frames)
	if len(buffer.Groups) != len(pointsByHour) {
		t.Fatalf("decoded trace groups=%d, want %d", len(buffer.Groups), len(pointsByHour))
	}
	if err := archive.applyDirect(context.Background(), root, buffer); err != nil {
		t.Fatal(err)
	}
	for i, wantPoints := range pointsByHour {
		key := Key{hour.Add(time.Duration(i) * time.Hour).Unix(), "191B000A", "EHZ", 250}
		file, err := root.Open(archiveName(key))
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
		if header.Points != wantPoints {
			t.Fatalf("live SAC hour=%d points=%d want=%d", key.Hour, header.Points, wantPoints)
		}
	}
}

func TestDirectWriterMergesMQTTAliasesIntoOneStationFile(t *testing.T) {
	dir := t.TempDir()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	archive, err := NewArchive(db, "field", dir)
	if err != nil {
		t.Fatal(err)
	}
	start := time.Now().UTC().Truncate(time.Hour)
	first := Station{"0", "0", "191B000A"}
	alias := Station{"F0", "F0", "191B000A"}
	data := newSegment()
	data.add(first, start, []Frame{{first, "EHZ", start, 1, true, []int32{10}}})
	data.add(alias, start, []Frame{{alias, "EHZ", start.Add(time.Second), 1, true, []int32{20}}})
	if err := archive.applyDirect(context.Background(), root, data); err != nil {
		t.Fatal(err)
	}
	var traces, hours int
	if err := db.QueryRow(`SELECT COUNT(*) FROM wave_direct_hours`).Scan(&traces); err != nil || traces != 1 {
		t.Fatalf("direct SAC traces=%d, error=%v; want one shared station file", traces, err)
	}
	if err := db.QueryRow(`SELECT COUNT(*) FROM wave_hours`).Scan(&hours); err != nil || hours != 2 {
		t.Fatalf("station metadata rows=%d, error=%v; want both aliases retained", hours, err)
	}
	file, err := root.Open(archiveName(Key{start.Unix(), first.identity(), "EHZ", 1}))
	if err != nil {
		t.Fatal(err)
	}
	info, err := file.Stat()
	if err != nil {
		file.Close()
		t.Fatal(err)
	}
	header, err := sac.ReadPrefix(file, info.Size())
	if err != nil {
		file.Close()
		t.Fatal(err)
	}
	if _, err := file.Seek(0, 0); err != nil {
		file.Close()
		t.Fatal(err)
	}
	_, samples, err := sac.ReadGrid(file, info.Size(), header.Points)
	file.Close()
	if err != nil {
		t.Fatal(err)
	}
	if len(samples) != 2 || samples[0] != 10 || samples[1] != 20 {
		t.Fatalf("merged station samples=%v, error=%v", samples, err)
	}
}

func TestDirectWriterFinalizesClosedHourAndBackfillsLateSamples(t *testing.T) {
	dir := t.TempDir()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	archive, err := NewArchive(db, "field", dir)
	if err != nil {
		t.Fatal(err)
	}
	start := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	station := Station{"0", "0", "191B000A"}
	key := Key{start.Unix(), station.Node, "EHZ", 1}
	ctx := context.Background()
	base := archiveName(key)
	relative := base
	add := func(offset int, points ...int32) {
		t.Helper()
		data := newSegment()
		data.add(station, start, []Frame{{station, "EHZ", start.Add(time.Duration(offset) * time.Second), 1, true, points}})
		if err := archive.applyDirect(ctx, root, data); err != nil {
			t.Fatal(err)
		}
	}
	get := func(n int) []float32 {
		t.Helper()
		f, err := root.Open(relative)
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		info, err := f.Stat()
		if err != nil {
			t.Fatal(err)
		}
		header, err := sac.ReadPrefix(f, info.Size())
		if err != nil {
			t.Fatal(err)
		}
		if _, err := f.Seek(0, 0); err != nil {
			t.Fatal(err)
		}
		_, v, err := sac.ReadGrid(f, info.Size(), header.Points)
		if err != nil {
			t.Fatal(err)
		}
		return v[:n]
	}
	add(2, 10, 20)
	first := get(4)
	if !math.IsNaN(float64(first[0])) || !math.IsNaN(float64(first[1])) || first[2] != 10 || first[3] != 20 {
		t.Fatalf("first live SAC %v", first)
	}
	if err := archive.finalizeClosed(ctx, start.Add(time.Hour+archiveGrace)); err != nil {
		t.Fatal(err)
	}
	relative = directNameWithMissing(base, 3598)
	if _, err := root.Stat(base); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("live name still exists after finalization: %v", err)
	}
	final := get(3600)
	if len(final) != 3600 || !math.IsNaN(float64(final[3599])) {
		t.Fatalf("closed SAC was not padded to a full hour: points=%d tail=%v", len(final), final[len(final)-1])
	}
	var indexedPoints int
	var indexedSize int64
	var indexedSHA, fileID, indexedName string
	if err := db.QueryRow(`SELECT points,size,sha,id,relative FROM files WHERE source='mqtt-direct'`).Scan(&indexedPoints, &indexedSize, &indexedSHA, &fileID, &indexedName); err != nil {
		t.Fatal(err)
	}
	if indexedPoints != 3600 || indexedSize != 632+4*3600 || indexedSHA != "" || indexedName != relative {
		t.Fatalf("final SAC index points=%d size=%d sha-set=%t", indexedPoints, indexedSize, indexedSHA != "")
	}
	var missing int
	if err := db.QueryRow(`SELECT missing FROM wave_hours WHERE relative=?`, relative).Scan(&missing); err != nil || missing != 3598 {
		t.Fatalf("final SAC missing samples=%d, error=%v; want 3598", missing, err)
	}
	add(0, 1, 2, 99)
	add(4, 30)
	latest := get(5)
	if latest[0] != 1 || latest[1] != 2 || latest[2] != 10 || latest[3] != 20 || latest[4] != 30 {
		t.Fatalf("late samples did not preserve existing values: %v", latest)
	}
	previous := relative
	if err := archive.finalizeClosed(ctx, start.Add(time.Hour+archiveGrace)); err != nil {
		t.Fatal(err)
	}
	relative = directNameWithMissing(base, 3595)
	if _, err := root.Stat(previous); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("previous missing count file still exists: %v", err)
	}
	var renamedID string
	if err := db.QueryRow(`SELECT id FROM files WHERE relative=?`, relative).Scan(&renamedID); err != nil || renamedID != fileID {
		t.Fatalf("renaming changed file ID: %q -> %q, error=%v", fileID, renamedID, err)
	}
	if got := get(5); got[4] != 30 {
		t.Fatalf("late samples were lost when renaming: %v", got)
	}
}

func TestDirectRenameCanResumeAfterLink(t *testing.T) {
	root, err := os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	base := "trace.sac"
	destination := directNameWithMissing(base, 10)
	if err := root.WriteFile(base, []byte("waveform"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := root.Link(base, destination); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if got, err := resolveDirectName(root, base, directNameState{renameTo: destination}); err != nil || got != destination {
			t.Fatalf("recover rename: path=%q, error=%v", got, err)
		}
	}
	if _, err := root.Stat(base); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("old name was not cleaned up: %v", err)
	}
	if data, err := root.ReadFile(destination); err != nil || string(data) != "waveform" {
		t.Fatalf("recovery changed the waveform: %q, error=%v", data, err)
	}
}

func TestFinalizeClosedAdvancesPastFailedBatch(t *testing.T) {
	dir := t.TempDir()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	archive, err := NewArchive(db, "field", dir)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	start := time.Date(2026, 6, 5, 20, 0, 0, 0, time.UTC)
	for i := range 32 {
		if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative)
			VALUES('field',?,'0001','EHZ',1,'A','B',?)`, start.Unix(), fmt.Sprintf("missing-%d.sac", i)); err != nil {
			t.Fatal(err)
		}
	}
	station := Station{"A", "B", "0002"}
	data := newSegment()
	data.add(station, start, []Frame{{station, "EHZ", start, 1, true, []int32{42}}})
	if err := archive.applyDirect(ctx, root, data); err != nil {
		t.Fatal(err)
	}
	if err := archive.finalizeClosed(ctx, start.Add(time.Hour+archiveGrace)); err == nil {
		t.Fatal("expected the missing SAC files to be reported")
	}
	for range 32 {
		_ = archive.finalizeClosed(ctx, start.Add(time.Hour+archiveGrace))
		var finalized int
		if err := db.QueryRow(`SELECT COUNT(*) FROM wave_direct_hours WHERE finalized=1`).Scan(&finalized); err != nil {
			t.Fatal(err)
		} else if finalized == 1 {
			return
		}
	}
	t.Fatal("missing files blocked the healthy SAC")
}

func TestFinalizeClosedRespectsHourRolloverGrace(t *testing.T) {
	dir := t.TempDir()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	archive, err := NewArchive(db, "field", dir)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	boundary := time.Date(2026, 12, 8, 3, 0, 0, 0, time.UTC)
	station := Station{"A", "B", "0002"}
	for _, hour := range []time.Time{boundary.Add(-time.Hour), boundary} {
		data := newSegment()
		data.add(station, boundary, []Frame{{station, "EHZ", hour, 1, true, []int32{16, 23}}})
		if err := archive.applyDirect(ctx, root, data); err != nil {
			t.Fatal(err)
		}
	}
	if err := archive.finalizeClosed(ctx, boundary.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	var early int
	if err := db.QueryRow(`SELECT COUNT(*) FROM files`).Scan(&early); err != nil || early != 0 {
		t.Fatalf("files were finalized during the rollover grace period: count=%d error=%v", early, err)
	}
	if err := archive.finalizeClosed(ctx, boundary.Add(archiveGrace+time.Second)); err != nil {
		t.Fatalf("previous hour was not finalized: %v", err)
	}
	var total, missing, open int
	if err := db.QueryRow(`SELECT (SELECT points FROM files), (SELECT missing FROM wave_hours WHERE hour=?),
		(SELECT finalized FROM wave_direct_hours WHERE hour=?)`, boundary.Add(-time.Hour).Unix(), boundary.Unix()).Scan(&total, &missing, &open); err != nil {
		t.Fatal(err)
	}
	if total != 3600 || missing != 3598 || open != 0 {
		t.Fatalf("hour boundary metadata: total=%d missing=%d current hour finalized=%d", total, missing, open)
	}
}

func TestFinalizeClosedYieldsToIngestAndAnActiveHourWriter(t *testing.T) {
	dir := t.TempDir()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	archive, err := NewArchive(db, "field", dir)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	hour := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	station := Station{"A", "B", "0002"}
	data := newSegment()
	data.add(station, hour, []Frame{{station, "EHZ", hour, 1, true, []int32{16, 23}}})
	if err := archive.applyDirect(ctx, root, data); err != nil {
		t.Fatal(err)
	}
	busy := true
	archive.ingestBusy = func() bool { return busy }
	assertCount := func(want int) {
		t.Helper()
		var got int
		if err := db.QueryRow(`SELECT COUNT(*) FROM files`).Scan(&got); err != nil || got != want {
			t.Fatalf("indexed files=%d, want %d, error=%v", got, want, err)
		}
	}
	if err := archive.finalizeClosed(ctx, hour.Add(time.Hour+archiveGrace)); err != nil {
		t.Fatal(err)
	}
	assertCount(0)
	busy = false
	guard := archive.publishLock(hour.Unix())
	guard.Lock()
	err = archive.finalizeClosed(ctx, hour.Add(time.Hour+archiveGrace))
	guard.Unlock()
	if err != nil {
		t.Fatal(err)
	}
	assertCount(0)
	if err := archive.finalizeClosed(ctx, hour.Add(time.Hour+archiveGrace)); err != nil {
		t.Fatal(err)
	}
	assertCount(1)
}

func TestFillMissingPreservesSamplesAlreadyOnDisk(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "trace.sac")
	file, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	samples := make([]byte, 4*10)
	for i := 0; i < 10; i++ {
		little.PutUint32(samples[4*i:], math.Float32bits(float32(i+1)))
	}
	if _, err := file.WriteAt(samples, sacHeaderSize); err != nil {
		t.Fatal(err)
	}
	if err := fillMissing(file, 0, 20); err != nil {
		t.Fatal(err)
	}
	got := make([]byte, 4*20)
	if _, err := file.ReadAt(got, sacHeaderSize); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 10; i++ {
		if value := math.Float32frombits(little.Uint32(got[4*i:])); value != float32(i+1) {
			t.Fatalf("sample %d was overwritten: %v", i, value)
		}
	}
	for i := 10; i < 20; i++ {
		if value := math.Float32frombits(little.Uint32(got[4*i:])); !math.IsNaN(float64(value)) {
			t.Fatalf("sample %d is %v, want NaN", i, value)
		}
	}
}

func TestFailedLiveSyncIsNeverThrottledAsASuccess(t *testing.T) {
	file, err := os.CreateTemp(t.TempDir(), "sac")
	if err != nil {
		t.Fatal(err)
	}
	archive := &Archive{}
	if err := archive.syncLiveFile(file, file.Name()); err != nil {
		t.Fatal(err)
	}
	if err := file.Close(); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := archive.syncLiveFile(file, file.Name()); err == nil {
			t.Fatal("sync on a closed file reported success")
		}
	}
}

func TestFillMissingExtendsFileWithNaN(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "trace.sac")
	file, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	if err := fillMissing(file, 0, 8); err != nil {
		t.Fatal(err)
	}
	info, err := file.Stat()
	if err != nil {
		t.Fatal(err)
	}
	if want := int64(sacHeaderSize) + 4*8; info.Size() != want {
		t.Fatalf("size=%d, want %d", info.Size(), want)
	}
	got := make([]byte, 4*8)
	if _, err := file.ReadAt(got, sacHeaderSize); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 8; i++ {
		if value := math.Float32frombits(little.Uint32(got[4*i:])); !math.IsNaN(float64(value)) {
			t.Fatalf("sample %d is %v, want NaN", i, value)
		}
	}
}

func TestLRUInvalidation(t *testing.T) {
	root, err := os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	a := &Archive{}
	a.handles.resize(1)
	defer a.handles.resize(0)
	key := Key{Node: "180101AB", Channel: "U", Rate: 100, Hour: 1800000000}
	write := func(name string, index int) {
		data := newSegment()
		st := Station{Node: key.Node}
		data.addPart(st, Part{Key: key, Index: index, Samples: []int32{1, 2}})
		trace, err := a.stageTrace(root, name, []liveBatch{{key: key, station: st, reference: data.Groups[key].Encoded}})
		if err != nil {
			t.Fatal(err)
		}
		if err := trace.finish(root, a); err != nil {
			t.Fatal(err)
		}
	}
	for i := range 3 {
		write("a", i*2)
	}
	if a.handles.hits != 1 {
		t.Fatal("did not reuse synced handle")
	}
	oldRoot := root
	root, err = os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	if err := root.WriteFile("a", make([]byte, sampleOffset(6)), 0600); err != nil {
		t.Fatal(err)
	}
	if a.handles.take(root, "a", key) != nil {
		t.Fatal("reused another file with the same name")
	}
	if err := root.Remove("a"); err != nil {
		t.Fatal(err)
	}
	write("a", 0)
	if info, err := oldRoot.Stat("a"); err != nil || info.Size() != sampleOffset(6) {
		t.Fatal("stale handle was reused")
	}
	write("a", 2)
	write("b", 0)
	write("b", 2)
	if a.handles.entries["a"] != nil || a.handles.entries["b"] == nil {
		t.Fatal("bad eviction")
	}
	if err := root.WriteFile("b", []byte("invalid"), 0600); err != nil {
		t.Fatal(err)
	}
	if a.handles.take(root, "b", key) != nil {
		t.Fatal("truncated trace reused")
	}
}

func TestSparseReplayPreservesValidSamples(t *testing.T) {
	f, err := os.CreateTemp(t.TempDir(), "trace")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	const count = 2048
	points := count
	values := make([]byte, 4*count)
	for _, i := range []int{0, 1, count - 1} {
		little.PutUint32(values[4*i:], nanBits)
	}
	little.PutUint32(values[400:], math.Float32bits(42))
	if _, err := f.WriteAt(values, sampleOffset(0)); err != nil {
		t.Fatal(err)
	}
	samples := make([]byte, len(values))
	little.PutUint32(samples, 17)
	little.PutUint32(samples[len(samples)-4:], 19)
	var report WriteReport
	if err := writeLiveRange(f, 0, samples, &points, &report); err != nil {
		t.Fatal(err)
	}
	if report.Added != 3 {
		t.Fatalf("report.Added: got %#v, want %#v", report.Added, 3)
	}
	if report.Conflicts != 1 {
		t.Fatalf("report.Conflicts: got %#v, want %#v", report.Conflicts, 1)
	}
	if report.Duplicates != count-4 {
		t.Fatalf("report.Duplicates: got %#v, want %#v", report.Duplicates, count-4)
	}
	little.PutUint32(values, math.Float32bits(17))
	little.PutUint32(values[4:], 0)
	little.PutUint32(values[len(values)-4:], math.Float32bits(19))
	if _, err := f.ReadAt(samples, sampleOffset(0)); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(samples, values) {
		t.Fatal("sparse replay did not preserve existing samples")
	}
}

func TestBatchSizePreservesSACContents(t *testing.T) {
	key := Key{Node: "18010000", Channel: "U", Rate: 1, Hour: 1800000000}
	var baseline []byte
	for _, mode := range []string{"standard", "balanced", "maximum"} {
		c, _, root := openQoS0TestCollector(t, t.TempDir())
		c.ConfigureIO(mode, 0)
		period := int(c.IOPolicy().Delay / time.Second)
		for start := 0; start < 60; start += period {
			data := newSegment()
			for i := start; i < min(start+period, 60); i++ {
				data.addPart(Station{Node: key.Node}, Part{Key: key, Index: i, Samples: []int32{int32(i)}})
			}
			if err := c.applyDirect(t.Context(), root, data); err != nil || data.firstWriteError != nil {
				t.Fatalf("%s: %v %v", mode, err, data.firstWriteError)
			}
		}
		content, err := root.ReadFile(archiveName(key))
		if err != nil {
			t.Fatal(err)
		}
		if baseline == nil {
			baseline = content
		} else if !bytes.Equal(content, baseline) {
			t.Fatalf("%s changed SAC header or samples", mode)
		}
	}
}
