package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	"sacmanager/internal/config"
	"sacmanager/internal/protocol"
	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func TestProjectNumberChangesAndDeletionPreserveArchivedFiles(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	if _, err := wave.NewArchive(db, "field", dir); err != nil {
		t.Fatal(err)
	}
	if err := initFileCatalogQueue(db); err != nil {
		t.Fatal(err)
	}
	const filename = "sample.sac"
	const contents = "SAC download fixture"
	fileID := protocol.FileID("survey", "sac-file", filename, "")
	if err := os.WriteFile(filepath.Join(dir, filename), []byte(contents), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO projects VALUES('field','Field'),('survey','Survey') ON CONFLICT(id) DO NOTHING;
		INSERT INTO project_stations VALUES('survey','ST001','Station');
		INSERT INTO files VALUES(?,'survey','sac-file',?,?,'ST001','EHZ','2026-11-11T00:00:00Z',1,3600,?,'digest',1)`,
		fileID, filename, filename, len(contents)); err != nil {
		t.Fatal(err)
	}
	catalog, err := openFileCatalog(filepath.Join(dir, "files.bolt"))
	if err != nil {
		t.Fatal(err)
	}
	defer catalog.close()
	s := &Server{cfg: config.Server{
		Admin:  config.AdminAuth{Username: "admin", Password: "test"},
		Direct: &config.Direct{Project: "field"}, Storage: dir,
	}, db: db, catalog: catalog}
	if err := s.syncFileCatalog(context.Background()); err != nil {
		t.Fatal(err)
	}
	handler := s.router(nil, fstest.MapFS{})
	request := func(method, path, body string, status int) string {
		t.Helper()
		req := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
		req.SetBasicAuth("admin", "test")
		req.Header.Set("Content-Type", "application/json")
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, req)
		if res.Code != status {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, res.Code, status, res.Body.String())
		}
		return res.Body.String()
	}
	request(http.MethodPut, "projects/field", `{"name":"Field","new_id":"other"}`, http.StatusConflict)
	request(http.MethodDelete, "projects/field", "", http.StatusConflict)
	request(http.MethodPut, "projects/survey", `{"name":"Survey","new_id":"field"}`, http.StatusConflict)
	request(http.MethodPut, "projects/survey", `{"name":"Updated","new_id":"mapping"}`, http.StatusNoContent)
	request(http.MethodPut, "projects/mapping", `{"name":"Duplicate","create_only":true}`, http.StatusConflict)
	request(http.MethodPut, "projects/mapping/stations/ST002", `{"name":"Second"}`, http.StatusNoContent)
	if stations := request(http.MethodGet, "projects/mapping/stations", "", http.StatusOK); !strings.Contains(stations, "ST001") || !strings.Contains(stations, "ST002") {
		t.Fatalf("station assignments after rename: %s", stations)
	}
	assertFiles := func(filter string, wantFile, deleted bool) {
		t.Helper()
		path := "files?from=2026-11-11&to=2026-11-11" + filter
		var result struct {
			Items []catalogFile
			Total int
		}
		if err := json.Unmarshal([]byte(request(http.MethodGet, path, "", http.StatusOK)), &result); err != nil {
			t.Fatal(err)
		}
		if wantFile {
			if result.Total != 1 || len(result.Items) != 1 || result.Items[0].ID != fileID || result.Items[0].Project != "mapping" || result.Items[0].ProjectDeleted != deleted {
				t.Fatalf("%s returned %+v", path, result)
			}
		} else if result.Total != 0 || len(result.Items) != 0 {
			t.Fatalf("%s returned %+v", path, result)
		}
	}
	assertFiles("&project=mapping", true, false)
	request(http.MethodPut, "projects/survey", `{"name":"New Survey","create_only":true}`, http.StatusNoContent)
	assertFiles("&project=survey", false, false)
	request(http.MethodDelete, "projects/mapping", "", http.StatusNoContent)
	request(http.MethodDelete, "projects/mapping", "", http.StatusNotFound)
	request(http.MethodPut, "projects/mapping/stations/ST001", `{"name":"Station"}`, http.StatusNotFound)
	if ids, err := s.stationProjects(context.Background(), "ST001"); err != nil || slices.Contains(ids, "survey") {
		t.Fatalf("indexer still assigns files to deleted project: %v, %v", ids, err)
	}
	if projects := request(http.MethodGet, "projects", "", http.StatusOK); strings.Contains(projects, "mapping") {
		t.Fatalf("deleted project still listed: %s", projects)
	}
	assertFiles("", true, true)
	request(http.MethodPut, "projects/mapping", `{"name":"Replacement","create_only":true}`, http.StatusNoContent)
	assertFiles("&project=mapping", false, false)
	assertFiles("", true, true)
	if download := request(http.MethodGet, "files/"+fileID+"/download", "", http.StatusOK); download != contents {
		t.Fatalf("download content changed: %q", download)
	}
}
