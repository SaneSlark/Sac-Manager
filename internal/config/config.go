package config

import (
	"bytes"
	"errors"
	"fmt"
	"io"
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
	Broker   string `yaml:"broker"`
	Username string `yaml:"username"`
	Password string `yaml:"password"`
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
	Username string `yaml:"username"`
	Password string `yaml:"password"`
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
		return errors.New("frame_cache_mib must be an integer")
	}
	var value int64
	if err := node.Decode(&value); err != nil {
		return err
	}
	*size = FrameCacheMiB(value)
	return nil
}

type Server struct {
	ID             string          `yaml:"id"`
	Listen         string          `yaml:"listen"`
	Database       string          `yaml:"database"`
	Storage        string          `yaml:"storage"`
	ArchiveTargets []ArchiveTarget `yaml:"archive_targets,omitempty"`
	ConfigPath     string          `yaml:"-"`
	OnlineFor      time.Duration   `yaml:"online"`
	FrameCacheMiB  FrameCacheMiB   `yaml:"frame_cache_mib"`
	Admin          AdminAuth       `yaml:"webadmin"`
	Direct         *Direct         `yaml:"direct"`
}

type ArchiveTarget struct {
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
	ChannelMapping    string            `yaml:"channel_mapping"`
	RawLayout         string            `yaml:"raw_layout"`
	RawLayouts        map[string]string `yaml:"raw_layouts"`
	ArchiveLateWindow time.Duration     `yaml:"archive_late_window,omitempty"`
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

func read(path string, dest any) (func(string) string, error) {
	path, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(path)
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
	cfg := Server{ID: "center", Listen: "127.0.0.1:8080", OnlineFor: time.Minute, FrameCacheMiB: DefaultFrameCacheMiB}
	configPath, err := filepath.Abs(path)
	if err != nil {
		return cfg, err
	}
	resolve, err := read(configPath, &cfg)
	if err != nil {
		return cfg, err
	}
	cfg.ConfigPath = configPath
	if cfg.Database == "" || cfg.Storage == "" || cfg.OnlineFor <= 0 || cfg.Direct == nil {
		return cfg, errors.New("database, storage, positive online and direct MQTT collection are required")
	}
	if !cfg.FrameCacheMiB.Valid() {
		return cfg, fmt.Errorf("frame_cache_mib must be an integer from 1 to %d", maxFrameCacheMiB)
	}
	if cfg.Admin.Username == "" || cfg.Admin.Password == "" {
		return cfg, errors.New("webadmin.username and webadmin.password are required")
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
	if !ValidMQTTBroker(direct.MQTT.Broker) {
		return cfg, errors.New("invalid direct.mqtt.broker address or transport")
	}
	if direct.Project == "" {
		direct.Project = "Default"
	}
	if len(direct.Topics) == 0 {
		direct.Topics = []string{"+/+/+/U"}
	}
	for _, topic := range direct.Topics {
		if !protocol.ValidMQTTFilter(topic) {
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
		direct.ArchiveLateWindow = direct.MaxPast
	}
	if direct.ArchiveLateWindow < time.Hour || direct.MaxPast < time.Hour || direct.MaxFuture < 0 {
		return cfg, errors.New("invalid direct collection time windows")
	}
	if direct.ChannelMapping == "" {
		direct.ChannelMapping = "collector"
	}
	if direct.ChannelMapping != "collector" && direct.ChannelMapping != "protocol" {
		return cfg, errors.New("direct.channel_mapping must be collector or protocol")
	}
	if direct.RawLayout != "" && direct.RawLayout != "blocked" && direct.RawLayout != "interleaved" {
		return cfg, errors.New("direct.raw_layout must be blocked or interleaved")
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
	if direct.MQTT.Username == "" || direct.MQTT.Password == "" {
		return cfg, errors.New("direct.mqtt.username and direct.mqtt.password are required")
	}
	return cfg, nil
}

func SaveSystemSettings(cfg Server) error {
	if cfg.ConfigPath == "" || cfg.Direct == nil {
		return errors.New("server config path and direct MQTT settings are required")
	}
	if !cfg.FrameCacheMiB.Valid() {
		return fmt.Errorf("frame_cache_mib must be an integer from 1 to %d", maxFrameCacheMiB)
	}
	data, err := os.ReadFile(cfg.ConfigPath)
	if err != nil {
		return err
	}
	var document yaml.Node
	if err := yaml.Unmarshal(data, &document); err != nil {
		return fmt.Errorf("%s: %w", cfg.ConfigPath, err)
	}
	if len(document.Content) != 1 || document.Content[0].Kind != yaml.MappingNode {
		return errors.New("server config must contain a YAML mapping")
	}
	root := document.Content[0]
	if err := setScalar(root, "storage", cfg.Storage); err != nil {
		return err
	}
	if cfg.FrameCacheMiB != DefaultFrameCacheMiB || mappingValue(root, "frame_cache_mib") != nil {
		if err := setScalar(root, "frame_cache_mib", cfg.FrameCacheMiB); err != nil {
			return err
		}
	}
	if len(cfg.ArchiveTargets) != 0 || mappingValue(root, "archive_targets") != nil {
		var targets yaml.Node
		if err := targets.Encode(cfg.ArchiveTargets); err != nil {
			return err
		}
		if existing := mappingValue(root, "archive_targets"); existing != nil {
			*existing = targets
		} else {
			root.Content = append(root.Content, &yaml.Node{Kind: yaml.ScalarNode, Value: "archive_targets"}, &targets)
		}
	}
	direct, err := ensureMapping(root, "direct")
	if err != nil {
		return err
	}
	mqtt, err := ensureMapping(direct, "mqtt")
	if err != nil {
		return err
	}
	for key, value := range map[string]string{
		"broker":   cfg.Direct.MQTT.Broker,
		"username": cfg.Direct.MQTT.Username,
		"password": cfg.Direct.MQTT.Password,
	} {
		if err := setScalar(mqtt, key, value); err != nil {
			return err
		}
	}
	if err := setSequence(direct, "topics", cfg.Direct.Topics); err != nil {
		return err
	}
	if cfg.Direct.ArchiveLateWindow > 0 {
		if err := setScalar(direct, "archive_late_window", cfg.Direct.ArchiveLateWindow.String()); err != nil {
			return err
		}
	}
	if cfg.Direct.MaxPast > 0 && (cfg.Direct.MaxPast != 30*24*time.Hour || mappingValue(direct, "max_past") != nil) {
		if err := setScalar(direct, "max_past", cfg.Direct.MaxPast.String()); err != nil {
			return err
		}
	}
	updated, err := yaml.Marshal(&document)
	if err != nil {
		return err
	}
	info, err := os.Stat(cfg.ConfigPath)
	if err != nil {
		return err
	}
	temp, err := os.CreateTemp(filepath.Dir(cfg.ConfigPath), ".server-config-*.tmp")
	if err != nil {
		return err
	}
	tempPath := temp.Name()
	defer os.Remove(tempPath)
	if err = temp.Chmod(info.Mode().Perm()); err == nil {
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
	if err = os.Rename(tempPath, cfg.ConfigPath); err != nil {
		return err
	}
	if runtime.GOOS == "windows" {
		return nil
	}
	dir, err := os.Open(filepath.Dir(cfg.ConfigPath))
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
