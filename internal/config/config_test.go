package config

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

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
	cfg.Direct.MQTT = MQTT{Broker: "tcp://broker.example:1885", Username: "new-user", Password: "new-password"}
	cfg.Direct.Topics = []string{"+/+/+/U", "ide/+/+/+/U"}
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
	if len(updated.Direct.Topics) != 2 || updated.Direct.Topics[0] != "+/+/+/U" || updated.Direct.Topics[1] != "ide/+/+/+/U" {
		t.Fatalf("unexpected topics: %#v", updated.Direct.Topics)
	}
	if updated.Admin.Username != "web-admin" || updated.Admin.Password != "web-password" || updated.Listen != "127.0.0.1:8080" {
		t.Fatalf("unrelated config changed: %+v", updated)
	}
}
