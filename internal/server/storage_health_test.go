package server

import (
	"database/sql"
	"errors"
	"fmt"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"syscall"
	"testing"
	"testing/fstest"
	"time"

	"sacmanager/internal/config"
)

type simulatedSQLiteError int

func (e simulatedSQLiteError) Code() int     { return int(e) }
func (e simulatedSQLiteError) Error() string { return fmt.Sprintf("disk I/O error (%d)", e) }

func TestStorageFailure(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if _, err = db.Exec("CREATE TABLE t (b BLOB); PRAGMA max_page_count=2"); err != nil {
		t.Fatal(err)
	}
	_, full := db.Exec("INSERT INTO t VALUES (zeroblob(65536))")
	for _, tc := range []struct{ err, want error }{
		{full, errNoSpace},
		{&os.PathError{Op: "write", Path: "a.sac", Err: syscall.ENOSPC}, errNoSpace},
		{simulatedSQLiteError(4874), errSharedMemory},
	} {
		got := storageFailure(fmt.Errorf("worker: %w", tc.err))
		if !errors.Is(got, errBufferPaused) || !errors.Is(got, tc.want) || !errors.Is(got, tc.err) {
			t.Fatalf("unexpected classification: %v", got)
		}
	}
	for _, err := range []error{nil, os.ErrPermission, simulatedSQLiteError(10), errors.New("disk I/O error (4874)")} {
		if storageFailure(err) != err {
			t.Fatal("misclassified error", err)
		}
	}
}

func TestLowSpaceKeepsServiceRunning(t *testing.T) {
	cfg, _, err := config.Initialize(filepath.Join(t.TempDir(), "configs", "server.yaml"), false)
	if err != nil {
		t.Fatal(err)
	}
	var free atomic.Uint64
	free.Store(1 << 30)
	ctl := &controller{cfg: cfg, web: fstest.MapFS{}, spaceProbe: func(path string) (uint64, uint64, error) {
		if path == cfg.Storage {
			return 100 << 30, free.Load(), nil
		}
		return 100 << 30, 50 << 30, nil
	}}
	if err := ctl.start(cfg); err != nil {
		t.Fatal(err)
	}
	defer ctl.stop()
	s := ctl.current.server
	assertRunning := func(paused bool) {
		t.Helper()
		deadline := time.Now().Add(8 * time.Second)
		for (s.ingestPause.Load() != nil) != paused && time.Now().Before(deadline) {
			time.Sleep(20 * time.Millisecond)
		}
		w := httptest.NewRecorder()
		ctl.ServeHTTP(w, httptest.NewRequest("GET", "/healthz", nil))
		if w.Code != 200 || strings.Contains(w.Body.String(), "ingest_paused") != paused || s.paused != nil || s.archives == nil || s.reader.Ping() != nil {
			t.Fatalf("unexpected storage protection state: %s", w.Body)
		}
	}
	assertRunning(true)
	free.Store(2200 << 20)
	if s.ingestSpace(ctl.spaceProbe) == "" {
		t.Fatal("resumed before recovery threshold")
	}
	free.Store(3 << 30)
	assertRunning(false)
	free.Store(0)
	assertRunning(true)
}
