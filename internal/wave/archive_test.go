package wave

import (
	"context"
	"crypto/sha256"
	"fmt"
	"os"
	"path"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
)

func TestStagedHourAcceptsBackfillAndExpiredReceiptsArePruned(t *testing.T) {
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
	start := time.Now().UTC().Truncate(time.Hour).Add(-3 * time.Hour)
	now := start.Add(2 * time.Hour)
	if _, err = db.Exec(`INSERT INTO wave_hours(project,hour,node,channel,rate,network,station_group,total,missing,retain_history)
  VALUES('field',?,'0/0:191B000A','EHZ',1,'0','0',3600,3600,1)`, start.Unix()); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`INSERT INTO wave_segments(id,committed_at) VALUES('expired',0)`); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	segment := newSegment()
	for _, station := range []Station{{"0", "0", "191B000A"}, {"F0", "F0", "191B000A"}} {
		segment.add(station, now, []Frame{{station, "EHZ", start, 1, true, []int32{42}}})
	}
	if _, err = archive.stage(ctx, "current", segment, now.Unix()); err != nil {
		t.Fatal(err)
	}
	var count int
	if err = db.QueryRow(`SELECT COUNT(*) FROM wave_hours`).Scan(&count); err != nil || count != 2 {
		t.Fatalf("hour rows=%d, error=%v", count, err)
	}
	if err = db.QueryRow(`SELECT COUNT(*) FROM wave_batches WHERE node='0/0:191B000A'`).Scan(&count); err != nil || count != 1 {
		t.Fatalf("backfill batches=%d, error=%v", count, err)
	}
	if err = archive.pruneSegments(ctx, now); err != nil {
		t.Fatal(err)
	}
	var id string
	if err = db.QueryRow(`SELECT id FROM wave_segments`).Scan(&id); err != nil || id != "current" {
		t.Fatalf("receipt=%q, error=%v", id, err)
	}
}
func TestArchiveDoesNotReplaceSamePathFromAnotherProject(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	start := time.Now().UTC().Truncate(time.Hour).Add(-3 * time.Hour)
	now := start.Add(2 * time.Hour)
	station := Station{"0", "0", "191B000A"}
	ctx := context.Background()
	for i, project := range []string{"first", "second"} {
		archive, err := NewArchive(db, project, dir)
		if err != nil {
			t.Fatal(err)
		}
		samples := make([]int32, 3600)
		samples[0] = int32(i + 42)
		segment := newSegment()
		segment.add(station, now, []Frame{{station, "EHZ", start, 1, true, samples}})
		if _, err = archive.stage(ctx, project, segment, now.Unix()); err != nil {
			t.Fatal(err)
		}
		if err = archive.exportDue(ctx, now, 0, 0, 32); err != nil {
			t.Fatal(err)
		}
	}
	var rel, sha string
	if err = db.QueryRow("SELECT relative,sha FROM files WHERE project='first'").Scan(&rel, &sha); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(rel)))
	if err != nil {
		t.Fatal(err)
	}
	if fmt.Sprintf("%x", sha256.Sum256(data)) != sha {
		t.Fatal("second project overwrote indexed SAC from first project")
	}
	hourDir := start.In(sac.China).Format("2006-01-02/15")
	if path.Dir(rel) != hourDir {
		t.Fatalf("archive %q is not directly in %s", rel, hourDir)
	}
	var pending int
	if err = db.QueryRow("SELECT COUNT(*) FROM wave_batches WHERE project='second'").Scan(&pending); err != nil || pending != 1 {
		t.Fatalf("second project pending batches=%d, err=%v", pending, err)
	}
}

func TestArchiveLeavesUnindexedSameNameFileAlone(t *testing.T) {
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
	start := time.Now().UTC().Truncate(time.Hour).Add(-2 * time.Hour)
	now := start.Add(2 * time.Hour)
	station := Station{"F0", "F0", "191B000A"}
	existing := archiveName(Key{start.Unix(), station.identity(), "EHZ", 1})
	existingPath := filepath.Join(dir, filepath.FromSlash(existing))
	if err := os.MkdirAll(filepath.Dir(existingPath), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(existingPath, []byte("external file"), 0o640); err != nil {
		t.Fatal(err)
	}
	segment := newSegment()
	segment.add(station, now, []Frame{{station, "EHZ", start, 1, true, []int32{42}}})
	ctx := context.Background()
	if _, err := archive.stage(ctx, "segment", segment, now.Unix()); err != nil {
		t.Fatal(err)
	}
	if err := archive.exportDue(ctx, now, 0, 0, 32); err != nil {
		t.Fatal(err)
	}
	var published, pending int
	if err := db.QueryRow("SELECT (SELECT COUNT(*) FROM files), (SELECT COUNT(*) FROM wave_batches)").Scan(&published, &pending); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(existingPath)
	if err != nil || string(data) != "external file" || published != 0 || pending != 1 {
		t.Fatalf("external file changed or blocked data lost: published=%d pending=%d data=%q err=%v", published, pending, data, err)
	}
}
func TestSameDeviceNumberAcrossNetworksCreatesSeparateHours(t *testing.T) {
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
	now := time.Now().UTC().Truncate(time.Hour).Add(-2 * time.Hour)
	segment := newSegment()
	a := Station{"0", "0", "191B000A"}
	b := Station{"F0", "F0", "191B000A"}
	segment.add(a, now, []Frame{{a, "EHZ", now, 1, true, []int32{10, 20}}})
	segment.add(b, now, []Frame{{b, "EHZ", now, 1, true, []int32{30, 40}}})
	if _, err = archive.stage(context.Background(), "test", segment, now.Unix()); err != nil {
		t.Fatal(err)
	}
	var count int
	if err = db.QueryRow("SELECT COUNT(*) FROM wave_hours").Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 2 {
		t.Fatalf("distinct network/group streams produced %d hour record(s), want 2", count)
	}
}
func TestRecoveryRepairsSameSizeSACCorruption(t *testing.T) {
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
	start := time.Now().UTC().Truncate(time.Hour).Add(-3 * time.Hour)
	now := start.Add(2 * time.Hour)
	segment := newSegment()
	a := Station{"0", "0", "191B000A"}
	segment.add(a, now, []Frame{{a, "EHZ", start, 1, true, []int32{10, 20}}})
	ctx := context.Background()
	if _, err = archive.stage(ctx, "test", segment, now.Unix()); err != nil {
		t.Fatal(err)
	}
	if err = archive.exportDue(ctx, now, 0, 0, 32); err != nil {
		t.Fatal(err)
	}
	var path string
	if err = db.QueryRow("SELECT relative FROM wave_hours").Scan(&path); err != nil {
		t.Fatal(err)
	}
	path = filepath.Join(dir, filepath.FromSlash(path))
	original, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	damaged := append([]byte(nil), original...)
	damaged[632] ^= 1
	if err = os.WriteFile(path, damaged, 0600); err != nil {
		t.Fatal(err)
	}
	archive, err = NewArchive(db, "field", dir)
	if err != nil {
		t.Fatal(err)
	}
	if err = archive.recoverIncomplete(ctx, now); err != nil {
		t.Fatal(err)
	}
	if err = archive.exportDue(ctx, now, 0, 0, 32); err != nil {
		t.Fatal(err)
	}
	actual, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if actual[632] != original[632] {
		t.Fatal("same-size SAC damage persisted after recovery")
	}
}
