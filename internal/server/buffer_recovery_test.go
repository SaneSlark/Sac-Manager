package server

import (
	"bytes"
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"

	"testing"
	"testing/fstest"

	"sacmanager/internal/config"
	"sacmanager/internal/wave"
)

func TestBufferRecoveryThroughAdmin(t *testing.T) {
	path := filepath.Join(t.TempDir(), "configs", "server.yaml")
	cfg, pass, err := config.Initialize(path, false)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	ctl := &controller{cfg: cfg, file: raw, seen: raw, web: fstest.MapFS{"index.html": {Data: []byte("admin")}}, fatal: make(chan error, 1)}
	source := t.TempDir()
	if err = os.MkdirAll(cfg.Storage, 0750); err != nil {
		t.Fatal(err)
	}
	expected, _, err := bufferIdentity(source)
	if err != nil {
		t.Fatal(err)
	}
	db, err := openDatabase(cfg.Database)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec("INSERT INTO buffer_volumes(root,identity) VALUES(?,?)", cfg.Storage, expected); err != nil {
		t.Fatal(err)
	}
	if _, err = wave.NewArchive(db, "Default", source); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`INSERT INTO wave_live_paths(relative,file_id) VALUES('reserved.sac','unwritten');
 INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative) VALUES('Default',4102444800,'X','EHZ',1,'GU','00','trace.sac')`); err != nil {
		t.Fatal(err)
	}
	db.Close()
	if err = ctl.startOrPause(cfg); err != nil {
		t.Fatal(err)
	}
	defer func() {
		if e := ctl.stop(); e != nil {
			t.Error(e)
		}
	}()
	if ctl.current.server.paused == nil || ctl.current.server.jopens != nil || ctl.current.server.collector != nil {
		t.Fatal("collector started without verified storage")
	}
	call := func(method, url, password string, body any, want int) map[string]any {
		t.Helper()
		b, _ := json.Marshal(body)
		r := httptest.NewRequest(method, url, bytes.NewReader(b))
		r.SetBasicAuth("admin", password)
		w := httptest.NewRecorder()
		ctl.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s status %d want %d %s", method, url, w.Code, want, w.Body.String())
		}
		var result map[string]any
		_ = json.Unmarshal(w.Body.Bytes(), &result)
		return result
	}
	const api = "/api/settings"
	call("GET", "/", "", nil, 200)
	call("GET", "/healthz", "", nil, 503)
	call("GET", api, "wrong", nil, 401)
	call("GET", api, pass, nil, 428)
	call("PUT", "/api/admin/password", pass, map[string]string{"password": "reset-password"}, 204)
	pass = "reset-password"
	call("GET", "/api/session", pass, nil, 204)
	call("GET", "/api/storage", pass, nil, 503)
	view := call("GET", api, pass, nil, 200)
	req := map[string]any{"storage": view["storage"], "revision": view["revision"]}
	call("PUT", api, "bad", req, 401)
	call("PUT", api, pass, map[string]any{"storage": cfg.Storage, "revision": 0}, 409)
	if err = os.WriteFile(filepath.Join(source, "trace.sac"), []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	// A non-file is not a missing file. Reject the new binding and retain all rows.
	conflict := filepath.Join(cfg.Storage, "reserved.sac")
	if err = os.Mkdir(conflict, 0750); err != nil {
		t.Fatal(err)
	}
	call("PUT", api, pass, req, 409)
	db, err = openDatabase(cfg.Database)
	if err != nil {
		t.Fatal(err)
	}
	var n int
	if err = db.QueryRow("SELECT count(*) FROM wave_direct_hours").Scan(&n); err != nil || n != 1 {
		t.Fatal("rollback failed", n, err)
	}
	db.Close()
	if err = os.Remove(conflict); err != nil {
		t.Fatal(err)
	}
	result := call("PUT", api, pass, req, 200)
	if actual := result["resumed"]; actual != true {
		t.Fatalf("%s: got %#v, want %#v", "result[\"resumed\"]", actual, true)
	}
	if actual := result["removed"]; actual != float64(2) {
		t.Fatalf("removed: got %#v, want %#v", actual, float64(2))
	}
	call("GET", "/healthz", "", nil, 200)
	current := ctl.current.server
	if current.paused != nil || current.jopens == nil || current.collector == nil {
		t.Fatal("not resumed")
	}
	var bound string
	if err = current.db.QueryRow("SELECT identity FROM buffer_volumes WHERE root=?", cfg.Storage).Scan(&bound); err != nil || bound == expected {
		t.Fatal("binding not updated", err)
	}
	if _, err = os.Stat(filepath.Join(cfg.Storage, "trace.sac")); !os.IsNotExist(err) {
		t.Fatal("unexpected copy")
	}
	if data, err := os.ReadFile(filepath.Join(source, "trace.sac")); err != nil || string(data) != "old" {
		t.Fatal("source changed")
	}
	if _, err = current.db.Exec("INSERT INTO wave_live_paths(relative,file_id) VALUES('preserve.sac','pending')"); err != nil {
		t.Fatal(err)
	}
	if err = ctl.stop(); err != nil {
		t.Fatal(err)
	}
	ctl.pauseBuffer(storageFailure(simulatedSQLiteError(4874)))
	view = call("GET", api, pass, nil, 200)
	if view["retry_only"] != true || call("GET", "/api/storage", pass, nil, 503)["retry_only"] != true {
		t.Fatal("expected disk recovery page")
	}
	req["revision"] = view["revision"]
	call("PUT", api, pass, req, 200)
	call("GET", "/healthz", "", nil, 200)
	if err = ctl.current.server.db.QueryRow("SELECT count(*) FROM wave_live_paths WHERE relative='preserve.sac'").Scan(&n); err != nil || n != 1 {
		t.Fatal("disk retry pruned index", n, err)
	}
}

func TestBufferIndexRetainsLocalAndArchive(t *testing.T) {
	dir := t.TempDir()
	db, err := openDatabase(filepath.Join(t.TempDir(), "manager.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err = wave.NewArchive(db, "P", dir); err != nil {
		t.Fatal(err)
	}
	if err = initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	if err = initFileCatalogQueue(db); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"kept.sac", "missing.sac", "archived.sac"} {
		_, err = db.Exec(`INSERT INTO wave_hours(project,hour,node,channel,rate,relative) VALUES('P',1,?1,'EHZ',1,?1);
 INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,archive_relative,finalized,archived_storage)
 VALUES('P',1,?1,'EHZ',1,'G','0',?1,?1,1,?1='archived.sac');
 INSERT INTO files(id,project,source,name,relative,station,channel,start,delta,points,size,sha,received) VALUES(?1,'P','mqtt-direct',?1,?1,'STA','EHZ','2026-01-01T00:00:00Z',1,3600,4,'',1);
 INSERT INTO wave_live_paths(relative,file_id) VALUES(?1,?1)`, name)
		if err != nil {
			t.Fatal(err)
		}
	}
	if err = os.WriteFile(filepath.Join(dir, "kept.sac"), []byte("test"), 0600); err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	tx, err := db.Begin()
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	if n, e := pruneLocalIndex(t.Context(), tx, root); e != nil || n != 4 {
		t.Fatal(n, e)
	}
	if err = tx.Commit(); err != nil {
		t.Fatal(err)
	}
	for _, table := range []string{"wave_hours", "wave_direct_hours", "files", "wave_live_paths"} {
		var n int
		if err = db.QueryRow("SELECT count(*) FROM " + table + " WHERE relative IN ('kept.sac','archived.sac')").Scan(&n); err != nil || n != 2 {
			t.Fatal(table, n, err)
		}
	}
	var count, total int
	if err = db.QueryRow("SELECT files,bytes FROM file_storage WHERE id=1").Scan(&count, &total); err != nil || count != 2 || total != 8 {
		t.Fatal(count, total, err)
	}
}
