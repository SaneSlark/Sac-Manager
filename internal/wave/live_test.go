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
	if err != nil || header.Points != 3 {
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
	now := time.Now().UTC()
	hour := now.UTC().Truncate(time.Hour).Unix()
	collector := &Collector{
		archive: archive, channelMapping: "protocol",
		maxPast: time.Hour, maxFuture: time.Minute,
	}
	buffer := newSegment()
	station, frames, err := collector.decodeMessage(message{
		topic: "0/0/191B000A/U", payload: raw24Packet(now), received: now,
	}, true)
	if err != nil || len(frames) == 0 {
		t.Fatalf("decoded frames=%d error=%v", len(frames), err)
	}
	buffer.add(station, now, frames)
	if len(buffer.Groups) != 1 {
		t.Fatalf("decoded trace groups=%d, want 1", len(buffer.Groups))
	}
	if err := archive.applyDirect(context.Background(), root, buffer); err != nil {
		t.Fatal(err)
	}
	key := Key{hour, "191B000A", "EHZ", 250}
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
	wantPoints := int(now.Truncate(time.Second).Sub(time.Unix(hour, 0).UTC())*250/time.Second) + 384
	if err != nil || header.Points != wantPoints {
		t.Fatalf("live SAC points=%d want=%d err=%v", header.Points, wantPoints, err)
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
	if err != nil || len(samples) != 2 || samples[0] != 10 || samples[1] != 20 {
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
	if err := archive.finalizeClosed(ctx, start.Add(time.Hour+archiveGrace), true); err != nil {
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
	contents, err := root.ReadFile(relative)
	if err != nil {
		t.Fatal(err)
	}
	var missing int
	if err := db.QueryRow(`SELECT missing FROM wave_hours WHERE relative=?`, relative).Scan(&missing); err != nil || missing != 3598 {
		t.Fatalf("final SAC missing samples=%d, error=%v; want 3598", missing, err)
	}
	// Simulate a finalized archive from the version that used the live name.
	if err := root.Rename(relative, base); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`UPDATE wave_direct_hours SET archive_relative=''; UPDATE wave_hours SET relative=?; UPDATE files SET relative=?`, base, base); err != nil {
		t.Fatal(err)
	}
	if err := archive.finalizeClosed(ctx, start.Add(time.Hour+archiveGrace), true); err != nil {
		t.Fatal(err)
	}
	if restored, err := root.ReadFile(relative); err != nil || !bytes.Equal(restored, contents) {
		t.Fatalf("migration did not preserve the finalized waveform: %v", err)
	}
	add(0, 1, 2, 99)
	add(4, 30)
	latest := get(5)
	if latest[0] != 1 || latest[1] != 2 || latest[2] != 10 || latest[3] != 20 || latest[4] != 30 {
		t.Fatalf("late samples did not preserve existing values: %v", latest)
	}
	previous := relative
	if err := archive.finalizeClosed(ctx, start.Add(time.Hour+archiveGrace), true); err != nil {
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
	if err := archive.finalizeClosed(ctx, start.Add(time.Hour+archiveGrace), true); err == nil {
		t.Fatal("expected the missing SAC files to be reported")
	}
	for range 32 {
		_ = archive.finalizeClosed(ctx, start.Add(time.Hour+archiveGrace), true)
		var finalized int
		if err := db.QueryRow(`SELECT COUNT(*) FROM wave_direct_hours WHERE finalized=1`).Scan(&finalized); err != nil {
			t.Fatal(err)
		} else if finalized == 1 {
			return
		}
	}
	t.Fatal("missing files blocked the healthy SAC")
}

func TestFinalizeClosedPublishesPreviousHourBeforeLegacyRenames(t *testing.T) {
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
	if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized)
		VALUES('field',?,'0001','EHZ',1,'A','B','missing-legacy.sac',1)`, boundary.Add(-2*time.Hour).Unix()); err != nil {
		t.Fatal(err)
	}
	station := Station{"A", "B", "0002"}
	for _, hour := range []time.Time{boundary.Add(-time.Hour), boundary} {
		data := newSegment()
		data.add(station, boundary, []Frame{{station, "EHZ", hour, 1, true, []int32{16, 23}}})
		if err := archive.applyDirect(ctx, root, data); err != nil {
			t.Fatal(err)
		}
	}
	if err := archive.finalizeClosed(ctx, boundary.Add(time.Minute), false); err != nil {
		t.Fatal(err)
	}
	var early int
	if err := db.QueryRow(`SELECT COUNT(*) FROM files`).Scan(&early); err != nil || early != 0 {
		t.Fatalf("files were finalized during the rollover grace period: count=%d error=%v", early, err)
	}
	if err := archive.finalizeClosed(ctx, boundary.Add(archiveGrace+time.Second), true); err != nil {
		t.Fatalf("previous hour was blocked by legacy rename: %v", err)
	}
	var total, missing, open int
	if err := db.QueryRow(`SELECT (SELECT points FROM files), (SELECT missing FROM wave_hours WHERE hour=?),
		(SELECT finalized FROM wave_direct_hours WHERE hour=?)`, boundary.Add(-time.Hour).Unix(), boundary.Unix()).Scan(&total, &missing, &open); err != nil {
		t.Fatal(err)
	}
	if total != 3600 || missing != 3598 || open != 0 {
		t.Fatalf("hour boundary metadata: total=%d missing=%d current hour finalized=%d", total, missing, open)
	}
	if err := archive.finalizeClosed(ctx, boundary.Add(archiveGrace+time.Second), true); err == nil {
		t.Fatal("missing historical file was not reported")
	}
	if err := archive.finalizeClosed(ctx, boundary.Add(archiveGrace+30*time.Second), true); err != nil {
		t.Fatalf("missing historical file was retried too soon: %v", err)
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
	if err := archive.finalizeClosed(ctx, hour.Add(time.Hour+archiveGrace), false); err != nil {
		t.Fatal(err)
	}
	assertCount(0)
	busy = false
	guard := archive.publishLock(hour.Unix())
	guard.Lock()
	err = archive.finalizeClosed(ctx, hour.Add(time.Hour+archiveGrace), false)
	guard.Unlock()
	if err != nil {
		t.Fatal(err)
	}
	assertCount(0)
	if err := archive.finalizeClosed(ctx, hour.Add(time.Hour+archiveGrace), false); err != nil {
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
