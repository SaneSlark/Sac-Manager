package state

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestSQLiteIncludesWALResetFix(t *testing.T) {
	db, err := Open(filepath.Join(t.TempDir(), "manager.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	var version string
	if err := db.QueryRow(`SELECT sqlite_version()`).Scan(&version); err != nil {
		t.Fatal(err)
	}
	var major, minor, patch int
	if _, err := fmt.Sscanf(version, "%d.%d.%d", &major, &minor, &patch); err != nil {
		t.Fatalf("invalid SQLite version %q: %v", version, err)
	}
	if major < 3 || (major == 3 && (minor < 51 || (minor == 51 && patch < 3))) {
		t.Fatalf("SQLite %s predates the WAL reset fix in 3.51.3", version)
	}
}

func TestReclaimWALReleasesWriterWhileReaderKeepsSnapshot(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	path := filepath.Join(t.TempDir(), "manager.db")
	writer, err := Open(path, `CREATE TABLE entries (data BLOB)`)
	if err != nil {
		t.Fatal(err)
	}
	defer writer.Close()
	checkpoint, err := OpenCheckpointer(path, writer)
	if err != nil {
		t.Fatal(err)
	}
	defer checkpoint.Close()
	reader, err := OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer reader.Close()
	if _, err := writer.Exec(`INSERT INTO entries VALUES(zeroblob(12000))`); err != nil {
		t.Fatal(err)
	}
	readTx, err := reader.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer readTx.Rollback()
	var n int
	if err := readTx.QueryRow(`SELECT count(*) FROM entries`).Scan(&n); err != nil || n != 1 {
		t.Fatalf("reader snapshot: count=%d, error=%v", n, err)
	}
	if _, err := writer.Exec(`INSERT INTO entries VALUES(zeroblob(12000))`); err != nil {
		t.Fatal(err)
	}
	if err := ReclaimWAL(ctx, writer, checkpoint); !errors.Is(err, ErrCheckpointBusy) {
		t.Fatalf("checkpoint with an active reader: %v", err)
	}
	writeCtx, stop := context.WithTimeout(ctx, time.Second)
	defer stop()
	if _, err := writer.ExecContext(writeCtx, `INSERT INTO entries VALUES(zeroblob(12000))`); err != nil {
		t.Fatalf("writer could not continue with a held reader snapshot: %v", err)
	}
	if err := readTx.Rollback(); err != nil {
		t.Fatal(err)
	}
	if err := ReclaimWAL(ctx, writer, checkpoint); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(path + "-wal")
	if err != nil {
		t.Fatal(err)
	}
	if info.Size() != 0 {
		t.Fatalf("WAL was not truncated: %v, error=%v", info, err)
	}
}
