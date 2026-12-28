package server

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/config"
	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func TestSACDirectory(t *testing.T) {
	root := t.TempDir()
	dir := filepath.Join(root, "历史 文件")
	if err := os.Mkdir(dir, 0755); err != nil {
		t.Fatal(err)
	}
	write := func(name string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(dir, name), nil, 0600); err != nil {
			t.Fatal(err)
		}
	}
	write("B.SAC")
	write("A.sac")
	write("C.sac.tmp")
	s := &Server{cfg: config.Server{Storage: root}, archives: newArchiveManager([]config.ArchiveTarget{{ID: "disk", Path: t.TempDir()}})}
	r := gin.New()
	s.fileRoutes(r.Group("/api"))
	request := func(path, target string, status int) map[string][]string {
		t.Helper()
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/files/directory?path="+url.QueryEscape(path)+"&target="+target, nil))
		if w.Code != status {
			t.Fatalf("%q: %d %s", path, w.Code, w.Body.String())
		}
		var data map[string][]string
		if status == 200 {
			if err := json.Unmarshal(w.Body.Bytes(), &data); err != nil {
				t.Fatal(err)
			}
		}
		return data
	}
	data := request(".", "", 200)
	if !slices.Equal(data["folders"], []string{"历史 文件"}) || len(data["files"]) != 0 || !slices.Equal(data["targets"], []string{"disk"}) {
		t.Fatal(data)
	}
	if files := request("历史 文件", "", 200)["files"]; !slices.Equal(files, []string{"A.sac", "B.SAC"}) {
		t.Fatal(files)
	}
	write("new.Sac")
	if len(request("历史 文件", "", 200)["files"]) != 3 {
		t.Fatal("missing new file")
	}
	if err := os.Remove(filepath.Join(dir, "new.Sac")); err != nil {
		t.Fatal(err)
	}
	if files := request("历史 文件", "", 200)["files"]; !slices.Equal(files, []string{"A.sac", "B.SAC"}) {
		t.Fatalf("after deletion: %v", files)
	}
	for _, path := range []string{"../other", "/absolute", "历史 文件/..", `..\other`, "a//b", "x\x00y"} {
		request(path, "", 400)
	}
	request(".", "unknown", 400)
	request("missing", "", 404)
	request("历史 文件/A.sac", "", 404)
}

func TestSACDirectoryRequiresVerifiedArchive(t *testing.T) {
	root, archive := t.TempDir(), t.TempDir()
	db, err := state.Open(filepath.Join(t.TempDir(), "index.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := wave.NewCollector(db, "field", root, nil, time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	defer collector.Close()
	if err := os.WriteFile(filepath.Join(archive, "archive.sac"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	s := &Server{db: db, cfg: config.Server{Storage: root}, archives: newArchiveManager([]config.ArchiveTarget{{ID: "disk", Path: archive}})}
	r := gin.New()
	s.fileRoutes(r.Group("/api"))
	check := func(status int) {
		t.Helper()
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/files/directory?target=disk", nil))
		if w.Code != status {
			t.Fatalf("archive response: got %#v, want %#v", w.Code, status)
		}
		if status == http.StatusOK {
			var data struct{ Files []string }
			if err := json.Unmarshal(w.Body.Bytes(), &data); err != nil {
				t.Fatal(err)
			}
			if !slices.Equal(data.Files, []string{"archive.sac"}) {
				t.Fatal(data.Files)
			}
		}
	}
	check(http.StatusServiceUnavailable)
	if err := collector.PrepareArchive(t.Context(), archive); err != nil {
		t.Fatal(err)
	}
	check(http.StatusOK)
	_, err = db.Exec("UPDATE sac_archive_volumes SET identity='other'")
	if err != nil {
		t.Fatal(err)
	}
	check(http.StatusServiceUnavailable)
}
