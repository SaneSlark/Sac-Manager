package wave

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/state"
)

func TestSameDeviceNumberAcrossNetworksCreatesSeparateHours(t *testing.T) {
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
	archive, err := NewArchive(db, "field", storage)
	if err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(storage)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	now := time.Now().UTC().Truncate(time.Hour).Add(-2 * time.Hour)
	segment := newSegment()
	a := Station{"0", "0", "191B000A"}
	b := Station{"F0", "F0", "191B000A"}
	segment.add(a, now, []Frame{{a, "EHZ", now, 1, true, []int32{10, 20}}})
	segment.add(b, now, []Frame{{b, "EHZ", now, 1, true, []int32{30, 40}}})
	if err := archive.applyDirect(context.Background(), root, segment); err != nil {
		t.Fatal(err)
	}
	var count int
	if err := db.QueryRow("SELECT COUNT(*) FROM wave_hours").Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 2 {
		t.Fatalf("distinct network/group streams produced %d hour record(s), want 2", count)
	}
}
