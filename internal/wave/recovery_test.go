package wave

import (
	"bytes"
	"encoding/hex"
	"errors"
	"hash/crc32"
	"math"
	"os"
	"path"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
)

func requireRecoveryOK(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func TestRecoverInterruptedSACAppend(t *testing.T) {
	root, err := os.OpenRoot(t.TempDir())
	requireRecoveryOK(t, err)
	defer root.Close()
	hour := time.Now().UTC().Truncate(time.Hour)
	grid := sac.Grid{Station: "A", Channel: "EHZ", Hour: hour, Rate: 1}
	header := sac.GridHeader(grid, 1)
	data := header[:]
	for _, v := range []float32{5, 7, 0, float32(math.NaN()), 9} {
		data = little.AppendUint32(data, math.Float32bits(v))
	}
	// A partial float after the last complete sample must not become data.
	requireRecoveryOK(t, root.WriteFile("trace", append(data, 1, 2), 0600))
	for range 2 {
		var gaps int
		facts, err := completeDirectFile(t.Context(), root, "trace", grid, nil, func(start, end int) { gaps += end - start })
		requireRecoveryOK(t, err)
		f, err := root.Open("trace")
		requireRecoveryOK(t, err)
		_, values, err := sac.ReadGrid(f, facts.size, 3600)
		f.Close()
		requireRecoveryOK(t, err)
		if gaps != 3596 || facts.missing != gaps || values[1] != 7 || values[2] != 0 || !math.IsNaN(float64(values[3])) || values[4] != 9 || !math.IsNaN(float64(values[5])) {
			t.Fatalf("recovered %v, reported %d, notified %d", values[:6], facts.missing, gaps)
		}
	}
}

func TestArchiveRollbackOwnership(t *testing.T) {
	ctx := t.Context()
	dir, dest := t.TempDir(), t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	requireRecoveryOK(t, err)
	defer db.Close()
	a, err := NewArchive(db, "field", dir)
	requireRecoveryOK(t, err)
	c := &Collector{archive: a}
	hour := time.Now().UTC().Truncate(time.Hour).Add(-6 * time.Hour)
	s := Station{"GU", "00", "B0061"}
	requireRecoveryOK(t, c.SaveJOPENS(ctx, []Frame{{s, "EHZ", hour, 1, true, []int32{17}}}))
	requireRecoveryOK(t, a.finalizeClosed(ctx, time.Now()))
	var x archiveTransfer
	requireRecoveryOK(t, db.QueryRow("SELECT f.id,d.relative,f.relative,d.rowid,d.hour,f.size,f.received"+archiveCandidates, "field", hour.Unix()).Scan(&x.id, &x.base, &x.relative, &x.rowID, &x.hour, &x.size, &x.received))
	local, err := os.OpenRoot(dir)
	requireRecoveryOK(t, err)
	defer local.Close()
	target, err := os.OpenRoot(dest)
	requireRecoveryOK(t, err)
	defer target.Close()
	requireRecoveryOK(t, a.checkArchiveRoot(ctx, target, dest))
	data, err := local.ReadFile(x.relative)
	requireRecoveryOK(t, err)
	requireRecoveryOK(t, target.MkdirAll(path.Dir(x.relative), 0750))
	_, err = db.Exec("UPDATE files SET received=received+1")
	requireRecoveryOK(t, err)
	for _, reuse := range []bool{false, true} {
		if reuse {
			requireRecoveryOK(t, target.WriteFile(x.relative, data, 0644))
		}
		moved, err := a.archiveTrace(ctx, local, target, "disk", dest, x, 1<<20)
		if err != nil || moved {
			t.Fatal(moved, err)
		}
		got, err := target.ReadFile(x.relative)
		if reuse && (err != nil || !bytes.Equal(got, data)) || !reuse && !errors.Is(err, os.ErrNotExist) {
			t.Fatalf("reuse=%v, remaining bytes=%d err=%v", reuse, len(got), err)
		}
	}
	// Race a valid transfer against a late arrival. Either serialization
	// must leave both samples at the local path after the writer completes.
	requireRecoveryOK(t, target.Remove(x.relative))
	x.received++
	done := make(chan error, 1)
	go func() { _, e := a.archiveTrace(ctx, local, target, "disk", dest, x, 1<<20); done <- e }()
	writeErr := c.SaveJOPENS(ctx, []Frame{{s, "EHZ", hour.Add(time.Second), 1, true, []int32{23}}})
	requireRecoveryOK(t, <-done)
	requireRecoveryOK(t, writeErr)
	f, err := local.Open(x.relative)
	requireRecoveryOK(t, err)
	defer f.Close()
	_, v, err := sac.ReadGrid(f, x.size, 3600)
	requireRecoveryOK(t, err)
	if v[0] != 17 || v[1] != 23 {
		t.Fatal(v[:2])
	}
}

func TestLegacyRawMigrationAndReplay(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	requireRecoveryOK(t, err)
	defer db.Close()
	_, err = NewArchive(db, "field", dir)
	requireRecoveryOK(t, err)
	root, err := os.OpenRoot(dir)
	requireRecoveryOK(t, err)
	defer root.Close()
	const name = ".wave-stage/field/ab/abcd.bin"
	const topic = "AA/F00A/180101AB/U"
	station, _ := Address(topic)
	start := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	record := func(stamp time.Time) []byte {
		payload := raw24Packet(stamp)
		payload[16] = 3
		payload[3] -= 2
		body, err := hex.DecodeString(rawDigest(station, payload))
		requireRecoveryOK(t, err)
		body = little.AppendUint64(body, uint64(stamp.UnixNano()))
		body = little.AppendUint16(body, uint16(len(topic)))
		body = little.AppendUint32(body, uint32(len(payload)))
		body = append(body, topic...)
		body = append(body, payload...)
		header := little.AppendUint32(nil, uint32(len(body)))
		return append(little.AppendUint32(header, crc32.Checksum(body, castagnoli)), body...)
	}
	packed := append([]byte("prefix"), record(start)...)
	packed = append(packed, record(start.Add(time.Second))...)
	requireRecoveryOK(t, root.MkdirAll(path.Dir(name), 0750))
	packed[len(packed)-1] ^= 1
	requireRecoveryOK(t, root.WriteFile(name, packed, 0600))
	_, err = db.Exec(`INSERT INTO wave_raw_pending VALUES('field','segment:abcd','',X'',0,6,2,?)`, name)
	requireRecoveryOK(t, err)
	check := func(external, inline int) {
		t.Helper()
		var a, b int
		requireRecoveryOK(t, db.QueryRow("SELECT count(*) FILTER(WHERE payload_file<>''), count(*) FILTER(WHERE payload_file='') FROM wave_raw_pending").Scan(&a, &b))
		if a != external || b != inline {
			t.Fatalf("external=%d inline=%d", a, b)
		}
	}
	_, err = NewArchive(db, "field", dir)
	requireRecoveryOK(t, err)
	check(1, 0)
	packed[len(packed)-1] ^= 1
	requireRecoveryOK(t, root.WriteFile(name, packed, 0600))
	_, err = db.Exec(`CREATE TRIGGER interrupt_import BEFORE DELETE ON wave_raw_pending BEGIN SELECT RAISE(ABORT,'test rollback'); END`)
	requireRecoveryOK(t, err)
	if _, err := NewArchive(db, "field", dir); err == nil {
		t.Fatal("missing transaction error")
	}
	check(1, 0)
	_, err = db.Exec("DROP TRIGGER interrupt_import")
	requireRecoveryOK(t, err)
	for range 2 {
		_, err = NewArchive(db, "field", dir)
		requireRecoveryOK(t, err)
		check(0, 2)
	}
	c, err := NewCollector(db, "field", dir, "collector", "blocked", nil, time.Hour, time.Minute, 1<<20)
	requireRecoveryOK(t, err)
	_, err = c.replayDeferredRaw(t.Context(), root, 0)
	requireRecoveryOK(t, err)
	check(0, 0)
	var traces int
	requireRecoveryOK(t, db.QueryRow("SELECT count(*) FROM wave_direct_hours").Scan(&traces))
	if traces != 2 {
		t.Fatal(traces)
	}
	if original, err := root.ReadFile(name); err != nil || !bytes.Equal(original, packed) {
		t.Fatal("staging file changed", err)
	}
}
