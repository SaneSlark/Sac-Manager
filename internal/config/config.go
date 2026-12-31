package config

import (
	"bytes"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"

	"gopkg.in/yaml.v3"
	"sacmanager/internal/protocol"
)

type MQTT struct {
	Broker           string `yaml:"broker"`
	Username         string `yaml:"username"`
	Password         string `yaml:"password"`
	ClientID         string `yaml:"client_id,omitempty" json:"client_id"`
	KeepAliveSeconds int    `yaml:"keep_alive_seconds,omitempty" json:"keep_alive_seconds"`
	ReconnectSeconds int    `yaml:"reconnect_seconds,omitempty" json:"reconnect_seconds"`
}

func (m MQTT) WithDefaults() MQTT {
	if m.KeepAliveSeconds == 0 {
		m.KeepAliveSeconds = 30
	}
	if m.ReconnectSeconds == 0 {
		m.ReconnectSeconds = 3
	}
	return m
}

func (m MQTT) ValidateSession() error {
	if len(m.ClientID) > 128 || strings.ContainsAny(m.ClientID, "\x00\r\n") || strings.TrimSpace(m.ClientID) != m.ClientID {
		return errors.New("MQTT 客户端 ID 最多 128 字节，不能含换行、空字符或首尾空格")
	}
	if m.KeepAliveSeconds < 1 || m.KeepAliveSeconds > 65535 {
		return errors.New("MQTT Keep Alive 应为 1–65535 秒")
	}
	if m.ReconnectSeconds < 1 || m.ReconnectSeconds > 300 {
		return errors.New("MQTT 重连间隔应为 1–300 秒")
	}
	return nil
}

const DefaultMQTTClientID = "SacManager"

func (m MQTT) SessionID() string {
	if m.ClientID != "" {
		return m.ClientID
	}
	return DefaultMQTTClientID
}

// ValidMQTTBroker accepts the same shorthand as Paho AddBroker.
func ValidMQTTBroker(address string) bool {
	if strings.HasPrefix(address, ":") {
		address = "127.0.0.1" + address
	}
	if !strings.Contains(address, "://") {
		address = "tcp://" + address
	}
	u, err := url.Parse(address)
	if err != nil || u.Fragment != "" {
		return false
	}
	if u.Scheme == "unix" {
		return u.RawQuery == "" && (u.Host == "" && len(u.Path) > 1 && strings.HasPrefix(u.Path, "/") ||
			u.Host != "" && u.Path == "")
	}
	if u.Hostname() == "" || strings.HasSuffix(u.Host, ":") {
		return false
	}
	switch u.Scheme {
	case "ws", "wss":
		if u.Port() == "" {
			return true
		}
	case "mqtt", "tcp", "ssl", "tls", "mqtts", "mqtt+ssl", "tcps":
		if (u.Path != "" && u.Path != "/") || u.RawQuery != "" {
			return false
		}
	default:
		return false
	}
	port, err := strconv.ParseUint(u.Port(), 10, 16)
	return err == nil && port > 0
}

type AdminAuth struct {
	TemporaryPassword string `yaml:"-" json:"-"`
	Username          string `yaml:"username"`
	Password          string `yaml:"password"`
}

func (a AdminAuth) LoginPassword() string {
	if a.TemporaryPassword != "" {
		return a.TemporaryPassword
	}
	return a.Password
}

const (
	DefaultFrameCacheMiB = 1024
	maxFrameCacheMiB     = (1<<63 - 1) >> 20
)

type FrameCacheMiB int64

func (size FrameCacheMiB) Valid() bool {
	return size >= 1 && size <= maxFrameCacheMiB
}

func (size *FrameCacheMiB) UnmarshalYAML(node *yaml.Node) error {
	if node.Kind != yaml.ScalarNode || node.ShortTag() != "!!int" {
		return errors.New("MemoryCache must be an integer")
	}
	var value int64
	if err := node.Decode(&value); err != nil {
		return err
	}
	*size = FrameCacheMiB(value)
	return nil
}

const (
	DefaultMQTTQueueMiB = 128
	DefaultJOPENSQueue  = 4096
)

func (cfg Server) ValidateQueues() error {
	switch cfg.IOProfile {
	case "", "standard", "balanced", "maximum":
	default:
		return errors.New("invalid io_profile")
	}
	if cfg.ArchiveMiB < 0 || cfg.ArchiveMiB > 1024 {
		return errors.New("archive_mib_s must be between 0 and 1024")
	}
	if cfg.MQTTQueueMiB < 1 || cfg.MQTTQueueMiB > 16384 {
		return errors.New("MQTT 队列容量应为 1–16384 MiB")
	}
	if cfg.JOPENSQueue < 1 || cfg.JOPENSQueue > 131072 {
		return errors.New("JOPENS 队列容量应为 1–131072 包")
	}
	return nil
}

type Server struct {
	IOProfile      string          `yaml:"io_profile,omitempty"`
	ArchiveMiB     int             `yaml:"archive_mib_s,omitempty"`
	MQTTQueueMiB   int             `yaml:"mqtt_queue_mib"`
	JOPENSQueue    int             `yaml:"jopens_queue_packets"`
	ID             string          `yaml:"id"`
	Listen         string          `yaml:"listen"`
	Database       string          `yaml:"database"`
	Storage        string          `yaml:"storage"`
	ArchiveTargets []ArchiveTarget `yaml:"archive_targets,omitempty"`
	ConfigPath     string          `yaml:"-"`
	OnlineFor      time.Duration   `yaml:"online"`
	FrameCacheMiB  FrameCacheMiB   `yaml:"MemoryCache"`
	Admin          AdminAuth       `yaml:"webadmin"`
	Direct         *Direct         `yaml:"direct"`
}

type ArchiveTarget struct {
	Paused     bool   `yaml:"paused,omitempty" json:"paused"`
	ID         string `yaml:"id" json:"id"`
	Path       string `yaml:"path" json:"path"`
	MinFreeGiB uint64 `yaml:"min_free_gib,omitempty" json:"min_free_gib"`
}

func NormalizeArchiveTargets(storage string, targets []ArchiveTarget) ([]ArchiveTarget, error) {
	if len(targets) > 32 {
		return nil, errors.New("最多可配置 32 个归档位置")
	}
	normalized := make([]ArchiveTarget, 0, len(targets))
	ids := make(map[string]bool, len(targets))
	paths := []string{storage}
	for i, target := range targets {
		target.ID = strings.TrimSpace(target.ID)
		idKey := strings.ToLower(target.ID)
		switch {
		case target.ID == "":
			return nil, fmt.Errorf("请填写第 %d 个归档位置的编号，例如 nas-1", i+1)
		case !protocol.ValidName(target.ID):
			return nil, fmt.Errorf("第 %d 个归档位置的编号 %q 格式无效，须以英文字母或数字开头，仅可使用英文字母、数字、短横线和下划线，最多 64 位", i+1, target.ID)
		case ids[idKey]:
			return nil, fmt.Errorf("第 %d 个归档位置的编号 %q 重复，大小写视为相同", i+1, target.ID)
		}
		target.Path = strings.TrimSpace(target.Path)
		if !filepath.IsAbs(target.Path) {
			return nil, fmt.Errorf("归档位置 %s 必须使用绝对路径", target.ID)
		}
		if target.MinFreeGiB > ^uint64(0)>>30 {
			return nil, fmt.Errorf("归档位置 %s 的最低剩余空间过大", target.ID)
		}
		target.Path = filepath.Clean(target.Path)
		for _, other := range paths {
			if pathWithin(other, target.Path) || pathWithin(target.Path, other) {
				return nil, fmt.Errorf("归档位置 %s 与本地缓冲或其他归档路径重叠", target.ID)
			}
		}
		ids[idKey] = true
		paths = append(paths, target.Path)
		normalized = append(normalized, target)
	}
	return normalized, nil
}

func pathWithin(parent, child string) bool {
	relative, err := filepath.Rel(parent, child)
	return err == nil && relative != ".." && !strings.HasPrefix(relative, ".."+string(filepath.Separator))
}

type Direct struct {
	MQTT              MQTT              `yaml:"mqtt"`
	Project           string            `yaml:"project"`
	Topics            []string          `yaml:"topics"`
	QoS               *byte             `yaml:"qos,omitempty"`
	RawLayouts        map[string]string `yaml:"raw_layouts,omitempty"`
	ArchiveLateWindow time.Duration     `yaml:"archivetime,omitempty"`
	MaxPast           time.Duration     `yaml:"max_past"`
	MaxFuture         time.Duration     `yaml:"max_future"`
}

func (d *Direct) SubscriptionQoS() byte {
	if d.QoS == nil {
		return 1
	}
	return *d.QoS
}

var stationTopicAddress = regexp.MustCompile(`^[0-9A-Fa-f]{1,2}/[0-9A-Fa-f]{1,4}/[0-9A-Fa-f]{1,8}$`)

func read(path string, data []byte, dest any) (func(string) string, error) {
	path, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}

	parser := yaml.NewDecoder(bytes.NewReader(data))
	parser.KnownFields(true)
	if err := parser.Decode(dest); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	var extra any
	switch err := parser.Decode(&extra); {
	case errors.Is(err, io.EOF):
	case err == nil:
		return nil, fmt.Errorf("%s: multiple YAML documents are not supported", path)
	default:
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	return func(value string) string {
		if value == "" || filepath.IsAbs(value) {
			return value
		}
		return filepath.Join(filepath.Dir(path), value)
	}, nil
}

func LoadServer(path string) (Server, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return Server{}, err
	}
	return ParseServer(path, data)
}

func ParseServer(path string, data []byte) (Server, error) {
	cfg := Server{MQTTQueueMiB: DefaultMQTTQueueMiB, JOPENSQueue: DefaultJOPENSQueue, ID: "center", Listen: "127.0.0.1:8080", OnlineFor: time.Minute, FrameCacheMiB: DefaultFrameCacheMiB}
	configPath, err := filepath.Abs(path)
	if err != nil {
		return cfg, err
	}
	resolve, err := read(configPath, data, &cfg)
	if err != nil {
		return cfg, err
	}
	cfg.ConfigPath = configPath
	if cfg.Database == "" || cfg.Storage == "" || cfg.OnlineFor <= 0 || cfg.Direct == nil {
		return cfg, errors.New("database, storage, positive online and direct MQTT collection are required")
	}
	if err := cfg.ValidateQueues(); err != nil {
		return cfg, err
	}
	if !cfg.FrameCacheMiB.Valid() {
		return cfg, fmt.Errorf("MemoryCache must be an integer from 1 to %d", maxFrameCacheMiB)
	}
	if strings.TrimSpace(cfg.Admin.Username) == "" || strings.TrimSpace(cfg.Admin.Password) == "" {
		if strings.TrimSpace(cfg.Admin.Username) == "" {
			cfg.Admin.Username = "admin"
		}
		cfg.Admin.Password = ""
		cfg.Admin.TemporaryPassword = rand.Text()
	}
	if strings.Contains(cfg.Admin.Username, ":") {
		return cfg, errors.New("webadmin.username cannot contain ':'")
	}
	cfg.Database, cfg.Storage = resolve(cfg.Database), resolve(cfg.Storage)
	cfg.ArchiveTargets, err = NormalizeArchiveTargets(cfg.Storage, cfg.ArchiveTargets)
	if err != nil {
		return cfg, err
	}
	direct := cfg.Direct
	if direct.SubscriptionQoS() > 1 {
		return cfg, errors.New("direct.qos must be 0 or 1")
	}
	direct.MQTT = direct.MQTT.WithDefaults()
	if err := direct.MQTT.ValidateSession(); err != nil {
		return cfg, err
	}
	if !protocol.ValidName(cfg.ID) || strings.TrimSpace(cfg.Listen) == "" {
		return cfg, errors.New("invalid server id or listen address")
	}
	_, port, splitErr := net.SplitHostPort(cfg.Listen)
	number, portErr := strconv.ParseUint(port, 10, 16)
	if splitErr != nil || portErr != nil || number == 0 {
		return cfg, errors.New("监听地址应为 host:port，端口范围为 1–65535")
	}
	if direct.MQTT.Broker != "" && !ValidMQTTBroker(direct.MQTT.Broker) {
		return cfg, errors.New("invalid direct.mqtt.broker address or transport")
	}
	if direct.Project == "" {
		direct.Project = "Default"
	}
	if !protocol.ValidName(direct.Project) {
		return cfg, errors.New("invalid direct MQTT project")
	}
	if len(direct.Topics) > 64 {
		return cfg, errors.New("at most 64 MQTT topics are allowed")
	}
	if len(direct.Topics) == 0 {
		direct.Topics = []string{"+/+/+/U"}
	}
	for _, topic := range direct.Topics {
		if len(topic) > 256 || !protocol.ValidMQTTFilter(topic) {
			return cfg, fmt.Errorf("invalid MQTT topic filter %q", topic)
		}
	}
	if direct.MaxPast == 0 {
		direct.MaxPast = 30 * 24 * time.Hour
	}
	if direct.MaxFuture == 0 {
		direct.MaxFuture = 5 * time.Minute
	}
	if direct.ArchiveLateWindow == 0 {
		direct.ArchiveLateWindow = 24 * time.Hour
	}
	if direct.ArchiveLateWindow < time.Hour || direct.MaxPast < time.Hour || direct.MaxFuture < 0 {
		return cfg, errors.New("invalid direct collection time windows")
	}
	layouts := make(map[string]string, len(direct.RawLayouts))
	for address, layout := range direct.RawLayouts {
		if !stationTopicAddress.MatchString(address) || (layout != "blocked" && layout != "interleaved") {
			return cfg, fmt.Errorf("invalid direct.raw_layouts entry for %q", address)
		}
		address = strings.ToUpper(address)
		if _, exists := layouts[address]; exists {
			return cfg, fmt.Errorf("duplicate direct.raw_layouts entry for %q", address)
		}
		layouts[address] = layout
	}
	direct.RawLayouts = layouts
	if direct.MQTT.Broker != "" && (direct.MQTT.Username == "" || direct.MQTT.Password == "") {
		return cfg, errors.New("direct.mqtt.username and direct.mqtt.password are required")
	}
	return cfg, nil
}

// DurationText uses the largest whole unit without rounding the configured time.
func DurationText(d time.Duration) string {
	switch {
	case d == 0:
		return "0s"
	case d%time.Hour == 0:
		return strconv.FormatInt(int64(d/time.Hour), 10) + "h"
	case d%time.Minute == 0:
		return strconv.FormatInt(int64(d/time.Minute), 10) + "m"
	case d%time.Second == 0:
		return strconv.FormatInt(int64(d/time.Second), 10) + "s"
	default:
		return strings.TrimRight(fmt.Sprintf("%d.%09d", d/time.Second, d%time.Second), "0") + "s"
	}
}

func setDurations(root, direct *yaml.Node, cfg Server) error {
	if err := setScalar(root, "online", DurationText(cfg.OnlineFor)); err != nil {
		return err
	}
	for key, d := range map[string]time.Duration{
		"archivetime": cfg.Direct.ArchiveLateWindow,
		"max_past":    cfg.Direct.MaxPast,
		"max_future":  cfg.Direct.MaxFuture,
	} {
		if err := setScalar(direct, key, DurationText(d)); err != nil {
			return err
		}
	}
	return nil
}

// Initialize creates a private configuration only on first use.
func Initialize(path string, docker bool) (Server, string, error) {
	cfg, err := LoadServer(path)
	if !os.IsNotExist(err) {
		return cfg, cfg.Admin.TemporaryPassword, err
	}
	cfg = Server{
		ID: "SacManager", Listen: "127.0.0.1:8080",
		Database: "../data/manager.db", Storage: "../storage",
		OnlineFor: time.Minute, FrameCacheMiB: DefaultFrameCacheMiB, MQTTQueueMiB: DefaultMQTTQueueMiB, JOPENSQueue: DefaultJOPENSQueue,
		Admin: AdminAuth{Username: "admin"},
		Direct: &Direct{
			Project: "Default", Topics: []string{"+/+/+/U"},
			MaxPast: 720 * time.Hour, MaxFuture: 5 * time.Minute, ArchiveLateWindow: 24 * time.Hour,
		},
	}
	if docker {
		cfg.Listen = "0.0.0.0:8080"
		cfg.Database = "/data/manager.db"
		cfg.Storage = "/storage"
	}
	var root yaml.Node
	if err := root.Encode(cfg); err != nil {
		return Server{}, "", err
	}
	if err := setDurations(&root, mappingValue(&root, "direct"), cfg); err != nil {
		return Server{}, "", err
	}
	data, err := yaml.Marshal(&root)
	if err != nil {
		return Server{}, "", err
	}
	if err = os.MkdirAll(filepath.Dir(path), 0750); err != nil {
		return Server{}, "", err
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return Server{}, "", err
	}
	_, err = f.Write(data)
	err = errors.Join(err, f.Close())
	if err != nil {
		os.Remove(path)
		return Server{}, "", err
	}
	cfg, err = LoadServer(path)
	return cfg, cfg.Admin.TemporaryPassword, err
}

func SaveSystemSettings(cfg Server) error {
	data, err := RenderSettings(cfg)
	if err != nil {
		return err
	}
	return WriteSettings(cfg.ConfigPath, data)
}

func RenderSettings(cfg Server) ([]byte, error) {
	if cfg.ConfigPath == "" || cfg.Direct == nil {
		return nil, errors.New("server config path and direct MQTT settings are required")
	}
	if !cfg.FrameCacheMiB.Valid() {
		return nil, fmt.Errorf("MemoryCache must be an integer from 1 to %d", maxFrameCacheMiB)
	}
	data, err := os.ReadFile(cfg.ConfigPath)
	if err != nil {
		return nil, err
	}
	var document yaml.Node
	if err := yaml.Unmarshal(data, &document); err != nil {
		return nil, fmt.Errorf("%s: %w", cfg.ConfigPath, err)
	}
	if len(document.Content) != 1 || document.Content[0].Kind != yaml.MappingNode {
		return nil, errors.New("server config must contain a YAML mapping")
	}
	root := document.Content[0]
	if err := setScalar(root, "storage", cfg.Storage); err != nil {
		return nil, err
	}
	if err := cfg.ValidateQueues(); err != nil {
		return nil, err
	}
	if cfg.IOProfile != "" || mappingValue(root, "io_profile") != nil {
		if err := setScalar(root, "io_profile", cfg.IOProfile); err != nil {
			return nil, err
		}
	}
	if cfg.ArchiveMiB != 0 || mappingValue(root, "archive_mib_s") != nil {
		if err := setScalar(root, "archive_mib_s", cfg.ArchiveMiB); err != nil {
			return nil, err
		}
	}
	if err := setScalar(root, "mqtt_queue_mib", cfg.MQTTQueueMiB); err != nil {
		return nil, err
	}
	if err := setScalar(root, "jopens_queue_packets", cfg.JOPENSQueue); err != nil {
		return nil, err
	}
	if cfg.FrameCacheMiB != DefaultFrameCacheMiB || mappingValue(root, "MemoryCache") != nil {
		if err := setScalar(root, "MemoryCache", cfg.FrameCacheMiB); err != nil {
			return nil, err
		}
	}
	if len(cfg.ArchiveTargets) != 0 || mappingValue(root, "archive_targets") != nil {
		var targets yaml.Node
		if err := targets.Encode(cfg.ArchiveTargets); err != nil {
			return nil, err
		}
		if existing := mappingValue(root, "archive_targets"); existing != nil {
			*existing = targets
		} else {
			root.Content = append(root.Content, &yaml.Node{Kind: yaml.ScalarNode, Value: "archive_targets"}, &targets)
		}
	}
	direct, err := ensureMapping(root, "direct")
	if err != nil {
		return nil, err
	}
	if node := mappingValue(root, "webadmin"); node != nil && node.Tag == "!!null" {
		*node = yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	}
	admin, err := ensureMapping(root, "webadmin")
	if err != nil {
		return nil, err
	}
	for key, value := range map[string]any{"username": cfg.Admin.Username, "password": cfg.Admin.Password} {
		if err = setScalar(admin, key, value); err != nil {
			return nil, err
		}
	}
	for key, value := range map[string]any{"id": cfg.ID, "listen": cfg.Listen} {
		if err = setScalar(root, key, value); err != nil {
			return nil, err
		}
	}
	if node := mappingValue(root, "database"); node == nil || (node.Value != cfg.Database && filepath.Join(filepath.Dir(cfg.ConfigPath), node.Value) != cfg.Database) {
		if err = setScalar(root, "database", cfg.Database); err != nil {
			return nil, err
		}
	}
	if err = setScalar(direct, "project", cfg.Direct.Project); err != nil {
		return nil, err
	}
	if cfg.Direct.QoS != nil || mappingValue(direct, "qos") != nil {
		if err = setScalar(direct, "qos", cfg.Direct.SubscriptionQoS()); err != nil {
			return nil, err
		}
	}
	if len(cfg.Direct.RawLayouts) > 0 || mappingValue(direct, "raw_layouts") != nil {
		layouts, err := ensureMapping(direct, "raw_layouts")
		if err != nil {
			return nil, err
		}
		if err = layouts.Encode(cfg.Direct.RawLayouts); err != nil {
			return nil, err
		}
	}
	mqtt, err := ensureMapping(direct, "mqtt")
	if err != nil {
		return nil, err
	}
	session := cfg.Direct.MQTT.WithDefaults()
	for key, value := range map[string]any{
		"broker":             cfg.Direct.MQTT.Broker,
		"username":           cfg.Direct.MQTT.Username,
		"password":           cfg.Direct.MQTT.Password,
		"client_id":          session.ClientID,
		"keep_alive_seconds": session.KeepAliveSeconds,
		"reconnect_seconds":  session.ReconnectSeconds,
	} {
		if err := setScalar(mqtt, key, value); err != nil {
			return nil, err
		}
	}
	if err := setSequence(direct, "topics", cfg.Direct.Topics); err != nil {
		return nil, err
	}
	if err := setDurations(root, direct, cfg); err != nil {
		return nil, err
	}
	updated, err := yaml.Marshal(&document)
	if err != nil {
		return nil, err
	}
	if _, err = ParseServer(cfg.ConfigPath, updated); err != nil {
		return nil, err
	}
	return updated, nil
}

func WriteSettings(path string, updated []byte) error {
	info, err := os.Stat(path)
	mode := os.FileMode(0600)
	if err == nil {
		mode = info.Mode().Perm()
	} else if !os.IsNotExist(err) {
		return err
	}
	temp, err := os.CreateTemp(filepath.Dir(path), ".server-config-*.tmp")
	if err != nil {
		return err
	}
	tempPath := temp.Name()
	defer os.Remove(tempPath)
	if err = temp.Chmod(mode); err == nil {
		_, err = temp.Write(updated)
	}
	if err == nil {
		err = temp.Sync()
	}
	if closeErr := temp.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	if err = os.Rename(tempPath, path); err != nil {
		return err
	}
	if runtime.GOOS == "windows" {
		return nil
	}
	dir, err := os.Open(filepath.Dir(path))
	if err != nil {
		return err
	}
	return errors.Join(dir.Sync(), dir.Close())
}

func mappingValue(node *yaml.Node, key string) *yaml.Node {
	if node.Kind != yaml.MappingNode {
		return nil
	}
	for i := 0; i+1 < len(node.Content); i += 2 {
		if node.Content[i].Value == key {
			return node.Content[i+1]
		}
	}
	return nil
}

func ensureMapping(node *yaml.Node, key string) (*yaml.Node, error) {
	value := mappingValue(node, key)
	if value != nil {
		if value.Kind != yaml.MappingNode {
			return nil, fmt.Errorf("server config field %q must be a mapping", key)
		}
		return value, nil
	}
	value = &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	node.Content = append(node.Content,
		&yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: key},
		value,
	)
	return value, nil
}

func setScalar(node *yaml.Node, key string, value any) error {
	if node.Kind != yaml.MappingNode {
		return fmt.Errorf("server config field %q must be a mapping", key)
	}
	var scalar yaml.Node
	if err := scalar.Encode(value); err != nil {
		return err
	}
	if existing := mappingValue(node, key); existing != nil {
		if existing.Tag != scalar.Tag {
			existing.Style = 0
		}
		existing.Kind, existing.Tag, existing.Value = scalar.Kind, scalar.Tag, scalar.Value
		existing.Content = nil
		return nil
	}
	node.Content = append(node.Content,
		&yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: key},
		&scalar,
	)
	return nil
}

func setSequence(node *yaml.Node, key string, values []string) error {
	if node.Kind != yaml.MappingNode {
		return fmt.Errorf("server config field %q must be a mapping", key)
	}
	sequence := mappingValue(node, key)
	if sequence == nil {
		sequence = &yaml.Node{Kind: yaml.SequenceNode, Tag: "!!seq"}
		node.Content = append(node.Content,
			&yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: key},
			sequence,
		)
	} else if sequence.Kind != yaml.SequenceNode {
		return fmt.Errorf("server config field %q must be a sequence", key)
	}
	sequence.Content = sequence.Content[:0]
	for _, value := range values {
		sequence.Content = append(sequence.Content, &yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: value})
	}
	return nil
}
