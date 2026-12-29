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
	for _, tc := range []struct {
		name string
		want int
	}{
		{"历史 文件/B.SAC", http.StatusOK},
		{"历史 文件/C.sac.tmp", http.StatusBadRequest},
		{"../outside.sac", http.StatusBadRequest},
		{"历史 文件/missing.sac", http.StatusNotFound},
	} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/files/"+directoryID("", tc.name)+"/download", nil))
		if w.Code != tc.want {
			t.Fatalf("%s: status %d, want %d", tc.name, w.Code, tc.want)
		}
	}
}

func TestDirectoryTraceUsesMatchingIndex(t *testing.T) {
	db, err := state.Open(filepath.Join(t.TempDir(), "index.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	root, err := os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	if _, err = wave.NewArchive(db, "field", root.Name()); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`INSERT INTO files(id,project,source,relative,station,channel,start,delta,points,size)
		VALUES('id','field','mqtt-direct','day/test.sac','STA','EHZ','2026-01-01T00:00:00Z',1,3600,15032);
		INSERT INTO wave_hours(project,hour,node,channel,rate,relative,total,missing)
		VALUES('field',0,'STA','EHZ',1,'day/test.sac',3600,7)`); err != nil {
		t.Fatal(err)
	}
	s := &Server{db: db}
	check := func(target string, size int64, want bool) {
		t.Helper()
		items := []directoryFile{{Name: "test.sac", Size: size}}
		s.directoryTraces(t.Context(), root, "day", target, items)
		trace := items[0].directoryTrace
		if (trace != nil) != want || (want && (trace.Station != "STA" || trace.Points != 3600 || trace.Missing != 7)) {
			t.Fatalf("target %q, size %d: %+v", target, size, trace)
		}
	}
	check("", 15032, true)
	check("", 15031, false)
	check("disk", 15032, false)
	if _, err = db.Exec(`INSERT INTO sac_archive_moves VALUES('id','field','base','day/test.sac',0,'disk',?,'day/test.sac',15032,0,'hash',1)`, root.Name()); err != nil {
		t.Fatal(err)
	}
	check("", 15032, false)
	check("disk", 15032, true)
	check("other", 15032, false)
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
		for _, action := range []string{"download", "waveform"} {
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/files/"+directoryID("disk", "archive.sac")+"/"+action, nil))
			want := status
			if action == "waveform" && status == http.StatusOK {
				want = http.StatusUnprocessableEntity // Empty file on a verified volume.
			}
			if w.Code != want {
				t.Fatalf("%s: status %d, want %d", action, w.Code, want)
			}
		}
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
