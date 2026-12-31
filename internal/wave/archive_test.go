package wave

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/sac"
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

func TestArchiveHoursKeepFilesTogether(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	c, err := NewCollector(db, "field", dir, nil, time.Hour, time.Minute, 1<<20)
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	roots := []string{"a", "b"}
	day := time.Date(2020, 1, 1, 0, 0, 0, 0, sac.China)
	add := func(name string, h int) {
		t.Helper()
		_, err := db.Exec("INSERT INTO files(id,project,source,relative,size) VALUES(?,'field','mqtt-direct',?,10)", name, name)
		if err != nil {
			t.Fatal(err)
		}
		_, err = db.Exec("INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized,archive_relative) VALUES('field',?,'AA','EHZ',1,'01','01',?,1,?)", day.Add(time.Duration(h)*time.Hour).Unix(), name, name)
		if err != nil {
			t.Fatal(err)
		}
	}
	add("start", 0)
	add("end", 0)
	add("next", 1)
	add("next-end", 1)
	offline := errors.New("offline")
	if err := c.PlanArchiveHours(ctx, roots, func(i int) (uint64, error) {
		if i != 0 {
			t.Fatal("skipped offline disk")
		}
		return 0, offline
	}); !errors.Is(err, offline) {
		t.Fatal(err)
	}
	if err := c.PlanArchiveHours(ctx, roots, func(i int) (uint64, error) { return 30, nil }); err != nil {
		t.Fatal(err)
	}
	check := func(a, b int64) {
		t.Helper()
		counts, err := ArchiveBacklogs(ctx, db, "field", time.Hour, roots)
		if err != nil || counts[0].Files != a || counts[1].Files != b {
			t.Fatalf("got %+v, %v", counts, err)
		}
	}
	check(2, 2)
	for h, want := range []string{"a", "b"} {
		var root string
		if err := db.QueryRow("SELECT target_root FROM sac_archive_hours WHERE project=? AND hour=?", "field", day.Add(time.Duration(h)*time.Hour).Unix()).Scan(&root); err != nil || root != want {
			t.Fatalf("hour %d: got %q, want %q, err=%v", h, root, want, err)
		}
	}
	add("late", 0)
	add("third", 2)
	if err := c.PlanArchiveHours(ctx, roots, func(i int) (uint64, error) {
		if i != 1 {
			t.Fatal("returned to first disk")
		}
		return 30, nil
	}); err != nil {
		t.Fatal(err)
	}
	check(3, 3)
	add("fourth", 3)
	var fullProbes []int
	if err := c.PlanArchiveHours(ctx, roots, func(i int) (uint64, error) {
		fullProbes = append(fullProbes, i)
		return 35, nil
	}); !errors.Is(err, ErrArchiveSpace) {
		t.Fatal(err)
	}
	if len(fullProbes) != 2 || fullProbes[0] != 1 || fullProbes[1] != 0 {
		t.Fatalf("expected one pass from the second disk, got %v", fullProbes)
	}
	var count int
	if err := db.QueryRow("SELECT COUNT(*) FROM sac_archive_hours").Scan(&count); err != nil || count != 3 {
		t.Fatalf("assigned %d hours: %v", count, err)
	}
	roots = append(roots, "c")
	if err := c.PlanArchiveHours(ctx, roots, func(i int) (uint64, error) {
		return []uint64{100, 39, 10}[i], nil
	}); err != nil {
		t.Fatal(err)
	}
	counts, err := ArchiveBacklogs(ctx, db, "field", time.Hour, roots)
	if err != nil || counts[2].Files != 1 {
		t.Fatalf("third disk: %+v %v", counts, err)
	}
	// Freeing space on the first disk does not interrupt writes to the third.
	add("fifth", 4)
	add("sixth", 5)
	var probes []int
	if err := c.PlanArchiveHours(ctx, roots, func(i int) (uint64, error) {
		probes = append(probes, i)
		return []uint64{40, 100, 20}[i], nil
	}); err != nil {
		t.Fatal(err)
	}
	if len(probes) != 2 || probes[0] != 2 || probes[1] != 0 {
		t.Fatalf("expected third then first, probed %v", probes)
	}
	for h, want := range map[int]string{4: "c", 5: "a"} {
		var root string
		if err := db.QueryRow("SELECT target_root FROM sac_archive_hours WHERE project=? AND hour=?", "field", day.Add(time.Duration(h)*time.Hour).Unix()).Scan(&root); err != nil || root != want {
			t.Fatalf("hour %d: got %q, want %q, err=%v", h, root, want, err)
		}
	}
}
