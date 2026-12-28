package server

import (
	"bytes"
	"context"
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"testing/fstest"
	"time"

	"github.com/eclipse/paho.mqtt.golang/packets"
	"sacmanager/internal/config"
	"sacmanager/internal/state"
)

func TestDatabaseFormat(t *testing.T) {
	path := filepath.Join(t.TempDir(), "manager.db")
	for range 2 {
		db, err := openDatabase(path)
		if err != nil {
			t.Fatal(err)
		}
		db.Close()
	}
	other := filepath.Join(t.TempDir(), "unversioned.db")
	db, err := state.Open(other, "CREATE TABLE wave_stations(last_seen INTEGER)")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if unexpected, err := openDatabase(other); err == nil {
		unexpected.Close()
		t.Fatal("unversioned database accepted")
	}
	var tables int
	if err := db.QueryRow("SELECT count(*) FROM sqlite_schema WHERE type='table'").Scan(&tables); err != nil || tables != 1 {
		t.Fatal("unversioned database modified", tables, err)
	}
}

func TestAdminCredentialsFromYAML(t *testing.T) {
	for _, tc := range []struct {
		admin, user string
		reset       bool
	}{
		{"", "admin", true},
		{"webadmin:", "admin", true},
		{"webadmin: {username: operator}", "operator", true},
		{"webadmin: {password: configured}", "admin", true},
		{"webadmin: {username: operator, password: configured}", "operator", false},
	} {
		t.Run(tc.admin, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "server.yaml")
			raw := []byte("database: manager.db\nstorage: storage\ndirect: {}\n" + tc.admin + "\n")
			if err := os.WriteFile(path, raw, 0600); err != nil {
				t.Fatal(err)
			}
			cfg, pass, err := Initialize(path, false)
			if err != nil {
				t.Fatal(err)
			}
			if cfg.Admin.Username != tc.user || (pass != "") != tc.reset {
				t.Fatal("unexpected login mode", err)
			}
			if !tc.reset {
				if cfg.Admin.LoginPassword() != "configured" {
					t.Fatal("configured password was not used")
				}
				return
			}
			if cfg.Admin.LoginPassword() != pass || cfg.Admin.Password != "" {
				t.Fatal("incomplete credentials accepted")
			}
			if err := config.SaveSystemSettings(cfg); err != nil {
				t.Fatal(err)
			}
			saved, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			if bytes.Contains(saved, []byte(pass)) || bytes.Contains(saved, []byte("must_change")) {
				t.Fatal("temporary login state persisted", err)
			}
			_, fresh, err := Initialize(path, false)
			if err != nil {
				t.Fatal(err)
			}
			if fresh == "" || fresh == pass {
				t.Fatal("temporary password was not rotated", err)
			}
		})
	}
}

func TestLiveSettings(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "config", "server.yaml")
	cfg, password, err := config.Initialize(path, false)
	if err != nil {
		t.Fatal(err)
	}
	if password == "" || cfg.Admin.TemporaryPassword != password || cfg.Direct.MQTT.Broker != "" {
		t.Fatalf("initialize: %v", err)
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	ctl := &controller{cfg: cfg, file: raw, seen: raw, web: fstest.MapFS{}, fatal: make(chan error, 1)}
	if err = ctl.start(cfg); err != nil {
		t.Fatal(err)
	}
	defer func() {
		if ctl.httpd != nil {
			ctl.httpd.Shutdown(context.Background())
		}
		if err := ctl.stop(); err != nil {
			t.Error(err)
		}
	}()
	call := func(url, pass string, data any, status int) {
		t.Helper()
		body, _ := json.Marshal(data)
		method := "PUT"
		if data == nil {
			method = "GET"
		}
		req := httptest.NewRequest(method, "/api/"+url, bytes.NewReader(body))
		req.SetBasicAuth("admin", pass)
		w := httptest.NewRecorder()
		ctl.ServeHTTP(w, req)
		if w.Code != status {
			t.Fatalf("%s: %d %s", url, w.Code, w.Body.String())
		}
	}
	call("settings", password, nil, 428)
	call("admin/password", password, map[string]string{"password": "updated-password"}, 204)
	call("session", password, nil, 401)
	pass := "updated-password"
	call("session", pass, nil, 204)
	again, second, err := config.Initialize(path, false)
	if err != nil {
		t.Fatal(err)
	}
	if second != "" || again.Admin.Password != pass || again.Admin.TemporaryPassword != "" {
		t.Fatal("lost password", err)
	}
	original := ctl.current
	call("settings", pass, map[string]string{"listen": "127.0.0.1:0"}, 400)
	t.Setenv("SAC_DOCKER", "1")
	call("settings", pass, map[string]string{"listen": "0.0.0.0:8811"}, 400)
	t.Setenv("SAC_DOCKER", "0")
	call("settings", pass, map[string]any{"online": "90s", "mqtt_max_past": "2h", "archivetime": "12h", "max_future": "3m"}, 200)
	if ctl.current != original || original.server.runtimeConfig().OnlineFor != 90*time.Second || original.server.runtimeConfig().Direct.MaxPast != 2*time.Hour {
		t.Fatal("policy update interrupted collection or was ignored")
	}
	beforeFailure := ctl.revision
	rejected, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	endpointBad := "tcp://" + rejected.Addr().String()
	rejected.Close()
	call("settings", pass, map[string]string{"mqtt_broker": endpointBad, "mqtt_username": "user", "mqtt_password": "do-not-log"}, 400)
	if ctl.cfg.Direct.MQTT.Broker != "" || ctl.revision != beforeFailure || ctl.current != original {
		t.Fatal("failed MQTT change not rolled back")
	}
	if _, err := os.Stat(path + ".audit.jsonl"); !os.IsNotExist(err) {
		t.Fatal("unexpected audit sidecar")
	}
	call("settings", pass, map[string]int{"mqtt_queue_mib": 0}, 400)
	call("settings", pass, map[string]int{"jopens_queue_packets": 131073}, 400)
	call("settings", pass, map[string]int{"mqtt_queue_mib": 512, "jopens_queue_packets": 8192}, 200)
	capacity, _, _ := original.server.collector.WriteBuffer()
	savedQueues, loadErr := config.LoadServer(path)
	if loadErr != nil || ctl.current != original || capacity != 512<<20 || savedQueues.MQTTQueueMiB != 512 || savedQueues.JOPENSQueue != 8192 {
		t.Fatal("online queue resize failed", loadErr, capacity)
	}
	call("settings", pass, map[string]int{"MemoryCache": 64}, 200)
	call("settings", pass, map[string]int{"revision": 0, "MemoryCache": 128}, 409)
	call("settings", pass, map[string]int{"qos": 0}, 200)
	call("admin/password", pass, map[string]string{"password": "changed-again"}, 204)
	pass = "changed-again"
	backup, err := config.LoadServer(path + ".bak")
	if err != nil {
		t.Fatal(err)
	}
	if backup.Admin.Password != pass || backup.Direct.SubscriptionQoS() != 1 {
		t.Fatal("backup did not preserve current credentials and previous QoS", err)
	}
	call("settings/rollback", pass, map[string]uint64{"revision": ctl.revision}, 404)
	call("settings/projects", pass, nil, 404)
	call("settings/projects", pass, []string{}, 404)
	call("settings", pass, map[string]int{"qos": 1}, 200)
	call("session", pass, nil, 204)
	if ctl.cfg.Direct.SubscriptionQoS() != 1 || ctl.cfg.FrameCacheMiB != 64 {
		t.Fatal("saving settings changed QoS or cache unexpectedly")
	}
	if ctl.current != original {
		t.Fatal("cache change interrupted workers")
	}
	broker, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer broker.Close()
	for i, topic := range []string{"1/2/3/U", "1/2/4/U"} {
		body, _ := json.Marshal(map[string]any{"mqtt_broker": "tcp://" + broker.Addr().String(), "mqtt_username": "user", "mqtt_password": "test", "topics": []string{topic},
			"mqtt_client_id": "collector-01", "mqtt_keep_alive_seconds": 45, "mqtt_reconnect_seconds": 7})
		req := httptest.NewRequest("PUT", "/api/settings", bytes.NewReader(body))
		req.SetBasicAuth("admin", pass)
		w := httptest.NewRecorder()
		done := make(chan struct{})
		go func() { defer close(done); ctl.ServeHTTP(w, req) }()
		checkDelivery(t, broker.(*net.TCPListener), topic, i > 0, false)
		<-done
		if w.Code != 200 {
			t.Fatalf("w.Code: got %#v, want %#v", w.Code, 200)
		}
		if ctl.current != original {
			t.Fatal("MQTT changes restarted storage")
		}
	}
	// A refused SUBACK must restore the previous subscription before returning.
	previousRevision := ctl.revision
	req := httptest.NewRequest("PUT", "/api/settings", bytes.NewBufferString(`{"topics":["1/2/5/U"]}`))
	req.SetBasicAuth("admin", pass)
	rejectedResponse := httptest.NewRecorder()
	complete := make(chan struct{})
	go func() { defer close(complete); ctl.ServeHTTP(rejectedResponse, req) }()
	checkDelivery(t, broker.(*net.TCPListener), "1/2/5/U", true, true)
	checkDelivery(t, broker.(*net.TCPListener), "1/2/4/U", true, false)
	<-complete
	if rejectedResponse.Code != 400 || ctl.revision != previousRevision || ctl.cfg.Direct.Topics[0] != "1/2/4/U" || !ctl.current.server.mqttSession.Subscribed() {
		t.Fatal("previous session was not restored")
	}
	endpoint := "tcp://" + broker.Addr().String()
	call("settings/mqtt-test", pass, map[string]string{"broker": endpoint, "username": "other"}, 400)
	call("settings", pass, map[string]string{"mqtt_broker": "tcp://127.0.0.1:1884"}, 400)
	revision := ctl.revision
	result := make(chan error, 1)
	go func() {
		conn, e := broker.Accept()
		if e != nil {
			result <- e
			return
		}
		defer conn.Close()
		conn.SetDeadline(time.Now().Add(5 * time.Second))
		packet, e := packets.ReadPacket(conn)
		if e != nil {
			result <- e
			return
		}
		connect := packet.(*packets.ConnectPacket)
		if !connect.CleanSession || connect.Username != "user" || string(connect.Password) != "test" || connect.ClientIdentifier == "collector-01" || connect.Keepalive != 25 {
			t.Error("invalid test session")
		}
		result <- packets.NewControlPacket(packets.Connack).Write(conn)
	}()
	call("settings/mqtt-test", pass, map[string]any{"broker": endpoint, "username": "user", "keep_alive_seconds": 25, "client_id": "collector-01"}, 204)
	if err = <-result; err != nil || ctl.revision != revision || ctl.current != original {
		t.Fatal("probe changed configuration", err)
	}
	call("settings", pass, map[string]string{"mqtt_broker": ""}, 200)
	if data, err := json.Marshal(settingsView(*ctl.previous)); err != nil || bytes.Contains(data, []byte("password")) || bytes.Contains(data, []byte(pass)) || bytes.Contains(data, []byte("test")) {
		t.Fatal("settings view exposed a secret")
	}
	db := filepath.Join(dir, "new.db")
	storage := filepath.Join(dir, "newstorage")
	call("settings", pass, map[string]any{"database": db, "storage": storage, "online": "2m", "qos": 0, "raw_layouts": map[string]string{"A/B/C": "interleaved"}, "max_future": "2m", "project": "Test"}, 200)
	if ctl.current == original || ctl.current.server.cfg.Database != db || ctl.cfg.Direct.RawLayouts["A/B/C"] != "interleaved" || ctl.cfg.Direct.SubscriptionQoS() != 0 {
		t.Fatal("workers not updated")
	}
	if err = os.WriteFile(filepath.Join(storage, "local.sac"), []byte("test"), 0600); err != nil {
		t.Fatal(err)
	}
	mismatched := filepath.Join(dir, "empty-buffer")
	call("settings", pass, map[string]string{"storage": mismatched}, 400)
	if ctl.cfg.Storage != storage {
		t.Fatal("empty volume accepted")
	}
	call("settings", pass, map[string]string{"database": dir}, 400)
	call("session", pass, nil, 204)
	busy, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := busy.Addr().String()
	call("settings", pass, map[string]string{"listen": addr}, 400)
	busy.Close()
	saved, err := config.LoadServer(path)
	if err != nil {
		t.Fatal(err)
	}
	if saved.Listen != cfg.Listen || saved.Database != db {
		t.Fatal("failed rollback", err)
	}
	call("settings", pass, map[string]string{"listen": addr}, 200)
	res, err := http.Get("http://" + addr + "/healthz")
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != 200 {
		t.Fatalf("res.StatusCode: got %#v, want %#v", res.StatusCode, 200)
	}
	if err = os.WriteFile(path, []byte("invalid: ["), 0600); err != nil {
		t.Fatal(err)
	}
	ctl.poll()
	recovered, loadErr := config.LoadServer(path)
	if loadErr != nil || recovered.Admin.Password != pass {
		t.Fatal("invalid YAML left on disk")
	}
	if ctl.reloadError == "" {
		t.Fatal("missing reload failure status")
	}
	call("session", pass, nil, 204)
	if err = os.WriteFile(path, bytes.ReplaceAll(ctl.file, []byte(pass), []byte("external-password")), 0600); err != nil {
		t.Fatal(err)
	}
	ctl.poll()
	if ctl.reloadError != "" {
		t.Fatal("stale reload failure status")
	}
	call("session", pass, nil, 401)
	call("session", "external-password", nil, 204)
	reset := ctl.cfg
	reset.Admin.Password = ""
	withoutPassword, err := config.RenderSettings(reset)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, withoutPassword, 0600); err != nil {
		t.Fatal(err)
	}
	ctl.poll()
	temporary := ctl.cfg.Admin.TemporaryPassword
	if temporary == "" {
		t.Fatal("missing temporary password after YAML reload")
	}
	call("session", "", nil, 401)
	call("session", "external-password", nil, 401)
	call("session", temporary, nil, 428)
	call("admin/password", temporary, map[string]string{"password": "reset-password"}, 204)
	call("session", "reset-password", nil, 204)
}

// Exercise the actual Paho session and the collector's manual QoS 1 ACK.
func checkDelivery(t *testing.T, l *net.TCPListener, topic string, unsubscribe, reject bool) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	l.SetDeadline(deadline)
	conn, err := l.Accept()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	conn.SetDeadline(deadline)
	read := func() packets.ControlPacket {
		p, e := packets.ReadPacket(conn)
		if e != nil {
			t.Fatal(e)
		}
		return p
	}
	send := func(p packets.ControlPacket) {
		if e := p.Write(conn); e != nil {
			t.Fatal(e)
		}
	}
	connect := read().(*packets.ConnectPacket)
	if connect.ClientIdentifier != "collector-01" || connect.Keepalive != 45 || connect.CleanSession {
		t.Fatalf("unexpected client %q keepalive=%d clean=%t", connect.ClientIdentifier, connect.Keepalive, connect.CleanSession)
	}
	if connect.Username != "user" || string(connect.Password) != "test" {
		t.Fatal("wrong MQTT credentials")
	}
	send(packets.NewControlPacket(packets.Connack))
	if unsubscribe {
		removed := read().(*packets.UnsubscribePacket)
		ack := packets.NewControlPacket(packets.Unsuback).(*packets.UnsubackPacket)
		ack.MessageID = removed.MessageID
		send(ack)
	}
	sub := read().(*packets.SubscribePacket)
	if len(sub.Topics) != 1 || sub.Topics[0] != topic {
		t.Fatal("unexpected subscription", sub.Topics)
	}
	granted := packets.NewControlPacket(packets.Suback).(*packets.SubackPacket)
	granted.MessageID, granted.ReturnCodes = sub.MessageID, []byte{1}
	if reject {
		granted.ReturnCodes = []byte{0x80}
		send(granted)
		return
	}
	send(granted)
	pub := packets.NewControlPacket(packets.Publish).(*packets.PublishPacket)
	pub.TopicName, pub.MessageID, pub.Qos = topic, 42, 1
	send(pub)
	if read().(*packets.PubackPacket).MessageID != 42 {
		t.Fatal("missing acknowledgment")
	}
}

func TestCheckpointRecovery(t *testing.T) {
	path := filepath.Join(t.TempDir(), "cfg", "server.yaml")
	cfg, pass, err := Initialize(path, false)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	ctl := controller{cfg: cfg, file: raw, seen: raw, web: fstest.MapFS{}, fatal: make(chan error, 1)}
	if err = ctl.start(cfg); err != nil {
		t.Fatal(err)
	}
	defer ctl.stop()
	for i := 1; i <= 12; i++ {
		next := ctl.cfg
		next.OnlineFor = time.Duration(60+i) * time.Second
		if err = ctl.save(next); err != nil {
			t.Fatal(err)
		}
	}
	restarted := controller{cfg: ctl.cfg}
	restarted.loadBackup()
	if restarted.previous == nil || restarted.previous.OnlineFor != 71*time.Second {
		t.Fatal("previous configuration lost")
	}
	for _, ext := range []string{".state", ".audit.jsonl", ".rejected"} {
		if _, e := os.Stat(path + ext); !os.IsNotExist(e) {
			t.Fatal("unexpected sidecar", ext)
		}
	}
	if err = os.WriteFile(path, []byte("broken: ["), 0600); err != nil {
		t.Fatal(err)
	}
	recovered, initial, err := Initialize(path, false)
	if err != nil {
		t.Fatal(err)
	}
	if initial == "" || initial == pass || recovered.Admin.TemporaryPassword != initial || recovered.OnlineFor != 71*time.Second {
		t.Fatalf("startup recovery failed: %v", err)
	}
}

func TestBufferMoveChecksPreallocatedContents(t *testing.T) {
	from, to := t.TempDir(), t.TempDir()
	data := make([]byte, 128*1024+1)
	target := filepath.Join(to, "trace.sac")
	if err := os.WriteFile(target, data, 0600); err != nil {
		t.Fatal(err)
	}
	data[len(data)-1] = 1
	if err := os.WriteFile(filepath.Join(from, "trace.sac"), data, 0600); err != nil {
		t.Fatal(err)
	}
	if err := verifyMove(from, to); err == nil {
		t.Fatal("accepted stale copy of the same size")
	}
	if err := os.WriteFile(target, data, 0600); err != nil {
		t.Fatal(err)
	}
	if err := verifyMove(from, to); err != nil {
		t.Fatal(err)
	}
}

func TestBufferMoveRequiresData(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "cfg", "server.yaml")
	cfg, _, err := Initialize(path, false)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	ctl := controller{cfg: cfg, file: raw, seen: raw, web: fstest.MapFS{}, fatal: make(chan error, 1)}
	if err = ctl.start(cfg); err != nil {
		t.Fatal(err)
	}
	defer ctl.stop()
	source := filepath.Join(cfg.Storage, "trace.sac")
	if err = os.WriteFile(source, []byte("test"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err = ctl.current.server.db.Exec(`INSERT INTO files(id,project,source,name,relative,station,channel,start,delta,points,size,sha,received) VALUES('file','field','mqtt-direct','trace.sac','trace.sac','ST001','EHZ','2026-01-01T00:00:00Z',1,3600,4,'',1)`); err != nil {
		t.Fatal(err)
	}
	next := cfg
	next.Storage = filepath.Join(dir, "empty")
	if err = os.Mkdir(next.Storage, 0750); err != nil {
		t.Fatal(err)
	}
	if err = ctl.save(next); err == nil {
		t.Fatal("accepted incomplete migration")
	}
	if ctl.current == nil || ctl.cfg.Storage != cfg.Storage {
		t.Fatal("old collector missing")
	}
	var n int
	if err = ctl.current.server.db.QueryRow("select count(*) from files where source='mqtt-direct'").Scan(&n); err != nil || n != 1 {
		t.Fatalf("index lost: %v, %d", err, n)
	}
	if _, err = os.Stat(filepath.Join(cfg.Storage, ".sac-buffer-id")); !os.IsNotExist(err) {
		t.Fatal("unexpected buffer marker", err)
	}
	guard := ctl.current.server.checkBuffer
	if err = ctl.stop(); err != nil {
		t.Fatal(err)
	}
	if err = os.Rename(cfg.Storage, cfg.Storage+"-detached"); err != nil {
		t.Fatal(err)
	}
	if err = os.Mkdir(cfg.Storage, 0750); err != nil {
		t.Fatal(err)
	}
	if guard() == nil {
		t.Fatal("buffer replacement was not detected")
	}
}

func TestConcurrentDownloadAndReload(t *testing.T) {
	entered := make(chan struct{})
	finish := make(chan struct{})
	ctl := controller{current: &instance{handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/download" {
			releaseResources(r)
			close(entered)
			<-finish
		}
		w.WriteHeader(200)
	})}}
	defer close(finish)
	go ctl.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/download", nil))
	<-entered
	done := make(chan struct{})
	go func() {
		ctl.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("PUT", "/api/settings", nil))
		ctl.resources.Lock()
		defer ctl.resources.Unlock()
		ctl.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/healthz", nil))
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("download blocked reload or health")
	}
}
