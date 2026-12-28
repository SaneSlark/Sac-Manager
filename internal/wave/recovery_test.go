package wave

import (
	"bytes"
	"errors"
	"math"
	"os"
	"path"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
)

func TestRecoverInterruptedSACAppend(t *testing.T) {
	root, err := os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	hour := time.Now().UTC().Truncate(time.Hour)
	grid := sac.Grid{Station: "A", Channel: "EHZ", Hour: hour, Rate: 1}
	header := sac.GridHeader(grid, 1)
	data := header[:]
	for _, v := range []float32{5, 7, 0, float32(math.NaN()), 9} {
		data = little.AppendUint32(data, math.Float32bits(v))
	}
	// A partial float after the last complete sample must not become data.
	if err := root.WriteFile("trace", append(data, 1, 2), 0600); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		var gaps int
		facts, err := completeDirectFile(t.Context(), root, "trace", grid, nil, func(start, end int) { gaps += end - start })
		if err != nil {
			t.Fatal(err)
		}
		f, err := root.Open("trace")
		if err != nil {
			t.Fatal(err)
		}
		_, values, err := sac.ReadGrid(f, facts.size, 3600)
		f.Close()
		if err != nil {
			t.Fatal(err)
		}
		if gaps != 3596 || facts.missing != gaps || values[1] != 7 || values[2] != 0 || !math.IsNaN(float64(values[3])) || values[4] != 9 || !math.IsNaN(float64(values[5])) {
			t.Fatalf("recovered %v, reported %d, notified %d", values[:6], facts.missing, gaps)
		}
	}
}

func TestArchiveRollbackOwnership(t *testing.T) {
	ctx := t.Context()
	dir, dest := t.TempDir(), t.TempDir()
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
	hour := time.Now().UTC().Truncate(time.Hour).Add(-6 * time.Hour)
	s := Station{"GU", "00", "B0061"}
	if err := c.SaveJOPENS(ctx, []Frame{{s, "EHZ", hour, 1, true, []int32{17}}}); err != nil {
		t.Fatal(err)
	}
	if err := a.finalizeClosed(ctx, time.Now()); err != nil {
		t.Fatal(err)
	}
	var x archiveTransfer
	if err := db.QueryRow("SELECT f.id,d.relative,f.relative,d.rowid,d.hour,f.size,f.received"+archiveCandidates, "field", hour.Unix()).Scan(&x.id, &x.base, &x.relative, &x.rowID, &x.hour, &x.size, &x.received); err != nil {
		t.Fatal(err)
	}
	local, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer local.Close()
	target, err := os.OpenRoot(dest)
	if err != nil {
		t.Fatal(err)
	}
	defer target.Close()
	if err := a.checkArchiveRoot(ctx, target, dest); err != nil {
		t.Fatal(err)
	}
	data, err := local.ReadFile(x.relative)
	if err != nil {
		t.Fatal(err)
	}
	if err := target.MkdirAll(path.Dir(x.relative), 0750); err != nil {
		t.Fatal(err)
	}
	_, err = db.Exec("UPDATE files SET received=received+1")
	if err != nil {
		t.Fatal(err)
	}
	for _, reuse := range []bool{false, true} {
		if reuse {
			if err := target.WriteFile(x.relative, data, 0644); err != nil {
				t.Fatal(err)
			}
		}
		moved, err := a.archiveTrace(ctx, local, target, "disk", dest, x, 1<<20)
		if err != nil {
			t.Fatal(err)
		}
		if moved {
			t.Fatal(moved, err)
		}
		got, err := target.ReadFile(x.relative)
		if reuse && (err != nil || !bytes.Equal(got, data)) || !reuse && !errors.Is(err, os.ErrNotExist) {
			t.Fatalf("reuse=%v, remaining bytes=%d err=%v", reuse, len(got), err)
		}
	}
	// Race a valid transfer against a late arrival. Either serialization
	// must leave both samples at the local path after the writer completes.
	if err := target.Remove(x.relative); err != nil {
		t.Fatal(err)
	}
	x.received++
	done := make(chan error, 1)
	go func() { _, e := a.archiveTrace(ctx, local, target, "disk", dest, x, 1<<20); done <- e }()
	writeErr := c.SaveJOPENS(ctx, []Frame{{s, "EHZ", hour.Add(time.Second), 1, true, []int32{23}}})
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	if writeErr != nil {
		t.Fatal(writeErr)
	}
	f, err := local.Open(x.relative)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	_, v, err := sac.ReadGrid(f, x.size, 3600)
	if err != nil {
		t.Fatal(err)
	}
	if actual := v[0]; actual != 17 {
		t.Fatalf("v[0]: got %#v, want %#v", actual, 17)
	}
	if actual := v[1]; actual != 23 {
		t.Fatalf("v[1]: got %#v, want %#v", actual, 23)
	}
}
