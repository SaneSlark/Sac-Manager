package state

import (
	"context"
	"database/sql"
	"errors"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

func Open(path, schema string) (*sql.DB, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
		return nil, err
	}
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if _, err = db.Exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;" + schema); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

func OpenReader(path string) (*sql.DB, error) {
	return openURI(path, "mode=ro&_pragma=busy_timeout(5000)", 4)
}

// OpenCheckpointer moves automatic checkpoint I/O off the ingest connection.
func OpenCheckpointer(path string, writer *sql.DB) (*sql.DB, error) {
	checkpoint, err := openURI(path, "mode=rw&_pragma=busy_timeout(0)&_pragma=synchronous(FULL)", 1)
	if err != nil {
		return nil, err
	}
	if _, err = writer.Exec(`PRAGMA wal_autocheckpoint=0`); err != nil {
		checkpoint.Close()
		return nil, err
	}
	return checkpoint, nil
}

func Checkpoint(ctx context.Context, db *sql.DB) (int, int, error) {
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	var busy, frames, flushed int
	err := db.QueryRowContext(ctx, `PRAGMA wal_checkpoint(PASSIVE)`).Scan(&busy, &frames, &flushed)
	return frames, flushed, err
}

var ErrCheckpointBusy = errors.New("SQLite WAL checkpoint is waiting for readers")

// ReclaimWAL reserves the application writer for one truncate attempt.
// A reader holding an old snapshot leaves the writer available until the next attempt.
func ReclaimWAL(ctx context.Context, writer, checkpoint *sql.DB) error {
	gate, err := writer.Conn(ctx)
	if err != nil {
		return err
	}
	defer gate.Close()

	var busy, frames, flushed int
	if err := checkpoint.QueryRowContext(ctx, `PRAGMA wal_checkpoint(TRUNCATE)`).Scan(&busy, &frames, &flushed); err != nil {
		return err
	}
	if busy != 0 {
		return ErrCheckpointBusy
	}
	return nil
}

func openURI(path, options string, connections int) (*sql.DB, error) {
	absolute, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}
	slash := filepath.ToSlash(absolute)
	if !strings.HasPrefix(slash, "/") {
		slash = "/" + slash
	}
	dsn := url.URL{Scheme: "file", Path: slash, RawQuery: options}
	db, err := sql.Open("sqlite", dsn.String())
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(connections)
	if err := db.Ping(); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}
