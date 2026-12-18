package server

import (
	"bytes"
	"errors"
	"fmt"
	"log"
	"os"
	"reflect"

	"sacmanager/internal/config"
)

// Only recover malformed or missing YAML. A missing mount or a busy port
// must never cause a silent switch to another storage location.
func Initialize(path string, docker bool) (config.Server, string, error) {
	cfg, err := config.LoadServer(path)
	if err == nil {
		return cfg, cfg.Admin.TemporaryPassword, nil
	}
	var pathErr *os.PathError
	if errors.As(err, &pathErr) && !os.IsNotExist(err) {
		return config.Server{}, "", err
	}

	raw, readErr := os.ReadFile(path + ".bak")
	if readErr == nil {
		if _, e := config.ParseServer(path, raw); e != nil {
			return config.Server{}, "", fmt.Errorf("invalid backup: %w", e)
		}
		if e := config.WriteSettings(path, raw); e != nil {
			return config.Server{}, "", e
		}
		log.Print("主配置缺失或无效，已从 .bak 恢复")
	} else if !os.IsNotExist(readErr) {
		return config.Server{}, "", readErr
	}
	return config.Initialize(path, docker)
}

func (ctl *controller) loadBackup() {
	raw, err := os.ReadFile(ctl.cfg.ConfigPath + ".bak")
	if err != nil {
		if !os.IsNotExist(err) {
			log.Printf("无法读取配置备份: %v", err)
		}
		return
	}
	prev, err := config.ParseServer(ctl.cfg.ConfigPath, raw)
	if err != nil {
		log.Print("无法读取配置备份")
		return
	}
	prev.Admin = ctl.cfg.Admin
	if !reflect.DeepEqual(prev, ctl.cfg) {
		ctl.previous = &prev
	}
}

// Never overwrite an editor's newer change during recovery.
func (ctl *controller) restoreYAML(rejected []byte) error {
	path := ctl.cfg.ConfigPath
	disk, err := os.ReadFile(path)
	if err != nil || !bytes.Equal(disk, rejected) {
		return err
	}
	if err = config.WriteSettings(path, ctl.file); err == nil {
		ctl.seen = ctl.file
	}
	return err
}

func (ctl *controller) commit(next config.Server, raw []byte, source string) (err error) {
	old := ctl.cfg
	path := old.ConfigPath
	applied := false
	defer func() {
		if err == nil {
			log.Printf("configuration %s applied", source)
			return
		}
		if applied {
			if restore := ctl.apply(old); restore != nil {
				ctl.fail(fmt.Errorf("cannot restore live configuration: %w", restore))
				err = errors.Join(err, restore)
			}
		}
		if source == "yaml" || applied {
			err = errors.Join(err, ctl.restoreYAML(raw))
		}
		log.Printf("configuration %s rejected", source)
	}()
	if err = ctl.apply(next); err != nil {
		return err
	}
	applied = true
	disk, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	expected := ctl.file
	if source == "yaml" {
		expected = raw
	}
	if !bytes.Equal(disk, expected) {
		return errors.New("配置文件已修改，请刷新后重试")
	}

	// Keep the last distinct service configuration across password changes.
	prev := old
	prev.Admin = next.Admin
	changed := !reflect.DeepEqual(prev, next)
	if !changed && ctl.previous != nil {
		prev = *ctl.previous
		prev.Admin = next.Admin
	}
	if changed || next.Admin != old.Admin {
		backup := ctl.file
		if next.Admin != old.Admin {
			backup, err = config.RenderSettings(prev)
			if err != nil {
				return err
			}
		}
		if err = config.WriteSettings(path+".bak", backup); err != nil {
			return err
		}
	}
	if source != "yaml" {
		if err = config.WriteSettings(path, raw); err != nil {
			return err
		}
	}
	if changed || ctl.previous != nil {
		ctl.previous = &prev
	}
	if changed {
		ctl.revision++
	}
	ctl.file, ctl.seen = raw, raw
	ctl.reloadError = ""
	return nil
}
