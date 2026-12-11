package server

import (
	"bytes"
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"testing/fstest"
	"time"

	"sacmanager/internal/config"
	"sacmanager/internal/sac"
	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func TestMultipleArchiveTargetsBufferAndReadFiles(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	local := filepath.Join(dir, "buffer")
	offline := filepath.Join(dir, "nas-a")
	online := filepath.Join(dir, "nas-b")
	for _, location := range []string{local, online} {
		if err := os.Mkdir(location, 0750); err != nil {
			t.Fatal(err)
		}
	}
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	catalog, err := openFileCatalog(filepath.Join(dir, "manager.db.bolt"))
	if err != nil {
		t.Fatal(err)
	}
	defer catalog.close()
	if err := initFileCatalogQueue(db); err != nil {
		t.Fatal(err)
	}
	collector, err := wave.NewCollector(db, "field", local, "collector", "", nil, time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	defer collector.Close()
	old := time.Now().Add(-5 * time.Hour).UTC().Truncate(time.Hour)
	recent := time.Now().Add(-time.Hour).UTC().Truncate(time.Hour)
	head := sac.GridHeader(sac.Grid{Rate: 1, Hour: old, Station: "AA", Channel: "EHZ"}, 2)
	payload := append(head[:], make([]byte, 8)...)
	ids := make([]string, 3)
	for i, stamp := range []time.Time{old, old, recent} {
		ids[i] = fmt.Sprintf("%064x", i+1)
		name := fmt.Sprintf("archive-%d.sac", i)
		if err := os.WriteFile(filepath.Join(local, name), payload, 0640); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO files(id,project,source,name,relative,station,channel,start,delta,points,size,sha,received)
			VALUES(?,'field','mqtt-direct',?,?,'AA','EHZ',?,1,2,?,'',?)
		`, ids[i], name, name, stamp.Format(time.RFC3339), len(payload), stamp.Unix()); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized,archive_relative)
			VALUES('field',?,'AA','EHZ',1,'01','01',?,1,?)`, stamp.Unix(), name, name); err != nil {
			t.Fatal(err)
		}
	}
	s := &Server{
		cfg: config.Server{ID: "test", Storage: local, Admin: config.AdminAuth{Username: "admin", Password: "test"},
			Direct:         &config.Direct{Project: "field", MaxPast: time.Hour},
			ArchiveTargets: []config.ArchiveTarget{{ID: "a", Path: offline}, {ID: "b", Path: online}}},
		db: db, catalog: catalog,
	}
	handler := s.router(nil, fstest.MapFS{})
	get := func(path string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.SetBasicAuth("admin", "test")
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, req)
		return res
	}
	checkLocal := func(index int, want bool) {
		t.Helper()
		_, err := os.Stat(filepath.Join(local, fmt.Sprintf("archive-%d.sac", index)))
		if want && err != nil || !want && !os.IsNotExist(err) {
			t.Fatalf("file %d local=%v, want %v (err=%v)", index, err == nil, want, err)
		}
	}
	checkDownload := func(index int) {
		t.Helper()
		res := get("/api/files/" + ids[index] + "/download")
		if res.Code != http.StatusOK || !bytes.Equal(res.Body.Bytes(), payload) {
			t.Fatalf("download %d status=%d bytes=%d", index, res.Code, res.Body.Len())
		}
	}
	if err := s.syncFileCatalog(ctx); err != nil {
		t.Fatal(err)
	}
	if moved, err := collector.ArchiveTo(ctx, "test", "a", offline, 0, 2, 1<<20); moved != 0 || err == nil {
		t.Fatalf("offline target moved=%d err=%v", moved, err)
	}
	checkLocal(1, true)
	if moved, err := collector.ArchiveTo(ctx, "test", "b", online, 1, 2, 1<<20); moved != 1 || err != nil {
		t.Fatalf("healthy target moved=%d err=%v", moved, err)
	}
	checkLocal(0, false)
	checkLocal(2, true)
	checkDownload(0)
	checkDownload(1)
	if err := s.loadArchiveCounts(ctx); err != nil {
		t.Fatal(err)
	}
	status := s.archiveTargets()
	if !status[0].CountsReady || status[0].Files != 1 || status[1].Archived != 1 {
		t.Fatalf("unexpected archive backlog: %+v", status)
	}
	if err := os.Mkdir(offline, 0750); err != nil {
		t.Fatal(err)
	}
	if moved, err := collector.ArchiveTo(ctx, "test", "a", offline, 0, 2, uint64(len(payload)-1)); moved != 0 || err == nil {
		t.Fatalf("capacity-limited target moved=%d err=%v", moved, err)
	}
	checkLocal(1, true)
	if moved, err := collector.ArchiveTo(ctx, "test", "a", offline, 0, 2, 1<<20); moved != 1 || err != nil {
		t.Fatalf("recovered target moved=%d err=%v", moved, err)
	}
	checkLocal(1, false)
	checkDownload(1)
	if err := os.Remove(filepath.Join(online, ".sac-archive-volume")); err != nil {
		t.Fatal(err)
	}
	if _, err := collector.ArchiveTo(ctx, "test", "b", online, 1, 2, 1<<20); err == nil {
		t.Fatal("target worker accepted a missing volume marker")
	}
}
