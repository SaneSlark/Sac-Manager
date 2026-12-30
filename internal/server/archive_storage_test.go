package server

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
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

func TestArchiveTargetsApplyWithoutRestart(t *testing.T) {
	dir := t.TempDir()
	configPath := filepath.Join(dir, "server.yaml")
	if err := os.WriteFile(configPath, []byte(`id: test
database: manager.db
storage: buffer
webadmin:
  username: admin
  password: test
direct:
  project: field
  max_past: 1h
  mqtt:
    broker: tcp://127.0.0.1:1883
    username: test
    password: test
`), 0600); err != nil {
		t.Fatal(err)
	}
	cfg, err := config.LoadServer(configPath)
	if err != nil {
		t.Fatal(err)
	}
	firstPath, secondPath := filepath.Join(dir, "first"), filepath.Join(dir, "second")
	for _, loc := range []string{cfg.Storage, firstPath, secondPath} {
		if err := os.Mkdir(loc, 0750); err != nil {
			t.Fatal(err)
		}
	}
	db, err := state.Open(cfg.Database, schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	collector, err := wave.NewCollector(db, "field", cfg.Storage, nil, time.Hour, time.Minute, 1<<20)
	if err != nil {
		t.Fatal(err)
	}
	if err := initFileCatalogQueue(db); err != nil {
		t.Fatal(err)
	}
	catalog, err := openFileCatalog(cfg.Database + ".bolt")
	if err != nil {
		t.Fatal(err)
	}
	defer catalog.close()
	s := &Server{cfg: cfg, db: db, catalog: catalog, archives: newArchiveManager(cfg.ArchiveTargets)}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() { defer close(done); s.runArchives(ctx, collector) }()
	defer func() { cancel(); <-done }()
	handler := s.router(nil, fstest.MapFS{})
	request := func(method, route string, body any) *httptest.ResponseRecorder {
		t.Helper()
		data, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(method, "/api/"+route, bytes.NewReader(data))
		req.SetBasicAuth("admin", "test")
		req.Header.Set("Content-Type", "application/json")
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, req)
		if res.Code != http.StatusOK {
			t.Fatalf("%s %s returned %d: %s", method, route, res.Code, res.Body)
		}
		return res
	}
	update := func(targets []config.ArchiveTarget, buffer string, restart bool) {
		t.Helper()
		body := map[string]any{"archive_targets": targets}
		if buffer != "" {
			body["storage"] = buffer
		}
		res := request(http.MethodPut, "settings", body)
		var result map[string]bool
		if err := json.Unmarshal(res.Body.Bytes(), &result); err != nil || !result["saved"] || result["restart_required"] != restart {
			t.Fatalf("unexpected settings response %s: %v", res.Body, err)
		}
	}
	addFile := func(number int) (id, name string) {
		t.Helper()
		id = fmt.Sprintf("%064x", number)
		name = fmt.Sprintf("wave-%d.sac", number)
		stamp := time.Now().UTC().Truncate(time.Hour).Add(-6 * time.Hour)
		if err := os.WriteFile(filepath.Join(cfg.Storage, name), []byte(name), 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO files VALUES(?,'field','mqtt-direct',?,?,'AA','EHZ',?,1,2,?,'',1)`,
			id, name, name, stamp.Format(time.RFC3339), len(name)); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized,archive_relative)
			VALUES('field',?,'AA','EHZ',1,'01','01',?,1,?)`, stamp.Unix(), name, name); err != nil {
			t.Fatal(err)
		}
		if err := s.syncFileCatalog(ctx); err != nil {
			t.Fatal(err)
		}
		return id, name
	}
	wait := func(message string, check func() bool) {
		t.Helper()
		deadline := time.Now().Add(12 * time.Second)
		for !check() {
			if time.Now().After(deadline) {
				t.Fatal(message)
			}
			time.Sleep(10 * time.Millisecond)
		}
	}
	checkMoved := func(id, root string) bool {
		var target string
		err := db.QueryRow(`SELECT target_root FROM sac_archive_moves WHERE file_id=? AND local_removed=1`, id).Scan(&target)
		return err == nil && target == root
	}
	first, firstName := addFile(1)
	const filesInRound = 25
	for n := 2; n <= filesInRound; n++ {
		addFile(n)
	}
	update([]config.ArchiveTarget{{ID: "nas-1", Path: firstPath}}, "", false)
	wait("new archive target did not move file", func() bool { return checkMoved(first, firstPath) })
	wait("archive round did not finish transferring multiple batches", func() bool {
		status := s.archiveTargets()
		return len(status) == 1 && status[0].Phase == "idle" && status[0].LastBatch == filesInRound
	})
	res := request(http.MethodGet, "storage", nil)
	var storage struct {
		Targets []archiveTargetStatus `json:"archive_targets"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &storage); err != nil || len(storage.Targets) != 1 {
		t.Fatalf("unexpected runtime response: %s, %v", res.Body, err)
	}
	reported := storage.Targets[0]
	if reported.Capacity == 0 || reported.LastCheckAt == 0 || reported.LastMovedAt == 0 || reported.Phase == "" {
		t.Fatalf("incomplete runtime details: %+v", reported)
	}
	if reported.NextCheckAt-reported.LastCheckAt < int64(time.Hour/time.Second) {
		t.Fatalf("next check was scheduled within the hour: %+v", reported)
	}
	update([]config.ArchiveTarget{{ID: "nas-1", Path: firstPath, MinFreeGiB: 1 << 30}}, "", false)
	wait("changed reserve was not applied", func() bool {
		status := s.archiveTargets()
		return len(status) == 1 && status[0].LowSpace && status[0].MinFreeGiB == 1<<30 && status[0].Phase == "retry" &&
			status[0].NextCheckAt-status[0].LastCheckAt >= int64(time.Hour/time.Second)
	})
	second, _ := addFile(filesInRound + 1)
	update([]config.ArchiveTarget{{ID: "nas-1", Path: secondPath}}, "", false)
	wait("updated archive path did not move file", func() bool { return checkMoved(second, secondPath) })
	update([]config.ArchiveTarget{}, "", false)
	wait("removed target is still active", func() bool { return len(s.archiveTargets()) == 0 && !s.archiveTargetsPending() })
	if res := request(http.MethodGet, "files/"+first+"/download", nil); res.Body.String() != firstName {
		t.Fatalf("download from removed archive returned %q", res.Body)
	}
	update([]config.ArchiveTarget{{ID: "old-buffer", Path: cfg.Storage}}, filepath.Join(dir, "replacement-buffer"), true)
	if len(s.archiveTargets()) != 0 || s.archiveTargetsPending() {
		t.Fatal("archive overlapping the running buffer was applied before restart")
	}
}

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
	collector, err := wave.NewCollector(db, "field", local, nil, time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	defer collector.Close()
	old := time.Now().Add(-5 * time.Hour).UTC().Truncate(time.Hour)
	recent := time.Now().Add(-time.Hour).UTC().Truncate(time.Hour)
	head := sac.GridHeader(sac.Grid{Rate: 1, Hour: old, Station: "AA", Channel: "EHZ"}, 2)
	payload := append(head[:], make([]byte, 8)...)
	ids := make([]string, 3)
	paths := []string{"original/segment/archive-0.sac", "archive-1.sac", "archive-2.sac"}
	for i, stamp := range []time.Time{old, old, recent} {
		ids[i] = fmt.Sprintf("%064x", i+1)
		relative := paths[i]
		filePath := filepath.Join(local, filepath.FromSlash(relative))
		if err := os.MkdirAll(filepath.Dir(filePath), 0750); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filePath, payload, 0640); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO files(id,project,source,name,relative,station,channel,start,delta,points,size,sha,received)
			VALUES(?,'field','mqtt-direct',?,?,'AA','EHZ',?,1,2,?,'',?)
		`, ids[i], filepath.Base(filePath), relative, stamp.Format(time.RFC3339), len(payload), stamp.Unix()); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized,archive_relative)
			VALUES('field',?,'AA','EHZ',1,'01','01',?,1,?)`, stamp.Unix(), relative, relative); err != nil {
			t.Fatal(err)
		}
	}
	s := &Server{
		cfg: config.Server{ID: "test", Storage: local, Admin: config.AdminAuth{Username: "admin", Password: "test"},
			Direct:         &config.Direct{Project: "field", MaxPast: time.Hour},
			ArchiveTargets: []config.ArchiveTarget{{ID: "a", Path: offline}, {ID: "b", Path: online}}},
		db: db, catalog: catalog,
	}
	s.archives = newArchiveManager(s.cfg.ArchiveTargets)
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
		_, err := os.Stat(filepath.Join(local, filepath.FromSlash(paths[index])))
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
	if moved, _, err := collector.ArchiveTo(ctx, "a", offline, 0, 2, 1<<20); moved != 0 || err == nil {
		t.Fatalf("offline target moved=%d err=%v", moved, err)
	}
	checkLocal(1, true)
	if moved, _, err := collector.ArchiveTo(ctx, "b", online, 1, 2, 1<<20); moved != 1 || err != nil {
		t.Fatalf("healthy target moved=%d err=%v", moved, err)
	}
	checkLocal(0, false)
	checkLocal(2, true)
	checkDownload(0)
	checkDownload(1)
	locations := func() map[string]*fileStorageLocation {
		t.Helper()
		res := get("/api/files?from=" + old.In(sac.China).Format(dateLayout) + "&to=" + recent.In(sac.China).Format(dateLayout))
		var result struct{ Items []fileListItem }
		if err := json.Unmarshal(res.Body.Bytes(), &result); err != nil || res.Code != http.StatusOK || len(result.Items) != 3 {
			t.Fatalf("list returned %d: %s, %v", res.Code, res.Body, err)
		}
		byID := make(map[string]*fileStorageLocation, len(result.Items))
		for _, row := range result.Items {
			byID[row.ID] = row.Location
		}
		return byID
	}
	byID := locations()
	var remote string
	if err := db.QueryRow(`SELECT target_relative FROM sac_archive_moves WHERE file_id=?`, ids[0]).Scan(&remote); err != nil {
		t.Fatal(err)
	}
	if want := paths[0]; remote != want {
		t.Fatalf("archive path %q, want %q", remote, want)
	}
	if archived := byID[ids[0]]; archived == nil || *archived != (fileStorageLocation{ArchiveTarget: "b", ArchivePath: filepath.Join(online, filepath.FromSlash(remote))}) {
		t.Fatalf("archived file location: %+v", archived)
	}
	if cached := byID[ids[1]]; cached == nil || *cached != (fileStorageLocation{LocalPath: filepath.Join(local, "archive-1.sac")}) {
		t.Fatalf("local file location: %+v", cached)
	}
	if _, err := db.Exec(`UPDATE sac_archive_moves SET local_removed=0 WHERE file_id=?`, ids[0]); err != nil {
		t.Fatal(err)
	}
	if both := locations()[ids[0]]; both == nil || both.ArchivePath == "" || both.LocalPath != filepath.Join(local, filepath.FromSlash(paths[0])) {
		t.Fatalf("archive waiting for local cleanup: %+v", both)
	}
	if _, err := db.Exec(`UPDATE sac_archive_moves SET local_removed=1 WHERE file_id=?`, ids[0]); err != nil {
		t.Fatal(err)
	}
	t.Run("batch download of a local and archived file", func(t *testing.T) {
		if _, err := db.Exec(`UPDATE files SET name='波形.sac' WHERE id IN (?,?)`, ids[0], ids[2]); err != nil {
			t.Fatal(err)
		}
		if err := s.syncFileCatalog(ctx); err != nil {
			t.Fatal(err)
		}
		post := func(selection []string, authenticated bool) *httptest.ResponseRecorder {
			t.Helper()
			body, err := json.Marshal(map[string][]string{"ids": selection})
			if err != nil {
				t.Fatal(err)
			}
			req := httptest.NewRequest(http.MethodPost, "/api/files/batch-download", bytes.NewReader(body))
			req.Header.Set("Content-Type", "application/json")
			if authenticated {
				req.SetBasicAuth("admin", "test")
			}
			res := httptest.NewRecorder()
			handler.ServeHTTP(res, req)
			return res
		}
		selection := []string{ids[0], ids[2], ids[0]}
		if res := post(selection, false); res.Code != http.StatusUnauthorized {
			t.Fatalf("unauthenticated download returned %d", res.Code)
		}
		res := post(selection, true)
		if res.Code != http.StatusOK || res.Header().Get("Content-Type") != "application/zip" {
			t.Fatalf("download status=%d response=%s", res.Code, res.Body)
		}
		archive, err := zip.NewReader(bytes.NewReader(res.Body.Bytes()), int64(res.Body.Len()))
		if err != nil {
			t.Fatal(err)
		}
		if len(archive.File) != 2 {
			t.Fatalf("zip entries=%d, want 2", len(archive.File))
		}
		for i, name := range []string{"波形.sac", "波形 (2).sac"} {
			entry := archive.File[i]
			if entry.Name != name {
				t.Fatalf("entry %d name=%q, want %q", i, entry.Name, name)
			}
			file, err := entry.Open()
			if err != nil {
				t.Fatal(err)
			}
			data, err := io.ReadAll(file)
			file.Close()
			if err != nil {
				t.Fatal(err)
			}
			if !bytes.Equal(data, payload) {
				t.Fatalf("entry %d bytes=%d error=%v", i, len(data), err)
			}
		}
		missing := fmt.Sprintf("%064x", 4)
		if res := post([]string{ids[0], missing}, true); res.Code != http.StatusNotFound || res.Header().Get("Content-Disposition") != "" {
			t.Fatalf("missing file returned %d with headers %v", res.Code, res.Header())
		}
		if res := post(nil, true); res.Code != http.StatusBadRequest {
			t.Fatalf("empty selection returned %d", res.Code)
		}
		s.downloadMu.Lock()
		busy := post(selection, true)
		s.downloadMu.Unlock()
		if busy.Code != http.StatusTooManyRequests {
			t.Fatalf("concurrent download returned %d", busy.Code)
		}
		setSize := func(size int64) {
			t.Helper()
			if _, err := db.Exec("UPDATE files SET size=? WHERE id=?", size, ids[2]); err != nil {
				t.Fatal(err)
			}
			if err := s.syncFileCatalog(ctx); err != nil {
				t.Fatal(err)
			}
		}
		setSize(maxBatchBytes)
		defer setSize(int64(len(payload)))
		if res := post(selection, true); res.Code != http.StatusRequestEntityTooLarge {
			t.Fatalf("oversized batch returned %d", res.Code)
		}
	})
	if err := s.loadArchiveCounts(ctx, s.archives.active.Load()); err != nil {
		t.Fatal(err)
	}
	status := s.archiveTargets()
	if !status[0].CountsReady || status[0].Files != 1 || status[1].Archived != 1 || status[1].ArchivedBytes != int64(len(payload)) || status[1].CleanupFiles != 0 {
		t.Fatalf("unexpected archive backlog: %+v", status)
	}
	if err := os.Mkdir(offline, 0750); err != nil {
		t.Fatal(err)
	}
	if moved, _, err := collector.ArchiveTo(ctx, "a", offline, 0, 2, uint64(len(payload)-1)); moved != 0 || err == nil {
		t.Fatalf("capacity-limited target moved=%d err=%v", moved, err)
	}
	checkLocal(1, true)
	if moved, _, err := collector.ArchiveTo(ctx, "a", offline, 0, 2, 1<<20); moved != 1 || err != nil {
		t.Fatalf("recovered target moved=%d err=%v", moved, err)
	}
	checkLocal(1, false)
	checkDownload(1)
	if _, err := os.Stat(filepath.Join(online, ".sac-archive-volume")); !os.IsNotExist(err) {
		t.Fatal("unexpected marker", err)
	}
	if _, err := db.Exec("UPDATE sac_archive_volumes SET identity='replacement' WHERE root=?", online); err != nil {
		t.Fatal(err)
	}
	if _, _, err := collector.ArchiveTo(ctx, "b", online, 1, 2, 1<<20); err == nil {
		t.Fatal("target worker accepted a different volume")
	}
	if res := get("/api/files/" + ids[0] + "/download"); res.Code != http.StatusServiceUnavailable {
		t.Fatal("accepted download from wrong volume", res.Code)
	}
	plan := s.archives.active.Load()
	var mismatch *wave.VolumeMismatch
	if err := collector.PrepareArchive(ctx, online); !errors.As(err, &mismatch) {
		t.Fatal(err)
	}
	plan.health[1].Store(&archiveTargetStatus{ArchiveTarget: plan.targets[1], VolumeToken: mismatch.Token})
	confirm := func(token string) int {
		body, _ := json.Marshal(map[string]string{"id": "b", "token": token})
		req := httptest.NewRequest(http.MethodPost, "/api/storage/confirm-volume", bytes.NewReader(body))
		req.SetBasicAuth("admin", "test")
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, req)
		return res.Code
	}
	if confirm("expired") != http.StatusConflict || confirm(mismatch.Token) != http.StatusNoContent || !s.archiveTargetsPending() {
		t.Fatal("unexpected archive confirmation result")
	}
	checkDownload(0)
}
