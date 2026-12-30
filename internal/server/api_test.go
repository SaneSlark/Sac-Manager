package server

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"testing/fstest"
	"time"

	"sacmanager/internal/config"
	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func TestHealthReflectsStalledCollector(t *testing.T) {
	s := &Server{collector: &wave.Collector{}}
	ctl := controller{current: &instance{server: s, handler: s.router(nil, fstest.MapFS{})}}
	for _, code := range []int{200, 503, 200} {
		if code == 503 {
			s.mqttSince.Store(time.Now().Add(-3 * time.Minute).UnixNano())
		} else {
			s.mqttSince.Store(0)
		}
		w := httptest.NewRecorder()
		ctl.ServeHTTP(w, httptest.NewRequest("GET", "/healthz", nil))
		if w.Code != code || code == 503 && !bytes.Contains(w.Body.Bytes(), []byte("mqtt_receive")) {
			t.Fatal(w.Code, w.Body.String())
		}
	}
}

func TestStationActivityQueueDoesNotBlockWhenFull(t *testing.T) {
	activity := stationActivity{seen: make(map[wave.Station]int64), pending: make(chan activityPacket, 1)}
	received := time.Now().Add(-time.Minute)
	packet := make([]byte, 8+1164)
	packet[0], packet[4], packet[5], packet[6] = 0x55, 0x8c, 0x04, 0x1a
	enqueued := make(chan struct{})
	go func() {
		activity.enqueue(activityPacket{"0/0/AAA/U", packet, received})
		activity.enqueue(activityPacket{"0/0/BBB/U", packet, time.Now()})
		close(enqueued)
	}()
	select {
	case <-enqueued:
	case <-time.After(time.Second):
		t.Fatal("a full activity queue blocked the sender")
	}
	if skipped := activity.skipped.Load(); skipped != 1 {
		t.Fatalf("skipped activity updates = %d, want 1", skipped)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go activity.run(ctx, 2*time.Minute)
	deadline := time.Now().Add(time.Second)
	for {
		rows := activity.online(received.Add(-time.Second))
		if len(rows) > 0 {
			if len(rows) != 1 || rows[0].Station != "AAA" || rows[0].Seen != received.Unix() {
				t.Fatalf("activity did not use the accepted packet's original receive time: %+v", rows)
			}
			return
		}
		if time.Now().After(deadline) {
			t.Fatal("activity worker did not process the observation")
		}
		time.Sleep(time.Millisecond)
	}
}

func TestLiveStationsUseRecentMQTTPacketsWithoutDatabase(t *testing.T) {
	s := &Server{
		cfg:      config.Server{Admin: config.AdminAuth{Username: "admin", Password: "test"}, OnlineFor: time.Minute},
		activity: stationActivity{seen: make(map[wave.Station]int64)},
	}
	now := time.Now()
	packet := make([]byte, 8+1164)
	packet[0], packet[4], packet[5], packet[6] = 0x55, 0x8c, 0x04, 0x1a
	s.activity.record("ide/F0/F0/EEE/U", packet, now)
	s.activity.record("F0/F0/AAA/U", packet, now)
	s.activity.record("0/0/BBB/U", packet, now.Add(-2*time.Minute))
	s.activity.record("0/0/CCC/U", packet[:8], now)
	s.activity.record("0/0/DDD/D", packet, now)
	handler := s.router(nil, fstest.MapFS{})
	get := func(path string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.SetBasicAuth("admin", "test")
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, req)
		return res
	}
	res := get("/api/stations/live")
	var result struct {
		Online int
		Items  []activeStation
	}
	if err := json.Unmarshal(res.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if res.Code != http.StatusOK || result.Online != 1 || len(result.Items) != 1 || result.Items[0].Station != "AAA" {
		t.Fatalf("unexpected status %d, activity %+v", res.Code, result)
	}
	res = get("/api/overview")
	var overview map[string]any
	if err := json.Unmarshal(res.Body.Bytes(), &overview); err != nil {
		t.Fatal(err)
	}
	if res.Code != http.StatusOK || overview["online_stations"] != float64(1) || overview["files"] != nil {
		t.Fatalf("unexpected status %d, overview %+v", res.Code, overview)
	}
}

func TestRouterAuthenticatesConfiguredAdminCredentials(t *testing.T) {
	db, err := state.Open(filepath.Join(t.TempDir(), "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := initFileSummaries(db); err != nil {
		t.Fatal(err)
	}

	s := &Server{
		cfg: config.Server{Admin: config.AdminAuth{Username: "web-admin", Password: "web-password"}},
		db:  db,
	}
	handler := s.router(nil, fstest.MapFS{})
	for _, test := range []struct {
		name     string
		username string
		password string
		want     int
	}{
		{name: "missing credentials", want: http.StatusUnauthorized},
		{name: "wrong password", username: "web-admin", password: "wrong", want: http.StatusUnauthorized},
		{name: "valid credentials", username: "web-admin", password: "web-password", want: http.StatusOK},
	} {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, "/api/projects", nil)
			if test.username != "" {
				request.SetBasicAuth(test.username, test.password)
			}
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, request)
			if response.Code != test.want {
				t.Fatalf("status %d, want %d", response.Code, test.want)
			}
		})
	}
}

func TestSystemSettingsPersistAndKeepMQTTPasswordWhenBlank(t *testing.T) {
	dir := t.TempDir()
	storage := filepath.Join(dir, "storage")
	if err := os.Mkdir(storage, 0o750); err != nil {
		t.Fatal(err)
	}
	configPath := filepath.Join(dir, "server.yaml")
	data := []byte(`id: center
database: manager.db
storage: storage
webadmin:
  username: web-admin
  password: web-password
direct:
  mqtt:
    broker: tcp://127.0.0.1:1883
    username: old-user
    password: old-password
  topics:
    - old/topic
`)
	if err := os.WriteFile(configPath, data, 0o600); err != nil {
		t.Fatal(err)
	}
	cfg, err := config.LoadServer(configPath)
	if err != nil {
		t.Fatal(err)
	}
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	cacheBytes := int64(cfg.FrameCacheMiB) << 20
	handler := (&Server{cfg: cfg, db: db,
		frameCacheStatus: func() *wave.FrameCacheSnapshot { return &wave.FrameCacheSnapshot{CapacityBytes: cacheBytes} },
		resizeFrameCache: func(bytes int64) <-chan struct{} {
			cacheBytes = bytes
			applied := make(chan struct{})
			close(applied)
			return applied
		},
	}).router(nil, fstest.MapFS{})
	badBroker := httptest.NewRequest(http.MethodPut, "/api/settings", bytes.NewBufferString(`{"mqtt_broker":"http://localhost:1883"}`))
	for _, body := range []string{`{"mqtt_keep_alive_seconds":65536}`, `{"mqtt_keep_alive_seconds":0}`, `{"mqtt_reconnect_seconds":301}`, `{"mqtt_reconnect_seconds":-1}`, `{"mqtt_client_id":"a\nb"}`, `{"qos":2}`} {
		req := httptest.NewRequest(http.MethodPut, "/api/settings", bytes.NewBufferString(body))
		req.SetBasicAuth("web-admin", "web-password")
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, req)
		if res.Code != 400 {
			t.Fatalf("invalid session accepted: %s status %d", body, res.Code)
		}
	}
	badBroker.SetBasicAuth("web-admin", "web-password")
	rejected := httptest.NewRecorder()
	handler.ServeHTTP(rejected, badBroker)
	if raw, err := os.ReadFile(configPath); err != nil || rejected.Code != http.StatusBadRequest || !bytes.Equal(raw, data) {
		t.Fatalf("invalid broker status=%d config changed or unreadable: %v", rejected.Code, err)
	}
	cacheRequest := httptest.NewRequest(http.MethodPut, "/api/settings", bytes.NewBufferString(`{"MemoryCache":512}`))
	cacheRequest.SetBasicAuth("web-admin", "web-password")
	cacheResponse := httptest.NewRecorder()
	handler.ServeHTTP(cacheResponse, cacheRequest)
	var cacheResult map[string]bool
	if err := json.Unmarshal(cacheResponse.Body.Bytes(), &cacheResult); err != nil || cacheResponse.Code != http.StatusOK ||
		!cacheResult["frame_cache_applied"] || cacheResult["restart_required"] || cacheBytes != 512<<20 {
		t.Fatalf("cache-only save status=%d bytes=%d response=%s err=%v", cacheResponse.Code, cacheBytes, cacheResponse.Body, err)
	}

	body, err := json.Marshal(map[string]any{
		"storage": filepath.Join(dir, "new-storage"), "mqtt_broker": "tcp://broker.example:1885",
		"mqtt_username": "new-user", "mqtt_password": "", "topics": []string{"+/+/+/U"},
		"archive_targets": []config.ArchiveTarget{{ID: "nas-a", Path: filepath.Join(dir, "nas-a"), MinFreeGiB: 20}},
		"archivetime":     "24h", "mqtt_max_past": "720h",
		"MemoryCache": 1536,
	})
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPut, "/api/settings", bytes.NewReader(body))
	request.SetBasicAuth("web-admin", "web-password")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("PUT /api/settings returned %d: %s", response.Code, response.Body.String())
	}
	var updateResult map[string]bool
	if err := json.Unmarshal(response.Body.Bytes(), &updateResult); err != nil || !updateResult["frame_cache_applied"] ||
		!updateResult["restart_required"] || cacheBytes != 1536<<20 {
		t.Fatalf("mixed save bytes=%d response=%s err=%v", cacheBytes, response.Body, err)
	}

	updated, err := config.LoadServer(configPath)
	if err != nil {
		t.Fatal(err)
	}
	if updated.Storage != filepath.Join(dir, "new-storage") || updated.Direct.MQTT.Broker != "tcp://broker.example:1885" ||
		updated.Direct.MQTT.Username != "new-user" || updated.Direct.MQTT.Password != "old-password" {
		t.Fatalf("unexpected saved settings: storage=%q MQTT=%+v", updated.Storage, updated.Direct.MQTT)
	}
	if len(updated.Direct.Topics) != 1 || updated.Direct.Topics[0] != "+/+/+/U" {
		t.Fatalf("unexpected saved topics: %#v", updated.Direct.Topics)
	}
	if updated.FrameCacheMiB != 1536 {
		t.Fatalf("saved frame cache=%d MiB, want 1536 MiB", updated.FrameCacheMiB)
	}
	if updated.Direct.ArchiveLateWindow != 24*time.Hour || len(updated.ArchiveTargets) != 1 ||
		updated.ArchiveTargets[0] != (config.ArchiveTarget{ID: "nas-a", Path: filepath.Join(dir, "nas-a"), MinFreeGiB: 20}) {
		t.Fatalf("unexpected saved archives: %+v, window=%s", updated.ArchiveTargets, updated.Direct.ArchiveLateWindow)
	}

	request = httptest.NewRequest(http.MethodGet, "/api/settings", nil)
	request.SetBasicAuth("web-admin", "web-password")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("GET /api/settings returned %d: %s", response.Code, response.Body.String())
	}
	var result map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if _, exists := result["mqtt_password"]; exists {
		t.Fatal("GET /api/settings exposed the MQTT password")
	}
	if result["MemoryCache"] != float64(1536) {
		t.Fatalf("settings response frame cache = %v", result["MemoryCache"])
	}
	if result["archivetime"] != "24h" || result["mqtt_max_past"] != "720h" || result["max_future"] != "5m" {
		t.Fatalf("unexpected durations: %v %v %v", result["archivetime"], result["mqtt_max_past"], result["max_future"])
	}
	for _, value := range []string{"0", "1.5", "8796093022208"} {
		request := httptest.NewRequest(http.MethodPut, "/api/settings", bytes.NewBufferString(`{"MemoryCache":`+value+`}`))
		request.SetBasicAuth("web-admin", "web-password")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != http.StatusBadRequest {
			t.Fatalf("invalid frame cache %s returned %d: %s", value, response.Code, response.Body.String())
		}
	}

	for _, payload := range []string{`{"archivetime":"48h"}`, `{"mqtt_username":"other-user"}`} {
		request := httptest.NewRequest(http.MethodPut, "/api/settings", bytes.NewBufferString(payload))
		request.SetBasicAuth("web-admin", "web-password")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != http.StatusOK {
			t.Fatalf("partial PUT /api/settings returned %d: %s", response.Code, response.Body.String())
		}
	}
	partial, err := config.LoadServer(configPath)
	if err != nil {
		t.Fatal(err)
	}
	if partial.Direct.MaxPast != 720*time.Hour || partial.Direct.ArchiveLateWindow != 48*time.Hour || partial.Direct.MQTT.Username != "other-user" ||
		partial.Storage != updated.Storage || partial.FrameCacheMiB != updated.FrameCacheMiB || len(partial.ArchiveTargets) != 1 || partial.ArchiveTargets[0] != updated.ArchiveTargets[0] ||
		partial.Direct.MQTT.Broker != updated.Direct.MQTT.Broker || partial.Direct.MQTT.Password != updated.Direct.MQTT.Password ||
		len(partial.Direct.Topics) != 1 || partial.Direct.Topics[0] != updated.Direct.Topics[0] {
		t.Fatal("saving one section lost the other settings")
	}
}

func TestProjectStationsCanBeAddedAndListed(t *testing.T) {
	db, err := state.Open(filepath.Join(t.TempDir(), "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(`INSERT INTO projects(id,name) VALUES('field','Field')`); err != nil {
		t.Fatal(err)
	}
	if _, err := wave.NewArchive(db, "field", t.TempDir()); err != nil {
		t.Fatal(err)
	}
	if err := initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO wave_stations VALUES('field','ST001','AA','NORTH',0,0,0)`); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO wave_hours(project,hour,node,channel,rate) VALUES
		('field',3600,'ST001','EHZ',100), ('field',7200,'ST001','EHZ',500),
		('field',7200,'ST001','EHN',250), ('field',7200,'ST001','EHE',250),
		('field',7200,'AA/SOUTH:ST001','EHZ',1000)`); err != nil {
		t.Fatal(err)
	}
	handler := (&Server{
		cfg: config.Server{Admin: config.AdminAuth{Username: "web-admin", Password: "web-password"}, Direct: &config.Direct{Project: "field"}},
		db:  db,
	}).router(nil, fstest.MapFS{})
	request := httptest.NewRequest(http.MethodPut, "/api/projects/field/stations/ST001", bytes.NewBufferString(`{"name":"North Ridge"}`))
	request.SetBasicAuth("web-admin", "web-password")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusNoContent {
		t.Fatalf("PUT station returned %d: %s", response.Code, response.Body.String())
	}

	request = httptest.NewRequest(http.MethodGet, "/api/projects/field/stations", nil)
	request.SetBasicAuth("web-admin", "web-password")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("GET project stations returned %d: %s", response.Code, response.Body.String())
	}
	var stations []map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &stations); err != nil {
		t.Fatal(err)
	}
	if len(stations) != 1 || stations[0]["station"] != "ST001" || stations[0]["name"] != "North Ridge" {
		t.Fatalf("unexpected project stations: %#v", stations)
	}

	request = httptest.NewRequest(http.MethodGet, "/api/stations", nil)
	request.SetBasicAuth("web-admin", "web-password")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("GET /api/stations returned %d: %s", response.Code, response.Body.String())
	}
	var stationRows []map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &stationRows); err != nil {
		t.Fatal(err)
	}
	if len(stationRows) != 1 || stationRows[0]["station_name"] != "North Ridge" {
		t.Fatalf("station name was not joined to the station list: %#v", stationRows)
	}
	if stationRows[0]["sample_rates_hz"] != "250 / 500" {
		t.Fatalf("unexpected latest station sample rates: %#v", stationRows[0]["sample_rates_hz"])
	}

	request = httptest.NewRequest(http.MethodPut, "/api/projects/field", bytes.NewBufferString(`{"name":"Renamed Field"}`))
	request.SetBasicAuth("web-admin", "web-password")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusNoContent {
		t.Fatalf("PUT project returned %d: %s", response.Code, response.Body.String())
	}

	request = httptest.NewRequest(http.MethodGet, "/api/stations/projects", nil)
	request.SetBasicAuth("web-admin", "web-password")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("GET station projects returned %d: %s", response.Code, response.Body.String())
	}
	var stationProjects struct {
		DefaultProjectName string           `json:"default_project_name"`
		Assignments        []map[string]any `json:"assignments"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &stationProjects); err != nil {
		t.Fatal(err)
	}
	if stationProjects.DefaultProjectName != "Renamed Field" {
		t.Fatalf("unexpected default project: %q", stationProjects.DefaultProjectName)
	}
	assignments := stationProjects.Assignments
	if len(assignments) != 1 || assignments[0]["station"] != "ST001" || assignments[0]["project_name"] != "Renamed Field" {
		t.Fatalf("unexpected station project assignments: %#v", assignments)
	}
}

func TestDeleteOfflineStation(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err = wave.NewArchive(db, "field", dir); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`INSERT INTO wave_stations VALUES
		('field','AA/01:ABCD','AA','01',123,0,0),('field','AA/02:ABCD','AA','02',123,0,0);
		INSERT INTO project_stations VALUES ('field','ABCD','North');
		INSERT INTO wave_hours(project,hour,node,channel,rate) VALUES ('field',3600,'AA/01:ABCD','EHZ',100)`); err != nil {
		t.Fatal(err)
	}
	station := wave.Station{Network: "AA", Group: "01", Node: "ABCD"}
	s := &Server{db: db, cfg: config.Server{Admin: config.AdminAuth{Username: "admin", Password: "test"},
		Direct: &config.Direct{Project: "field"}, OnlineFor: time.Minute},
		activity: stationActivity{seen: map[wave.Station]int64{station: time.Now().Unix()}}}
	handler := s.router(nil, fstest.MapFS{})
	remove := func(seen string, want int) {
		t.Helper()
		req := httptest.NewRequest(http.MethodDelete, "/api/stations?id=AA%2F01%3AABCD&seen_ns="+seen, nil)
		req.SetBasicAuth("admin", "test")
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, req)
		if res.Code != want {
			t.Fatalf("delete: %d %s, want %d", res.Code, res.Body.String(), want)
		}
	}
	remove("123", http.StatusConflict)
	delete(s.activity.seen, station)
	remove("122", http.StatusConflict)
	remove("123", http.StatusNoContent)
	remove("123", http.StatusNotFound)
	for _, sql := range []string{
		`SELECT COUNT(*) FROM wave_stations WHERE node='AA/02:ABCD'`,
		`SELECT COUNT(*) FROM project_stations WHERE station='ABCD'`,
		`SELECT COUNT(*) FROM wave_hours WHERE node='AA/01:ABCD'`,
	} {
		var n int
		if err := db.QueryRow(sql).Scan(&n); err != nil || n != 1 {
			t.Fatalf("%s: %d, %v", sql, n, err)
		}
	}
}

func TestDefaultProjectIncludesObservedStations(t *testing.T) {
	db, err := state.Open(filepath.Join(t.TempDir(), "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := wave.NewArchive(db, "Default", t.TempDir()); err != nil {
		t.Fatal(err)
	}
	if err := initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO wave_stations VALUES
		('Default','AA/N:ARCHIVED','AA','N',0,0,0), ('Default','AA/N:MOVED','AA','N',0,0,0);
		INSERT INTO file_stations VALUES ('Default','ARCHIVED','Z',1), ('Default','IMPORTED','Z',1);
		INSERT INTO project_stations VALUES ('other','MOVED','Moved Station'), ('Default','NAMED','Named Station')`); err != nil {
		t.Fatal(err)
	}
	s := &Server{
		cfg: config.Server{Admin: config.AdminAuth{Username: "admin", Password: "test"},
			Direct: &config.Direct{Project: "Default"}, OnlineFor: time.Minute},
		db: db,
		activity: stationActivity{seen: map[wave.Station]int64{
			{Network: "AA", Group: "N", Node: "ABC"}: time.Now().Unix(),
		}},
	}
	req := httptest.NewRequest(http.MethodGet, "/api/projects/Default/stations", nil)
	req.SetBasicAuth("admin", "test")
	res := httptest.NewRecorder()
	s.router(nil, fstest.MapFS{}).ServeHTTP(res, req)
	if res.Code != http.StatusOK {
		t.Fatalf("GET default project stations returned %d: %s", res.Code, res.Body.String())
	}
	var stations []struct{ Station, Name string }
	if err := json.Unmarshal(res.Body.Bytes(), &stations); err != nil {
		t.Fatal(err)
	}
	if len(stations) != 4 || stations[0].Station != "ABC" || stations[1].Station != "ARCHIVED" ||
		stations[2].Station != "IMPORTED" || stations[3].Station != "NAMED" || stations[3].Name != "Named Station" {
		t.Fatalf("unexpected default project stations: %+v", stations)
	}
}

func TestStorageCountsClosedDirectBacklogs(t *testing.T) {
	dir := t.TempDir()
	database := filepath.Join(dir, "manager.db")
	db, err := state.Open(database, schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := wave.NewArchive(db, "field", dir); err != nil {
		t.Fatal(err)
	}
	if err := initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	hour := time.Now().UTC().Truncate(time.Hour)
	closedHour, finalizedHour := hour.Add(-time.Hour).Unix(), hour.Add(-2*time.Hour).Unix()
	if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized) VALUES
		('field',?,'1','EHZ',1,'A','B','direct.sac',0),('field',?,'2','EHZ',1,'A','B','current.sac',0),
		('field',?,'3','EHZ',1,'A','B','done.sac',1)`, closedHour, hour.Unix(), finalizedHour); err != nil {
		t.Fatal(err)
	}
	s := &Server{db: db, cfg: config.Server{Database: database, Storage: dir, Direct: &config.Direct{Project: "field"},
		Admin: config.AdminAuth{Username: "admin", Password: "test"}}}
	request := httptest.NewRequest(http.MethodGet, "/api/storage", nil)
	request.SetBasicAuth("admin", "test")
	response := httptest.NewRecorder()
	s.router(nil, fstest.MapFS{}).ServeHTTP(response, request)
	var result struct {
		Pending int   `json:"pending_archives"`
		Oldest  int64 `json:"oldest_pending_hour"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil || response.Code != http.StatusOK || result.Pending != 1 || result.Oldest != closedHour {
		t.Fatalf("storage status=%d, response=%s, error=%v", response.Code, response.Body, err)
	}
}

func TestAdminShutdownEndpoint(t *testing.T) {
	s := &Server{cfg: config.Server{Admin: config.AdminAuth{Username: "admin", Password: "test"}}}
	handler := s.router(nil, fstest.MapFS{})
	call := func(auth bool) *httptest.ResponseRecorder {
		request := httptest.NewRequest(http.MethodPost, "/api/admin/shutdown", nil)
		if auth {
			request.SetBasicAuth("admin", "test")
		}
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		return response
	}
	if response := call(false); response.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated shutdown status=%d", response.Code)
	}
	if response := call(true); response.Code != http.StatusServiceUnavailable {
		t.Fatalf("shutdown without hook status=%d", response.Code)
	}
	var requested bool
	s.requestShutdown = func() { requested = true }
	if response := call(true); response.Code != http.StatusAccepted || !requested {
		t.Fatalf("shutdown status=%d requested=%v", response.Code, requested)
	}
}

func TestIngestHealthEndpoint(t *testing.T) {
	dir := t.TempDir()
	database := filepath.Join(dir, "manager.db")
	db, err := state.Open(database, schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := wave.NewArchive(db, "field", dir); err != nil {
		t.Fatal(err)
	}
	minute := time.Now().Unix() / 60 * 60
	if _, err := db.Exec(`INSERT INTO wave_ingest_stats(minute,submitted,decoded,written,invalid,stale,dropped,queue_bytes)
		VALUES(?,0,0,0,0,0,0,0),(?,100,100,90,0,0,0,1024)`, minute-120, minute-61*60); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO wave_ingest_stats(minute,submitted,decoded,written,invalid,stale,dropped,queue_bytes,push_max_ms)
		VALUES(?,50,50,40,0,0,1,2048,812)`, minute); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO wave_ingest_station_stats(minute,station,stale,invalid,detail) VALUES(?,?,7,1,'时间落后 1.0天')`, minute, "0/0/191B00AA"); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO wave_frame_cache_stats VALUES(?,512,1024,7,32,3,1,4,2),(?,192,1024,4,12,0,0,1,0)`, minute, minute-3600); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO wave_ingest_station_stats(minute,station,stale,invalid,detail)
		VALUES(?,?,80,10,'older'),(?,?,70,11,'older'),(?,?,1000,0,'outside')`,
		minute-60, "0/0/191B00AA", minute-9*60, "0/0/191B00BB", minute-10*60, "0/0/191B00CC"); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO wave_ingest_station_stats(minute,station,empty_payload,detail) VALUES (?,'0/0/19010047',72,'空报文'),(?,'0/0/19010047',1,'older')`, minute, minute-60); err != nil {
		t.Fatal(err)
	}
	s := &Server{db: db, reader: db, cfg: config.Server{Admin: config.AdminAuth{Username: "admin", Password: "test"}},
		frameCacheStatus: func() *wave.FrameCacheSnapshot {
			return &wave.FrameCacheSnapshot{Bytes: 768, CapacityBytes: 1024, Packets: 9, SpanSeconds: 40, UpdatedAt: minute + 3}
		}}
	request := httptest.NewRequest(http.MethodGet, "/api/ingest/health", nil)
	request.SetBasicAuth("admin", "test")
	response := httptest.NewRecorder()
	s.router(nil, fstest.MapFS{}).ServeHTTP(response, request)
	var payload struct {
		Alert      bool             `json:"alert"`
		Stall      bool             `json:"stall"`
		Latest     map[string]any   `json:"latest"`
		History    []map[string]any `json:"history"`
		WindowEnd  int64            `json:"window_end_minute"`
		Stations   []map[string]any `json:"stations"`
		FrameCache struct {
			Current *wave.FrameCacheSnapshot `json:"current"`
			History []map[string]any         `json:"history"`
		} `json:"frame_cache"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode: %v (%s)", err, response.Body)
	}
	if response.Code != http.StatusOK || !payload.Alert || len(payload.History) != 2 {
		t.Fatalf("status=%d alert=%v history=%d body=%s", response.Code, payload.Alert, len(payload.History), response.Body)
	}
	if !payload.Stall {
		t.Fatalf("stall not reported for push_max_ms=812: %s", response.Body)
	}
	if payload.WindowEnd != minute || payload.History[1]["minute"] != float64(minute-120) || payload.History[1]["submitted"] != float64(0) {
		t.Fatalf("window end=%d, history=%v", payload.WindowEnd, payload.History)
	}
	if len(payload.Stations) != 3 || payload.Latest["empty_payload"] != float64(72) || payload.Stations[2]["empty_payload"] != float64(73) || payload.Stations[2]["detail"] != "空报文" || payload.Stations[0]["station"] != "0/0/191B00AA" || payload.Stations[0]["total"] != float64(98) ||
		payload.Stations[0]["detail"] != "时间落后 1.0天" || payload.Stations[1]["station"] != "0/0/191B00BB" ||
		payload.Stations[1]["total"] != float64(81) {
		t.Fatalf("stations=%v", payload.Stations)
	}
	if payload.FrameCache.Current == nil || payload.FrameCache.Current.Bytes != 768 || payload.FrameCache.Current.SpanSeconds != 40 ||
		len(payload.FrameCache.History) != 1 || payload.FrameCache.History[0]["bytes"] != float64(512) ||
		payload.FrameCache.History[0]["evicted"] != float64(3) || payload.FrameCache.History[0]["replayed_windows"] != float64(1) {
		t.Fatalf("frame cache stats = %+v", payload.FrameCache)
	}

	s.ingestStatus = func() wave.IngestStats {
		return wave.IngestStats{
			Minute: time.Now().Truncate(time.Minute).Unix(), Submitted: 17, Written: 16,
			Dropped: 2, EmptyPayload: 3, QueueBytes: 2048, PushMaxMS: 900,
		}
	}
	request = httptest.NewRequest(http.MethodGet, "/api/ingest/health", nil)
	request.SetBasicAuth("admin", "test")
	response = httptest.NewRecorder()
	s.router(nil, fstest.MapFS{}).ServeHTTP(response, request)
	if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode live health: %v (%s)", err, response.Body)
	}
	if response.Code != http.StatusOK || !payload.Alert || !payload.Stall ||
		payload.Latest["submitted"] != float64(17) || payload.Latest["written"] != float64(16) ||
		payload.Latest["empty_payload"] != float64(3) || payload.Latest["push_max_ms"] != float64(900) ||
		len(payload.History) == 0 || payload.History[0]["submitted"] != float64(17) {
		t.Fatalf("live health = %s", response.Body)
	}
	currentRows := 0
	for _, row := range payload.History {
		if row["minute"] == float64(payload.WindowEnd) {
			currentRows++
		}
	}
	if currentRows != 1 {
		t.Fatalf("current minute rows = %d, history=%v", currentRows, payload.History)
	}
}
