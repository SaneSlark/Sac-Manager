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

func TestDirectMetadataRefreshAndRelocation(t *testing.T) {
	c, db, _ := openQoS0TestCollector(t, t.TempDir())
	a := c.archive
	key := Key{Hour: 1800000000, Node: "00000001", Channel: "U", Rate: 100}
	data := newSegment()
	g := &batch{Station: Station{Node: key.Node}, Correction: 7}
	data.Groups[key] = g
	for _, relative := range []string{"a", "a", "b"} {
		if err := a.commitDirectMetadata(t.Context(), data, []Key{key}, map[string]string{directBase(key): relative}); err != nil {
			t.Fatal(err)
		}
		var name, network string
		var correction, flags int
		err := db.QueryRow(`SELECT h.relative,h.network,h.correction_ns,
			d.finalized+d.archived_storage+d.finalize_retry+(h.missing IS NOT NULL)
			FROM wave_hours h JOIN wave_direct_hours d USING(project,hour,node,channel,rate)`).Scan(&name, &network, &correction, &flags)
		if err != nil {
			t.Fatal(err)
		}
		if name != relative || network != g.Station.Network || correction != 7 || flags != 0 {
			t.Fatalf("refresh %q %q %d %d %v", name, network, correction, flags, err)
		}
		g.Station.Network = "XX"
		g.Correction = 2
		if _, err = db.Exec("UPDATE wave_hours SET missing=10; UPDATE wave_direct_hours SET finalized=1, archived_storage=1, finalize_retry=42"); err != nil {
			t.Fatal(err)
		}
	}
}
