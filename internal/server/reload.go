package server

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"sync"
	"time"

	"github.com/fsnotify/fsnotify"
	"sacmanager/internal/broker"
	"sacmanager/internal/config"
)

type instance struct {
	server  *Server
	handler http.Handler
	cancel  context.CancelFunc
	done    chan struct{}
	err     error
}

// Config writes are serialized. Resource users only drain for a database,
// project or storage switch. Downloads unpin after opening the final file.
type controller struct {
	sync.RWMutex // serializes configuration operations only
	resources    sync.RWMutex
	web          fs.FS
	cfg          config.Server
	current      *instance
	previous     *config.Server
	revision     uint64
	reloadError  string
	file         []byte
	seen         []byte
	httpd        *http.Server
	closing      bool
	shutdown     context.CancelFunc
	fatal        chan error
	spaceProbe   func(string) (uint64, uint64, error)
}

type releaseKey struct{}

func releaseResources(r *http.Request) {
	if release, ok := r.Context().Value(releaseKey{}).(func()); ok {
		release()
	}
}

func (ctl *controller) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	path := r.URL.Path
	switch {
	case r.Method == "PUT" && (path == "/api/settings" || path == "/api/admin/password"), path == "/api/storage/confirm-volume":
		ctl.Lock()
		defer ctl.Unlock()
	case path == "/api/settings" || path == "/api/settings/mqtt-test":
		ctl.RLock()
		defer ctl.RUnlock()
	default:
		if !ctl.resources.TryRLock() {
			http.Error(w, "正在切换采集资源，请重试", 503)
			return
		}
		release := sync.OnceFunc(ctl.resources.RUnlock)
		defer release()
		r = r.WithContext(context.WithValue(r.Context(), releaseKey{}, release))
	}
	if ctl.closing || ctl.current == nil {
		http.Error(w, "service unavailable", 503)
		return
	}
	ctl.current.handler.ServeHTTP(w, r)
}

func (ctl *controller) fail(err error) {
	select {
	case ctl.fatal <- err:
	default:
	}
}

func (ctl *controller) start(cfg config.Server) error {
	ctx, cancel := context.WithCancel(context.Background())
	inst := &instance{cancel: cancel, done: make(chan struct{})}
	ready := make(chan struct{})
	go func() {
		inst.err = storageFailure(ctl.workers(ctx, cfg, inst, ready))
		close(inst.done)
	}()
	select {
	case <-ready:
		ctl.current = inst
		return nil
	case <-inst.done:
		cancel()
		return inst.err
	}
}

func (ctl *controller) stop() error {
	inst := ctl.current
	ctl.current = nil
	if inst == nil {
		return nil
	}
	inst.cancel()
	<-inst.done
	return inst.err
}

func (ctl *controller) serve(l net.Listener) {
	old := ctl.httpd
	srv := &http.Server{Handler: ctl, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, IdleTimeout: 45 * time.Second}
	ctl.httpd = srv
	go func() {
		if err := srv.Serve(l); err != nil && !errors.Is(err, http.ErrServerClosed) {
			ctl.fail(err)
		}
	}()
	log.Printf("Web listening on %s", l.Addr())
	if old != nil {
		// Shutdown closes the previous listener but lets the saving request finish.
		go func() { _ = old.Shutdown(context.Background()) }()
	}
}

// Keep a pending reset usable across unrelated edits during this process.
func (ctl *controller) parse(raw []byte) (config.Server, error) {
	next, err := config.ParseServer(ctl.cfg.ConfigPath, raw)
	if err == nil && next.Admin.TemporaryPassword != "" && ctl.cfg.Admin.TemporaryPassword != "" {
		next.Admin.TemporaryPassword = ctl.cfg.Admin.TemporaryPassword
	}
	return next, err
}

func Run(ctx context.Context, cfg config.Server, web fs.FS) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	ctl := &controller{cfg: cfg, web: web, shutdown: cancel, fatal: make(chan error, 1)}
	if cfg.ConfigPath != "" {
		raw, err := os.ReadFile(cfg.ConfigPath)
		if err != nil {
			return err
		}
		cfg, err = ctl.parse(raw)
		if err != nil {
			return err
		}
		ctl.cfg, ctl.file, ctl.seen = cfg, raw, raw
		ctl.loadBackup()
	}
	ctl.revision = uint64(time.Now().UnixMilli())
	l, err := net.Listen("tcp", cfg.Listen)
	if err != nil {
		return err
	}
	if err = ctl.startOrPause(cfg); err != nil {
		l.Close()
		return err
	}
	ctl.serve(l)
	var events <-chan fsnotify.Event
	var failures <-chan error
	if cfg.ConfigPath != "" {
		watcher, watchErr := fsnotify.NewWatcher()
		if watchErr == nil {
			defer watcher.Close()
			watchErr = watcher.Add(filepath.Dir(cfg.ConfigPath))
			events, failures = watcher.Events, watcher.Errors
		}
		if watchErr != nil {
			log.Printf("configuration notifications unavailable: %v", watchErr)
		}
	}
	// Watch the parent so atomic file replacements are detected too.
	recheck := time.NewTimer(time.Second)
	defer recheck.Stop()
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
loop:
	for {
		select {
		case <-ctx.Done():
			break loop
		case err = <-ctl.fatal:
			break loop
		case event, ok := <-events:
			if !ok {
				events = nil
			} else if event.Name == cfg.ConfigPath {
				recheck.Reset(500 * time.Millisecond)
			}
		case _, ok := <-failures:
			if !ok {
				failures = nil
			} else {
				recheck.Reset(time.Second)
			}
		case <-recheck.C:
			ctl.Lock()
			ctl.poll()
			ctl.Unlock()
			recheck.Reset(time.Minute)
		case <-ticker.C:
			ctl.Lock()
			if inst := ctl.current; inst != nil {
				select {
				case <-inst.done:
					if !errors.Is(inst.err, errBufferPaused) {
						ctl.Unlock()
						break loop
					}
					ctl.resources.Lock()
					inst.cancel()
					ctl.pauseBuffer(inst.err)
					ctl.resources.Unlock()
				default:
				}
			}
			ctl.Unlock()
		}
	}
	ctl.Lock()
	ctl.resources.Lock()
	ctl.closing = true
	ctl.resources.Unlock()
	srv := ctl.httpd
	ctl.Unlock()
	deadline, finish := context.WithTimeout(context.Background(), 10*time.Second)
	defer finish()
	shutdownErr := srv.Shutdown(deadline)
	if shutdownErr != nil {
		_ = srv.Close()
	}
	ctl.Lock()
	defer ctl.Unlock()
	ctl.resources.Lock()
	defer ctl.resources.Unlock()
	return errors.Join(err, shutdownErr, ctl.stop())
}

func (ctl *controller) poll() {
	if ctl.current != nil && ctl.current.server.paused != nil {
		return
	}
	if ctl.cfg.ConfigPath == "" {
		return
	}
	raw, err := os.ReadFile(ctl.cfg.ConfigPath)
	if err != nil || bytes.Equal(raw, ctl.seen) {
		return
	}
	ctl.seen = raw
	cfg, err := ctl.parse(raw)
	if err != nil {
		ctl.reloadError = "配置文件校验失败，继续使用原设置。请检查 YAML。"
		if e := ctl.restoreYAML(raw); e != nil {
			log.Print(e)
		}
		log.Print("Invalid configuration, keeping active settings")
		return
	}
	previous := ctl.cfg.Admin
	if err = ctl.commit(cfg, raw, "yaml"); err != nil {
		ctl.reloadError = "外部配置未能应用，继续使用原设置。请检查服务日志。"
		log.Printf("Configuration change rejected: %v", err)
		return
	}
	if cfg.Admin.TemporaryPassword != "" && cfg.Admin != previous {
		log.Printf("Initial admin password (change on first login): %s", cfg.Admin.TemporaryPassword)
	}
}

// save runs under the exclusive request lock. Reject stale forms if an editor
// has changed the file since the last successful reload.
func (ctl *controller) save(cfg config.Server) error {
	raw, err := config.RenderSettings(cfg)
	if err != nil {
		return err
	}
	next, err := ctl.parse(raw)
	if err != nil {
		return err
	}
	disk, err := os.ReadFile(cfg.ConfigPath)
	if err != nil {
		return err
	}
	if !bytes.Equal(disk, ctl.file) {
		return errors.New("配置文件有未应用的修改，请检查文件后重试")
	}
	return ctl.commit(next, raw, "web")
}

func (ctl *controller) apply(next config.Server) error {
	prev := ctl.cfg
	if ctl.current != nil && ctl.current.server.paused != nil {
		prev.Admin = next.Admin
		if !reflect.DeepEqual(prev, next) {
			return errors.New("请先恢复缓冲目录")
		}
		ctl.current.server.admin.Store(&next.Admin)
		ctl.cfg = next
		return nil
	}
	if reflect.DeepEqual(prev, next) {
		return nil
	}
	for _, target := range next.ArchiveTargets {
		if target.Paused {
			continue
		}
		known := false
		for _, old := range prev.ArchiveTargets {
			if old.Path == target.Path {
				known = true
				break
			}
		}
		if !known {
			if e := checkWritable(target.Path); e != nil {
				return fmt.Errorf("归档位置 %s 写入检查失败: %w", target.ID, e)
			}
		}
	}
	if next.Direct.MQTT.Broker != "" && next.Direct.MQTT != prev.Direct.MQTT && ctl.current.server.mqttSession.Subscribed() {
		// Verify the new endpoint before interrupting a working persistent session.
		if e := broker.TestConnection(context.Background(), next.Direct.MQTT); e != nil {
			return e
		}
	}
	var listener net.Listener
	rebound := false
	var err error
	if prev.Storage != next.Storage && prev.Database == next.Database {
		if err = ctl.current.server.checkBuffer(); err != nil {
			return err
		}
	}
	if prev.Listen != next.Listen {
		if os.Getenv("SAC_DOCKER") == "1" {
			return errors.New("容器内监听地址固定，请修改 Compose 的宿主机端口映射")
		}
		listener, err = net.Listen("tcp", next.Listen)
		_, oldPort, _ := net.SplitHostPort(prev.Listen)
		_, newPort, splitErr := net.SplitHostPort(next.Listen)
		if err != nil && splitErr == nil && oldPort == newPort && ctl.httpd != nil {
			// Wildcard and specific bindings on the same port may overlap. Close
			// only the listener, allowing the in-flight request to return normally.
			ctx, cancel := context.WithCancel(context.Background())
			cancel()
			_ = ctl.httpd.Shutdown(ctx)
			rebound = true
			listener, err = net.Listen("tcp", next.Listen)
		}
		defer func() {
			if err == nil {
				return
			}
			if listener != nil {
				listener.Close()
			}
			if rebound {
				old, e := net.Listen("tcp", prev.Listen)
				if e != nil {
					ctl.fail(e)
					return
				}
				ctl.serve(old)
			}
		}()
		if err != nil {
			return err
		}
	}
	mqttChanged := prev.Direct.MQTT != next.Direct.MQTT || !reflect.DeepEqual(prev.Direct.Topics, next.Direct.Topics) ||
		prev.Direct.SubscriptionQoS() != next.Direct.SubscriptionQoS()
	waitMQTT := func() error {
		if !mqttChanged || next.Direct.MQTT.Broker == "" || ctl.current.server.ingestPause.Load() != nil {
			return nil
		}
		session := ctl.current.server.mqttSession.Load()
		if session == nil {
			return errors.New("MQTT 会话初始化失败")
		}
		return session.WaitReady()
	}
	if prev.Database == next.Database && prev.Storage == next.Storage && prev.Direct.Project == next.Direct.Project {
		s := ctl.current.server
		if mqttChanged {
			if err = s.switchMQTT(next); err == nil {
				err = waitMQTT()
			}
			if err != nil {
				if rollback := s.switchMQTT(prev); rollback != nil {
					return errors.Join(err, rollback)
				}
				if previous := s.mqttSession.Load(); previous != nil {
					if rollback := previous.WaitReady(); rollback != nil {
						return errors.Join(err, fmt.Errorf("原 MQTT 设置已恢复，正在重连: %w", rollback))
					}
				}
				return err
			}
		}
		s.publish(next)
		s.admin.Store(&next.Admin)
		if !reflect.DeepEqual(prev.ArchiveTargets, next.ArchiveTargets) {
			s.archives.update(next.ArchiveTargets)
		}
		if prev.FrameCacheMiB != next.FrameCacheMiB {
			s.resizeFrameCache(int64(next.FrameCacheMiB) << 20)
		}
	} else {
		ctl.resources.Lock()
		defer ctl.resources.Unlock()
		err = ctl.stop()
		if err == nil && prev.Storage != next.Storage && prev.Database == next.Database {
			err = verifyMove(prev.Storage, next.Storage)
		}
		if err == nil {
			err = ctl.start(next)
		}
		if err == nil {
			err = waitMQTT()
		}
		if err != nil {
			if ctl.current != nil {
				err = errors.Join(err, ctl.stop())
			}
			if restore := ctl.startOrPause(prev); restore != nil {
				ctl.fail(fmt.Errorf("restore configuration: %w", restore))
			}
			return err
		}
	}
	if listener != nil {
		ctl.serve(listener)
	}
	ctl.cfg = next
	return nil
}
