package config

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestDurationText(t *testing.T) {
	for d, want := range map[time.Duration]string{
		time.Second: "1s", time.Minute: "1m", time.Hour: "1h",
		90 * time.Second: "90s", 90 * time.Minute: "90m",
		24 * time.Hour: "24h", 720 * time.Hour: "720h", 5 * time.Minute: "5m",
		1500 * time.Millisecond: "1.5s", time.Nanosecond: "0.000000001s",
	} {
		t.Run(want, func(t *testing.T) {
			got := DurationText(d)
			if got != want {
				t.Fatalf("serialized duration: got %#v, want %#v", got, want)
			}
			parsed, err := time.ParseDuration(got)
			if err != nil {
				t.Fatal(err)
			}
			if parsed != d {
				t.Fatalf("round trip: got %#v, want %#v", parsed, d)
			}
		})
	}
}

func TestMQTTSessionID(t *testing.T) {
	if got := (MQTT{}).SessionID(); got != "SacManager" {
		t.Fatalf("default MQTT client ID = %q", got)
	}
	if got := (MQTT{ClientID: "collector-01"}).SessionID(); got != "collector-01" {
		t.Fatalf("custom MQTT client ID = %q", got)
	}
}

func TestInitialStorageSettings(t *testing.T) {
	for _, docker := range []bool{false, true} {
		path := filepath.Join(t.TempDir(), "configs", "server.yaml")
		cfg, _, err := Initialize(path, docker)
		if err != nil {
			t.Fatal(err)
		}
		if filepath.Base(cfg.Database) != "manager.db" || cfg.FrameCacheMiB != 1024 || cfg.Direct.ArchiveLateWindow != 24*time.Hour {
			t.Fatalf("unexpected storage defaults for docker=%t", docker)
		}
		raw, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(string(raw), "MemoryCache: 1024") {
			t.Fatalf("unexpected YAML storage keys for docker=%t: %v", docker, err)
		}
		for _, field := range []string{"online: 1m", "archivetime: 24h", "max_past: 720h", "max_future: 5m"} {
			if !strings.Contains(string(raw), field+"\n") {
				t.Errorf("missing %q", field)
			}
		}
		cfg.Direct.ArchiveLateWindow = 90 * time.Minute
		cfg.Direct.MaxFuture = 90 * time.Second
		saved, err := RenderSettings(cfg)
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(string(saved), "archivetime: 90m\n") || !strings.Contains(string(saved), "max_future: 90s\n") {
			t.Fatalf("single-unit save failed: %v", err)
		}
	}
}

func TestMQTTBrokerAddresses(t *testing.T) {
	for _, address := range []string{"tcp://host:1883", "mqtt://[::1]:1883", "host:1883", ":1883", "mqtts://host:8883", "wss://host/mqtt", "ws://host:8080/mqtt?q=1", "unix:///run/mqtt.sock"} {
		if !ValidMQTTBroker(address) {
			t.Errorf("rejected %q", address)
		}
	}
	for _, address := range []string{"", "http://host:1883", "tcp://host", "tcp://:1883", "tcp://host:0", "tls://host:65536", "ws://host:", "unix://", "unix://host/ignored", "mqtt://host:1883/path"} {
		if ValidMQTTBroker(address) {
			t.Errorf("accepted %q", address)
		}
	}
}

func TestNormalizeArchiveTargetNumbers(t *testing.T) {
	dir := t.TempDir()
	for _, tc := range []struct {
		second, wantError string
	}{
		{second: " ", wantError: "请填写第 2 个归档位置的编号"},
		{second: "仓库", wantError: `第 2 个归档位置的编号 "仓库" 格式无效`},
		{second: "NAS-1", wantError: `第 2 个归档位置的编号 "NAS-1" 重复`},
		{second: " 2_nas ", wantError: ""},
	} {
		targets := []ArchiveTarget{
			{ID: "nas-1", Path: filepath.Join(dir, "first")},
			{ID: tc.second, Path: filepath.Join(dir, "second")},
		}
		result, err := NormalizeArchiveTargets(filepath.Join(dir, "buffer"), targets)
		if tc.wantError != "" {
			if err == nil || !strings.Contains(err.Error(), tc.wantError) {
				t.Fatalf("ID %q: got %v, want %q", tc.second, err, tc.wantError)
			}
		} else if err != nil || len(result) != 2 || result[1].ID != "2_nas" {
			t.Fatalf("valid IDs returned %+v: %v", result, err)
		}
	}
}

func TestLoadServerRejectsMultipleYAMLDocuments(t *testing.T) {
	path := filepath.Join(t.TempDir(), "server.yaml")
	if err := os.WriteFile(path, []byte("id: center\n---\nid: other\n"), 0600); err != nil {
		t.Fatal(err)
	}
	_, err := LoadServer(path)
	if err == nil || !strings.Contains(err.Error(), "multiple YAML documents") {
		t.Fatalf("multiple documents error=%v", err)
	}
}

func TestLoadServerCredentialsFromConfig(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "server.yaml")
	data := []byte(`id: center
database: manager.db
storage: storage
online: 45s
webadmin:
  username: web-admin
  password: web-password
direct:
  mqtt:
    broker: tcp://127.0.0.1:1883
    username: mqtt-user
    password: mqtt-password
`)
	if err := os.WriteFile(path, data, 0o600); err != nil {
		t.Fatal(err)
	}

	cfg, err := LoadServer(path)
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Admin.Username != "web-admin" || cfg.Admin.Password != "web-password" {
		t.Fatalf("unexpected admin credentials: %+v", cfg.Admin)
	}
	if cfg.OnlineFor != 45*time.Second {
		t.Fatalf("online window = %s, want 45s", cfg.OnlineFor)
	}
	if got := cfg.Direct.SubscriptionQoS(); got != 1 {
		t.Fatalf("default subscription QoS=%d, want 1", got)
	}
	if cfg.Direct.Project != "Default" {
		t.Fatalf("default project = %q, want Default", cfg.Direct.Project)
	}
	if cfg.FrameCacheMiB != 1024 {
		t.Fatalf("default frame cache = %d MiB, want 1024 MiB", cfg.FrameCacheMiB)
	}
	if cfg.Direct.MQTT.Username != "mqtt-user" || cfg.Direct.MQTT.Password != "mqtt-password" {
		t.Fatalf("unexpected MQTT credentials: %+v", cfg.Direct.MQTT)
	}
}

func TestSaveSystemSettingsPreservesOtherConfiguration(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "server.yaml")
	data := []byte(`id: center
database: manager.db
storage: storage
listen: 127.0.0.1:8080
webadmin:
  username: web-admin
  password: web-password
direct:
  project: survey
  qos: 0
  mqtt:
    broker: tcp://127.0.0.1:1883
    username: mqtt-user
    password: mqtt-password
  topics:
    - old/topic
`)
	if err := os.WriteFile(path, data, 0o600); err != nil {
		t.Fatal(err)
	}
	cfg, err := LoadServer(path)
	if err != nil {
		t.Fatal(err)
	}
	cfg.Storage = filepath.Join(dir, "new-storage")
	cfg.Direct.MQTT = MQTT{Broker: "tls://broker.example:8883", Username: "new-user", Password: "new-password", ClientID: "collector-01", KeepAliveSeconds: 45, ReconnectSeconds: 7}
	cfg.Direct.Topics = []string{"+/+/+/U", "AA/+/+/U"}
	if err := SaveSystemSettings(cfg); err != nil {
		t.Fatal(err)
	}
	updated, err := LoadServer(path)
	if err != nil {
		t.Fatal(err)
	}
	if got := updated.Direct.SubscriptionQoS(); got != 0 {
		t.Fatalf("explicit subscription QoS=%d, want 0", got)
	}
	if updated.Direct.Project != "survey" {
		t.Fatalf("explicit project changed: %q", updated.Direct.Project)
	}
	if updated.Storage != cfg.Storage || updated.Direct.MQTT != cfg.Direct.MQTT {
		t.Fatalf("settings were not persisted: storage=%q MQTT=%+v", updated.Storage, updated.Direct.MQTT)
	}
	if len(updated.Direct.Topics) != 2 || updated.Direct.Topics[0] != "+/+/+/U" || updated.Direct.Topics[1] != "AA/+/+/U" {
		t.Fatalf("unexpected topics: %#v", updated.Direct.Topics)
	}
	if updated.Admin.Username != "web-admin" || updated.Admin.Password != "web-password" || updated.Listen != "127.0.0.1:8080" {
		t.Fatalf("unrelated config changed: %+v", updated)
	}
}

func TestIOProfileSettings(t *testing.T) {
	path := filepath.Join(t.TempDir(), "server.yaml")
	cfg, _, err := Initialize(path, false)
	if err != nil {
		t.Fatal(err)
	}
	for _, profile := range []string{"maximum", "balanced", "standard"} {
		cfg.IOProfile = profile
		cfg.ArchiveMiB = 20
		if err := SaveSystemSettings(cfg); err != nil {
			t.Fatal(err)
		}
		saved, err := LoadServer(path)
		if err != nil {
			t.Fatal(err)
		}
		if saved.IOProfile != profile || saved.ArchiveMiB != 20 {
			t.Fatalf("profile %q rate %d err %v", saved.IOProfile, saved.ArchiveMiB, err)
		}
	}
	cfg.ArchiveMiB = -1
	if _, err := RenderSettings(cfg); err == nil {
		t.Fatal("negative transfer rate accepted")
	}
	cfg.ArchiveMiB = 0
	cfg.IOProfile = "unknown"
	if _, err := RenderSettings(cfg); err == nil {
		t.Fatal("unknown profile accepted")
	}
}
