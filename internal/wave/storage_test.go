package wave

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
)

func TestMovedSACRehydratesForLateSamples(t *testing.T) {
	ctx := context.Background()
	buffer, destination := t.TempDir(), t.TempDir()
	db, err := state.Open(filepath.Join(buffer, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", buffer, "collector", "", nil, time.Hour, time.Minute, 1<<30)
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
	if moved, err := collector.ArchiveTo(ctx, "test", "target", destination, 0, 1, 1<<20); moved != 1 || err != nil {
		t.Fatalf("moved %d: %v", moved, err)
	}
	name := directNameWithMissing(archiveName(key), 3599)
	if _, err := root.Stat(name); !os.IsNotExist(err) {
		t.Fatalf("local archive remained: %v", err)
	}
	if _, err := archive.reconcileDirectFiles(ctx, root, now); err != nil {
		t.Fatal(err)
	}
	var indexed int
	if err := db.QueryRow("SELECT COUNT(*) FROM files WHERE id=?", archive.directPathID(archiveName(key))).Scan(&indexed); err != nil || indexed != 1 {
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
	if err != nil || samples[0] != 17 || samples[1] != 23 {
		t.Fatalf("failed to preserve original and late samples: %v", err)
	}
	var archived int
	if err := db.QueryRow("SELECT COUNT(*) FROM sac_archive_moves").Scan(&archived); err != nil || archived != 0 {
		t.Fatalf("old archive pointer not cleared: count=%d err=%v", archived, err)
	}
}
