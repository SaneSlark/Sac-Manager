package wave

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/synctest"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
)

func TestSACCopyConcurrentWritersPreserveExistingFile(t *testing.T) {
	ctx := context.Background()
	root, err := os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	const name = "2026-12-12/10/example.sac"
	type result struct {
		payload string
		err     error
	}
	start := make(chan struct{})
	results := make(chan result, 2)
	for _, payload := range []string{"first", "other"} {
		go func() {
			<-start
			_, _, err := publishSACCopy(ctx, bytes.NewReader([]byte(payload)), root, name, int64(len(payload)), "")
			results <- result{payload: payload, err: err}
		}()
	}
	close(start)
	var winner string
	for range 2 {
		result := <-results
		if result.err == nil {
			if winner != "" {
				t.Fatal("both writers published different data under the same name")
			}
			winner = result.payload
		} else if !errors.Is(result.err, errArchiveCandidate) {
			t.Fatal(result.err)
		}
	}
	payload, err := root.ReadFile(name)
	if err != nil {
		t.Fatal(err)
	}
	if winner == "" || string(payload) != winner {
		t.Fatalf("stored %q, winner %q, error=%v", payload, winner, err)
	}
	if _, _, err := publishSACCopy(ctx, bytes.NewReader(payload), root, name, int64(len(payload)), ""); err != nil {
		t.Fatalf("retry with identical data failed: %v", err)
	}
}

func TestArchiveContinuesAfterCandidateCannotBeCopied(t *testing.T) {
	for _, reason := range []string{"damaged destination", "insufficient budget for oldest file"} {
		t.Run(reason, func(t *testing.T) {
			ctx := context.Background()
			buffer, destination := t.TempDir(), t.TempDir()
			db, err := state.Open(filepath.Join(buffer, "manager.db"), archiveTestSchema)
			if err != nil {
				t.Fatal(err)
			}
			defer db.Close()
			collector, err := NewCollector(db, "field", buffer, nil, time.Hour, time.Minute, 1<<20)
			if err != nil {
				t.Fatal(err)
			}
			root, err := os.OpenRoot(buffer)
			if err != nil {
				t.Fatal(err)
			}
			defer root.Close()
			now := time.Now()
			hour := now.Add(-6 * time.Hour).UTC().Truncate(time.Hour).Unix()
			oldest := Key{hour, "191B000A", "EHZ", 2}
			newer := Key{hour + 3600, "191B000B", "EHZ", 1}
			data := newSegment()
			for _, key := range []Key{oldest, newer} {
				data.addPart(Station{"0", "0", key.Node}, Part{Key: key, Samples: []int32{17}})
			}
			a := collector.archive
			if err := a.applyDirect(ctx, root, data); err != nil {
				t.Fatal(err)
			}
			// A slow write can use up the time budget before the second file.
			for range 2 {
				if err := a.finalizeClosed(ctx, now); err != nil {
					t.Fatal(err)
				}
			}
			oldName := directNameWithMissing(archiveName(oldest), 7199)
			newName := directNameWithMissing(archiveName(newer), 3599)
			newInfo, err := root.Stat(newName)
			if err != nil {
				t.Fatal(err)
			}
			budget, wantError := uint64(newInfo.Size()), "可写空间不足"
			var damaged string
			var damagedFirstByte byte
			if reason == "damaged destination" {
				budget, wantError = 1<<20, "校验失败"
				payload, err := root.ReadFile(oldName)
				if err != nil {
					t.Fatal(err)
				}
				damaged = filepath.Join(destination, filepath.FromSlash(oldName))
				dir := filepath.Dir(damaged)
				if err := os.MkdirAll(dir, 0750); err != nil {
					t.Fatal(err)
				}
				payload[0] ^= 1
				damagedFirstByte = payload[0]
				if err := os.WriteFile(damaged, payload, 0600); err != nil {
					t.Fatal(err)
				}
			}
			moved, _, err := collector.ArchiveTo(ctx, "target", destination, false, budget)
			if moved != 1 || !errors.Is(err, errArchiveCandidate) || !strings.Contains(err.Error(), wantError) {
				t.Fatalf("moved=%d error=%v", moved, err)
			}
			if _, err := root.Stat(newName); !errors.Is(err, os.ErrNotExist) {
				t.Fatalf("newer file was not moved: %v", err)
			}
			if _, err := root.Stat(oldName); err != nil {
				t.Fatalf("blocked file was not retained: %v", err)
			}
			if damaged != "" {
				contents, err := os.ReadFile(damaged)
				if err != nil {
					t.Fatal(err)
				}
				if len(contents) == 0 || contents[0] != damagedFirstByte {
					t.Fatalf("existing archive was changed: %v", err)
				}
				if err := os.Remove(damaged); err != nil {
					t.Fatal(err)
				}
			}
			if moved, _, err := collector.ArchiveTo(ctx, "target", destination, false, 1<<20); moved != 1 || err != nil {
				t.Fatalf("retry moved=%d error=%v", moved, err)
			}
		})
	}
}

func TestArchiveSkipsFullBatchOfTruncatedFilesAndRetriesAfterRepair(t *testing.T) {
	ctx := context.Background()
	buffer, destination := t.TempDir(), t.TempDir()
	db, err := state.Open(filepath.Join(buffer, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", buffer, nil, time.Hour, time.Minute, 1<<20)
	if err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(buffer)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	a := collector.archive
	now := time.Now()
	hour := now.Add(-6 * time.Hour).UTC().Truncate(time.Hour)
	station := Station{"0", "0", "191B000A"}
	key := Key{hour.Unix(), station.Node, "EHZ", 1}
	data := newSegment()
	data.addPart(station, Part{Key: key, Samples: []int32{17}})
	if err := a.applyDirect(ctx, root, data); err != nil {
		t.Fatal(err)
	}
	if err := a.finalizeClosed(ctx, now); err != nil {
		t.Fatal(err)
	}
	validName := directNameWithMissing(archiveName(key), 3599)
	payload, err := root.ReadFile(validName)
	if err != nil {
		t.Fatal(err)
	}
	for i := range archiveBatchSize {
		name := fmt.Sprintf("truncated-%02d.sac", i)
		if err := root.WriteFile(name, payload[:1], 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized,archive_relative)
			VALUES('field',?,'old','EHZ',1,'0','0',?,1,?)`, hour.Add(-time.Hour).Unix(), name, name); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO files(id,project,source,relative,size,received) VALUES(?,'field','mqtt-direct',?,?,0)`, name, name, len(payload)); err != nil {
			t.Fatal(err)
		}
	}
	move := func() (int, bool, error) {
		return collector.ArchiveTo(ctx, "target", destination, false, uint64(len(payload)))
	}
	if moved, more, err := move(); moved != 0 || !more || !errors.Is(err, errArchiveCandidate) {
		t.Fatalf("truncated batch moved=%d more=%t error=%v", moved, more, err)
	}
	if moved, more, err := move(); moved != 1 || more || err != nil {
		t.Fatalf("following batch moved=%d more=%t error=%v", moved, more, err)
	}
	if _, err := root.Stat(validName); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("valid file was not moved: %v", err)
	}
	const repaired = "truncated-00.sac"
	if err := root.WriteFile(repaired, payload, 0600); err != nil {
		t.Fatal(err)
	}
	if moved, _, err := move(); moved != 1 || !errors.Is(err, errArchiveCandidate) {
		t.Fatalf("repaired batch moved=%d error=%v", moved, err)
	}
	if _, err := root.Stat(repaired); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("repaired file was not moved: %v", err)
	}
}

func TestMovedSACRehydratesForLateSamples(t *testing.T) {
	ctx := context.Background()
	buffer, destination := t.TempDir(), t.TempDir()
	db, err := state.Open(filepath.Join(buffer, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", buffer, nil, time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	defer collector.Close()
	archive := collector.archive
	root, err := os.OpenRoot(buffer)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	now := time.Now()
	start := now.Add(-6 * time.Hour).UTC().Truncate(time.Hour)
	station := Station{"0", "0", "191B000A"}
	key := Key{start.Unix(), station.Node, "EHZ", 1}
	segment := newSegment()
	segment.addPart(station, Part{Key: key, Index: 0, Samples: []int32{17}})
	if err := archive.applyDirect(ctx, root, segment); err != nil {
		t.Fatal(err)
	}
	if err := archive.finalizeClosed(ctx, now); err != nil {
		t.Fatal(err)
	}
	if moved, _, err := collector.ArchiveTo(ctx, "target", destination, false, 1<<20); moved != 1 || err != nil {
		t.Fatalf("moved %d: %v", moved, err)
	}
	name := directNameWithMissing(archiveName(key), 3599)
	id := archive.directPathID(archiveName(key))
	var recorded string
	if err := db.QueryRow(`SELECT target_relative FROM sac_archive_moves WHERE file_id=?`, id).Scan(&recorded); err != nil {
		t.Fatal(err)
	}
	if recorded != name {
		t.Fatalf("recorded archive path %q, want %q", recorded, name)
	}
	if _, err := root.Stat(name); !os.IsNotExist(err) {
		t.Fatalf("local archive remained: %v", err)
	}
	if _, err := root.Stat(filepath.Dir(filepath.Dir(name))); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("empty local date directory remained: %v", err)
	}
	if _, err := archive.reconcileDirectFiles(ctx, root, now); err != nil {
		t.Fatal(err)
	}
	var indexed int
	if err := db.QueryRow("SELECT COUNT(*) FROM files WHERE id=?", id).Scan(&indexed); err != nil || indexed != 1 {
		t.Fatalf("reconciliation removed an archived file: count=%d err=%v", indexed, err)
	}
	late := newSegment()
	late.addPart(station, Part{Key: key, Index: 1, Samples: []int32{23}})
	if err := archive.applyDirect(ctx, root, late); err != nil {
		t.Fatal(err)
	}
	file, err := root.Open(name)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		t.Fatal(err)
	}
	_, samples, err := sac.ReadGrid(file, info.Size(), 3600)
	if err != nil {
		t.Fatal(err)
	}
	if samples[0] != 17 || samples[1] != 23 {
		t.Fatalf("failed to preserve original and late samples: %v", err)
	}
	var archived int
	if err := db.QueryRow("SELECT COUNT(*) FROM sac_archive_moves").Scan(&archived); err != nil || archived != 0 {
		t.Fatalf("old archive pointer not cleared: count=%d err=%v", archived, err)
	}
}

func TestPruneLocalDirsPreservesOtherData(t *testing.T) {
	root, err := os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	a := &Archive{}
	file := archiveTransfer{hour: 0, relative: "1970-01-01/08/moved.sac"}
	for _, dir := range []string{"1970-01-01/08", "1970-01-01/09", "other"} {
		if err := root.MkdirAll(dir, 0750); err != nil {
			t.Fatal(err)
		}
	}
	const remaining = "1970-01-01/08/.pending"
	if err := root.WriteFile(remaining, []byte("keep"), 0600); err != nil {
		t.Fatal(err)
	}
	a.pruneLocalDirs(root, file)
	if b, err := root.ReadFile(remaining); err != nil || string(b) != "keep" {
		t.Fatalf("remaining file changed: %q %v", b, err)
	}
	if err := root.Remove(remaining); err != nil {
		t.Fatal(err)
	}
	a.pruneLocalDirs(root, file)
	if _, err := root.Stat("1970-01-01/08"); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("empty hour directory remained: %v", err)
	}
	a.pruneLocalDirs(root, archiveTransfer{hour: 0, relative: "1970-01-01/09/wrong.sac"})
	for _, dir := range []string{"1970-01-01/09", "other"} {
		if _, err := root.Stat(dir); err != nil {
			t.Fatalf("unrelated directory %s: %v", dir, err)
		}
	}
}

func TestLateRewriteCleansObsoleteArchiveCopy(t *testing.T) {
	ctx := context.Background()
	buffer, destination := t.TempDir(), t.TempDir()
	db, err := state.Open(filepath.Join(buffer, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", buffer, nil, time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	defer collector.Close()
	archive := collector.archive
	root, err := os.OpenRoot(buffer)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	now := time.Now()
	start := now.Add(-6 * time.Hour).UTC().Truncate(time.Hour)
	station := Station{"0", "0", "191B000A"}
	key := Key{start.Unix(), station.Node, "EHZ", 1}
	segment := newSegment()
	segment.addPart(station, Part{Key: key, Index: 0, Samples: []int32{17}})
	if err := archive.applyDirect(ctx, root, segment); err != nil {
		t.Fatal(err)
	}
	if err := archive.finalizeClosed(ctx, now); err != nil {
		t.Fatal(err)
	}
	if moved, _, err := collector.ArchiveTo(ctx, "target", destination, false, 1<<20); moved != 1 || err != nil {
		t.Fatalf("moved %d: %v", moved, err)
	}
	oldName := directNameWithMissing(archiveName(key), 3599)
	oldRemote := filepath.Join(destination, filepath.FromSlash(oldName))
	if _, err := os.Stat(oldRemote); err != nil {
		t.Fatal(err)
	}

	late := newSegment()
	late.addPart(station, Part{Key: key, Index: 1, Samples: []int32{23}})
	if err := archive.applyDirect(ctx, root, late); err != nil {
		t.Fatal(err)
	}
	var cleanup, moves int
	if err := db.QueryRow(`SELECT COUNT(*) FROM sac_archive_cleanup WHERE target_root=? AND target_relative=?`, destination, oldName).Scan(&cleanup); err != nil || cleanup != 1 {
		t.Fatalf("cleanup rows=%d error=%v", cleanup, err)
	}
	if err := db.QueryRow(`SELECT COUNT(*) FROM sac_archive_moves`).Scan(&moves); err != nil || moves != 0 {
		t.Fatalf("active moves=%d error=%v", moves, err)
	}
	if err := archive.finalizeClosed(ctx, now); err != nil {
		t.Fatal(err)
	}
	if moved, _, err := collector.ArchiveTo(ctx, "target", destination, false, 1<<20); moved != 1 || err != nil {
		t.Fatalf("re-archive moved %d: %v", moved, err)
	}
	if _, err := os.Stat(oldRemote); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("obsolete archive copy was not removed: %v", err)
	}
	newName := directNameWithMissing(archiveName(key), 3598)
	if _, err := os.Stat(filepath.Join(destination, filepath.FromSlash(newName))); err != nil {
		t.Fatalf("new archive copy missing: %v", err)
	}
	if err := db.QueryRow(`SELECT COUNT(*) FROM sac_archive_cleanup`).Scan(&cleanup); err != nil || cleanup != 0 {
		t.Fatalf("cleanup rows after re-archive=%d error=%v", cleanup, err)
	}
}

func TestArchiveCleanupRequiresVerifiedVolume(t *testing.T) {
	local, target := t.TempDir(), t.TempDir()
	db, err := state.Open(filepath.Join(local, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	c, err := NewCollector(db, "field", local, nil, time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	ctx := t.Context()
	if _, _, err := c.ArchiveTo(ctx, "dest", target, false, 1<<20); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"missing", "present", "local"} {
		if _, err := db.Exec("INSERT INTO files(id,project,source,relative,size,received) VALUES(?,'field','mqtt-direct',?,1,0)", name, name); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec("INSERT INTO sac_archive_moves VALUES(?,'field',?,?,0,'dest',?,?,1,0,'hash',1)", name, name, name, target, name); err != nil {
			t.Fatal(err)
		}
	}
	for _, file := range []string{filepath.Join(target, "present"), filepath.Join(local, "local")} {
		if err := os.WriteFile(file, []byte("x"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	saved, err := recordedVolume(ctx, db, target)
	if err != nil {
		t.Fatal(err)
	}
	if saved == "" {
		t.Fatal(saved, err)
	}
	count := func(want int) {
		for _, table := range []string{"files", "sac_archive_moves"} {
			var n int
			if err := db.QueryRow("SELECT COUNT(*) FROM " + table).Scan(&n); err != nil || n != want {
				t.Fatal(table, n, err)
			}
		}
	}
	if _, err := db.Exec("UPDATE sac_archive_volumes SET identity='wrong'"); err != nil {
		t.Fatal(err)
	}
	if c.ReconcileArchive(ctx, "dest", target) == nil {
		t.Fatal("wrong volume accepted")
	}
	count(3)
	if _, err := db.Exec("UPDATE sac_archive_volumes SET identity=?", saved); err != nil {
		t.Fatal(err)
	}
	if err := c.ReconcileArchive(ctx, "dest", target); err != nil {
		t.Fatal(err)
	}
	count(2)
}

func TestReconcileRemovedClosedSACFiles(t *testing.T) {
	dir := t.TempDir()
	storage := filepath.Join(dir, "storage")
	if err := os.Mkdir(storage, 0700); err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(storage)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	archive, err := NewArchive(db, "field", storage)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 9, 1, 30, 0, 0, time.UTC)
	current := now.Truncate(time.Hour).Unix()
	previous := current - 3600
	seed := func(id, project, relative string, hour int64, finalized bool, renameTo string) {
		t.Helper()
		base := strings.TrimSuffix(relative, "_0.sac") + ".sac"
		if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized,archive_relative,rename_to)
			VALUES(?,?,'AA/0:1','EHZ',1000,'AA','0',?,?,?,?)`, project, hour, base, finalized, relative, renameTo); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO files(id,project,source,relative) VALUES(?,?,'mqtt-direct',?)`, id, project, relative); err != nil {
			t.Fatal(err)
		}
	}
	seed("deleted", "field", "2026-12-09/08/deleted_0.sac", previous, true, "")
	seed("live", "field", "2026-12-09/09/live_0.sac", current, false, "")
	seed("renaming", "field", "2026-12-09/08/renaming_0.sac", previous, true, "2026-12-09/08/renaming_1.sac")
	seed("late", "field", "2026-12-09/08/late_0.sac", previous, true, "")
	seed("restored", "field", "2026-12-09/08/restored_0.sac", previous, true, "")
	seed("other", "another", "2026-12-09/08/deleted_0.sac", previous, true, "")
	ctx := context.Background()
	if _, err := archive.reconcileDirectFiles(ctx, root, now); err != nil {
		t.Fatal(err)
	}
	if len(archive.reconcileMissing) != 3 {
		t.Fatalf("want three missing candidates on the first check, got %d", len(archive.reconcileMissing))
	}
	if _, err := db.Exec(`UPDATE wave_direct_hours SET finalized=0 WHERE relative='2026-12-09/08/late.sac'`); err != nil {
		t.Fatal(err)
	}
	if err := root.MkdirAll("2026-12-09/08", 0700); err != nil {
		t.Fatal(err)
	}
	if err := root.WriteFile("2026-12-09/08/restored_0.sac", []byte("restored"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := archive.reconcileDirectFiles(ctx, root, now.Add(2*time.Second)); err != nil {
		t.Fatal(err)
	}
	var indexed, hours int
	if err := db.QueryRow(`SELECT (SELECT COUNT(*) FROM files),(SELECT COUNT(*) FROM wave_direct_hours)`).Scan(&indexed, &hours); err != nil || indexed != 5 || hours != 6 {
		t.Fatalf("files=%d hours=%d error=%v", indexed, hours, err)
	}
	var deleted int
	if err := db.QueryRow(`SELECT COUNT(*) FROM files WHERE id='deleted'`).Scan(&deleted); err != nil || deleted != 0 {
		t.Fatalf("deleted trace still listed: %d, error=%v", deleted, err)
	}
}

func TestSharedArchivePacer(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		c := &Collector{}
		c.ConfigureIO("maximum", 1)
		start := time.Now()
		for range 2 {
			r := pacedSource{bytes.NewReader(make([]byte, 1<<20)), t.Context(), c}
			if _, err := io.Copy(io.Discard, r); err != nil {
				t.Fatal(err)
			}
		}
		if elapsed := time.Since(start); elapsed < 1900*time.Millisecond || elapsed > 2*time.Second {
			t.Fatal(elapsed)
		}
		c.archive = &Archive{}
		c.archive.slowSyncUntil.Store(time.Now().Add(5 * time.Second).UnixNano())
		start = time.Now()
		slow := pacedSource{bytes.NewReader(make([]byte, 1<<19)), t.Context(), c}
		if _, err := io.Copy(io.Discard, slow); err != nil {
			t.Fatal(err)
		}
		if d := time.Since(start); d < 1900*time.Millisecond || d > 2100*time.Millisecond {
			t.Fatal(d)
		}
		ctx, cancel := context.WithCancel(t.Context())
		cancel()
		r := pacedSource{bytes.NewReader([]byte("x")), ctx, c}
		if _, err := r.Read(make([]byte, 1)); !errors.Is(err, context.Canceled) {
			t.Fatal(err)
		}
	})
}
