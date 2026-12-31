package wave

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
)

func TestJOPENSNamesAndBackfill(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	a, err := NewArchive(db, "field", dir)
	if err != nil {
		t.Fatal(err)
	}
	c := &Collector{archive: a}
	ctx := t.Context()
	hour := time.Date(2026, 12, 12, 4, 0, 0, 0, time.UTC)
	station := Station{"GU", "00", "B0061"}
	key := Key{hour.Unix(), "jopens/" + station.identity(), "EHZ", 1}
	name := archiveName(key)
	if name != "2026-12-12/12/20261212.120000_B0061_EHZ_1Hz_3600.sac" {
		t.Fatalf("name: got %#v, want %#v", name, "2026-12-12/12/20261212.120000_B0061_EHZ_1Hz_3600.sac")
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	write := func(offset int, value int32) {
		t.Helper()
		if err := c.SaveJOPENS(ctx, []Frame{{station, "EHZ", hour.Add(time.Duration(offset) * time.Second), 1, true, []int32{value}}}); err != nil {
			t.Fatal(err)
		}
	}
	checkCount := func(want int64) {
		t.Helper()
		counts, err := c.JOPENSFileCounts(ctx)
		if err != nil {
			t.Fatal(err)
		}
		if actual := counts["GU.B0061.00.EHZ"]; actual != want {
			t.Fatalf("%s: got %#v, want %#v", "counts[\"GU.B0061.00.EHZ\"]", actual, want)
		}
	}
	write(0, 17)
	checkCount(0)
	write(1, 21)
	ids := []string{"GU.B0061.00.EHZ", "GU.B0061.00.EHZ", "GU.B0062.00.EHZ"}
	pending, e := c.JOPENSHour(ctx, hour.Unix(), ids)
	if e != nil || pending.Selected != 2 || pending.Pending != 1 || len(pending.Absent) != 1 || pending.Complete != 0 || pending.Expected != 0 {
		t.Fatal(pending, e)
	}
	if err = a.finalizeClosed(ctx, hour.Add(2*time.Hour)); err != nil {
		t.Fatal(err)
	}
	checkCount(1)
	write(2, 33)
	checkCount(0)
	if err = a.finalizeClosed(ctx, hour.Add(3*time.Hour)); err != nil {
		t.Fatal(err)
	}
	result, e := c.JOPENSHour(ctx, hour.Unix(), ids)
	if e != nil || result.Missing != 3597 || result.Expected != 3600 || len(result.Partial) != 1 || result.Partial[0] != ids[0] || result.Pending != 0 {
		t.Fatal(result, e)
	}
	var indexed, id string
	if err = db.QueryRow("SELECT relative,id FROM files").Scan(&indexed, &id); err != nil {
		t.Fatal(err)
	}
	if indexed != directNameWithMissing(name, 3597) {
		t.Fatalf("indexed: got %#v, want %#v", indexed, directNameWithMissing(name, 3597))
	}
	if id != a.directPathID(directBase(key)) {
		t.Fatalf("id: got %#v, want %#v", id, a.directPathID(directBase(key)))
	}
	f, err := root.Open(indexed)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	h, values, err := sac.ReadGrid(f, 632+3600*4, 3600)
	if err != nil {
		t.Fatal(err)
	}
	if h.Station != "B0061" || values[0] != 17 || values[1] != 21 || values[2] != 33 {
		t.Fatal("lost samples", h, err)
	}
	checkCount(1)
	other := station
	other.Group = "01"
	if c.SaveJOPENS(ctx, []Frame{{other, "EHZ", hour, 1, true, []int32{99}}}) == nil {
		t.Fatal("conflicting location reused JOPENS file")
	}
	if _, err = db.Exec("DELETE FROM files WHERE id=?", id); err != nil {
		t.Fatal(err)
	}
	checkCount(0)
	missingFile, err := c.JOPENSHour(ctx, hour.Unix(), ids[:1])
	if err != nil {
		t.Fatal(err)
	}
	if len(missingFile.Absent) != 1 || missingFile.Expected != 0 {
		t.Fatal("removed file still verified", missingFile, err)
	}
}

func TestJOPENSContinuousWriteAndCompleteArchive(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "test.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	c, err := NewCollector(db, "field", dir, nil, 720*time.Hour, time.Minute, 1<<20)
	if err != nil {
		t.Fatal(err)
	}
	c.SetArchiveWindow(time.Hour)
	if c.maxPast != 720*time.Hour {
		t.Fatal("coupled MQTT window")
	}
	ctx := t.Context()
	hour := time.Now().UTC().Truncate(time.Hour).Add(-8 * time.Hour)
	station := Station{"GU", "00", "B3001"}
	write := func(rate int, values []int32) WriteReport {
		t.Helper()
		var r WriteReport
		if err := c.SaveJOPENS(WithWriteReport(ctx, &r), []Frame{{station, "EHE", hour, rate, true, values}}); err != nil {
			t.Fatal(err)
		}
		return r
	}
	if r := write(4000, []int32{1, 2}); r.Added != 2 {
		t.Fatal(r)
	}
	if r := write(4000, []int32{1, 7, 3}); r.Conflicts != 1 || r.Duplicates != 1 || r.Added != 1 {
		t.Fatal(r)
	}
	key := Key{hour.Unix(), "jopens/" + station.identity(), "EHE", 4000}
	original := filepath.Join(dir, archiveName(key))
	before, err := os.ReadFile(original)
	if err != nil {
		t.Fatal(err)
	}
	c.archive, err = NewArchive(db, "field", dir)
	if err != nil {
		t.Fatal(err)
	}
	if r := write(4000, []int32{5, 6, 7, 8}); r.Conflicts != 3 || r.Added != 1 {
		t.Fatal(r)
	}
	after, err := os.ReadFile(original)
	if err != nil {
		t.Fatal(err)
	}
	if len(after) != len(before)+4 || !bytes.Equal(before[632:], after[632:len(before)]) {
		t.Fatal("original modified", err)
	}
	// Use another hour to exercise verified complete NAS skip without
	// finalizing a 57 MB high-rate test file.
	hour = hour.Add(-time.Hour)
	write(1, make([]int32, 3600))
	if err := c.archive.finalizeClosed(ctx, hour.Add(90*time.Minute)); err != nil {
		t.Fatal(err)
	}
	complete, e := c.JOPENSHour(ctx, hour.Unix(), []string{"GU.B3001.00.EHE"})
	if e != nil || complete.Complete != 1 || complete.Expected != 3600 || complete.Missing != 0 {
		t.Fatal(complete, e)
	}
	dest := t.TempDir()
	n, _, err := c.ArchiveTo(ctx, "nas", dest, false, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatalf("n: got %#v, want %#v", n, 1)
	}
	counts, e := c.JOPENSFileCounts(ctx)
	if e != nil || counts["GU.B3001.00.EHE"] != 1 {
		t.Fatal(counts, e)
	}
	complete, e = c.JOPENSHour(ctx, hour.Unix(), []string{"GU.B3001.00.EHE"})
	if e != nil || complete.Complete != 1 {
		t.Fatal("valid archive missing", complete, e)
	}
	if r := write(1, []int32{5}); r.Skipped != 1 || r.Added != 0 {
		t.Fatal(r)
	}
	var count int
	if err = db.QueryRow("SELECT COUNT(*) FROM sac_archive_moves WHERE local_removed=1").Scan(&count); err != nil || count != 1 {
		t.Fatal(count, err)
	}
	if _, err := db.Exec("DELETE FROM sac_archive_moves"); err != nil {
		t.Fatal(err)
	}
	complete, e = c.JOPENSHour(ctx, hour.Unix(), []string{"GU.B3001.00.EHE"})
	if e != nil || complete.Complete != 0 || len(complete.Absent) != 1 {
		t.Fatal("orphan archive verified", complete, e)
	}
}
