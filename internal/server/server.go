package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"log"

	"os"
	"path/filepath"
	"runtime"
	"sync"
	"sync/atomic"
	"time"

	mqtt "github.com/eclipse/paho.mqtt.golang"
	"sacmanager/internal/broker"
	"sacmanager/internal/config"
	"sacmanager/internal/jopens"
	"sacmanager/internal/protocol"
	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func openDatabase(path string) (*sql.DB, error) {
	db, err := state.Open(path, "")
	if err != nil {
		return nil, err
	}
	var supported bool
	err = db.QueryRow(`SELECT (application_id=0x5341434D AND user_version=1)
		OR (application_id=0 AND user_version=0 AND NOT EXISTS (
			SELECT 1 FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*'))
		FROM pragma_application_id, pragma_user_version`).Scan(&supported)
	if err == nil && !supported {
		err = errors.New("数据库格式不受支持，请使用新数据库路径")
	}
	if err == nil {
		_, err = db.Exec("BEGIN;" + schema + "COMMIT;")
	}
	if err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

const schema = `
CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,project TEXT,source TEXT,name TEXT,relative TEXT,station TEXT,channel TEXT,start TEXT,delta REAL,points INTEGER,size INTEGER,sha TEXT,received INTEGER);
CREATE INDEX IF NOT EXISTS files_project_station ON files(project,station,received);
CREATE INDEX IF NOT EXISTS files_receipt ON files(received);
CREATE INDEX IF NOT EXISTS files_relative_source ON files(relative,source);
CREATE INDEX IF NOT EXISTS files_relative_nocase ON files(relative COLLATE NOCASE);
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS project_numbers(project TEXT PRIMARY KEY,number TEXT NOT NULL,deleted INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS project_active_number ON project_numbers(number) WHERE deleted=0;
CREATE TABLE IF NOT EXISTS project_stations(project TEXT NOT NULL,station TEXT NOT NULL,name TEXT NOT NULL,PRIMARY KEY(project,station));
CREATE INDEX IF NOT EXISTS project_stations_station ON project_stations(station,project);
CREATE TABLE IF NOT EXISTS buffer_volumes(root TEXT PRIMARY KEY, identity TEXT NOT NULL);
PRAGMA application_id=0x5341434D;
PRAGMA user_version=1;
`

type liveSession struct{ atomic.Pointer[broker.Session] }

func (m *liveSession) IsConnectionOpen() bool { c := m.Load(); return c != nil && c.IsConnectionOpen() }
func (m *liveSession) Subscribed() bool       { c := m.Load(); return c != nil && c.Subscribed() }

func (s *Server) runtimeConfig() config.Server {
	if p := s.live.Load(); p != nil {
		return *p
	}
	return s.cfg
}
func (s *Server) publish(cfg config.Server) {
	d := cfg.Direct
	if d.MQTT.Broker == "" {
		s.mqttSince.Store(0)
	} else {
		s.mqttSince.CompareAndSwap(0, time.Now().UnixNano())
	}
	s.collector.ConfigureIO(cfg.IOProfile, cfg.ArchiveMiB)
	s.collector.ResizeQueue(int64(cfg.MQTTQueueMiB) << 20)
	if s.jopens != nil {
		s.jopens.ResizeQueue(cfg.JOPENSQueue)
	}
	s.collector.UpdatePolicy(d.RawLayouts, d.MaxPast, d.MaxFuture, d.ArchiveLateWindow)
	s.activity.window.Store(int64(cfg.OnlineFor))
	s.live.Store(&cfg)
}

type Server struct {
	ingestPause      atomic.Pointer[string]
	paused           *bufferPause
	live             atomic.Pointer[config.Server]
	mqttSince        atomic.Int64
	collector        *wave.Collector
	checkBuffer      func() error
	mqttSession      *liveSession
	control          *controller
	admin            atomic.Pointer[config.AdminAuth]
	jopens           *jopens.Manager
	cfg              config.Server
	db               *sql.DB
	reader           *sql.DB
	mqttBroker       string
	switchMQTT       func(config.Server) error
	catalog          *fileCatalog
	settingsMu       sync.Mutex
	downloadMu       sync.Mutex
	requestShutdown  func()
	frameCacheStatus func() *wave.FrameCacheSnapshot
	ingestStatus     func() wave.IngestStats
	resizeFrameCache func(int64) <-chan struct{}
	activity         stationActivity
	overview         atomic.Pointer[archiveOverview]
	archives         *archiveManager
	archiveReadSlots sync.Map
}

func (ctl *controller) workers(ctx context.Context, cfg config.Server, inst *instance, ready chan<- struct{}) (runErr error) {
	if !protocol.ValidName(cfg.ID) {
		return fmt.Errorf("invalid server id")
	}
	if cfg.Direct == nil {
		return errors.New("direct MQTT collection is not configured")
	}
	dbDir := filepath.Dir(cfg.Database)
	if err := criticalSpace(dbDir); err != nil {
		return err
	}
	db, err := openDatabase(cfg.Database)
	if err != nil {
		return fmt.Errorf("打开数据库 %s: %w", cfg.Database, err)
	}
	defer db.Close()
	guard, err := prepareBuffer(db, cfg.Storage)
	if err != nil {
		return fmt.Errorf("%w: %w", errBufferPaused, err)
	}

	if err := initFileSummaries(db); err != nil {
		return fmt.Errorf("prepare archive index: %w", err)
	}
	if err := initFileCatalogQueue(db); err != nil {
		return fmt.Errorf("prepare SAC metadata catalog queue: %w", err)
	}
	catalog, err := openFileCatalog(cfg.Database + ".bolt")
	if err != nil {
		return fmt.Errorf("open SAC metadata catalog: %w", err)
	}
	defer catalog.close()
	if err := catalog.seed(db); err != nil {
		return fmt.Errorf("seed SAC metadata catalog: %w", err)
	}
	reader, err := state.OpenReader(cfg.Database)
	if err != nil {
		return err
	}
	defer reader.Close()
	checkpoint, err := state.OpenCheckpointer(cfg.Database, db)
	if err != nil {
		return fmt.Errorf("prepare SQLite checkpoint worker: %w", err)
	}
	defer checkpoint.Close()

	direct := cfg.Direct
	collector, err := wave.NewCollector(
		db,
		direct.Project,
		cfg.Storage,
		direct.RawLayouts,
		direct.MaxPast,
		direct.MaxFuture,
		int64(cfg.FrameCacheMiB)<<20,
	)
	if err != nil {
		return err
	}
	defer collector.Close()
	collector.CheckBuffer = guard
	collector.SetArchiveReader(reader)
	s := &Server{cfg: cfg, db: db, reader: reader, mqttBroker: direct.MQTT.Broker, catalog: catalog,
		frameCacheStatus: collector.FrameCacheStatus, ingestStatus: collector.CurrentIngestStats,
		resizeFrameCache: collector.ResizeFrameCache, archives: newArchiveManager(cfg.ArchiveTargets)}
	s.collector = collector
	s.checkBuffer = guard
	s.publish(cfg)
	s.activity.seen = make(map[wave.Station]int64)
	s.activity.pending = make(chan activityPacket, 256)
	stop, cancel := context.WithCancel(ctx)
	defer cancel()
	probe := ctl.spaceProbe
	if probe == nil {
		probe = diskSpace
	}
	if reason := s.ingestSpace(probe); reason != "" {
		s.ingestPause.Store(&reason)
		log.Printf("暂停采集：%s", reason)
	}
	s.jopens, err = jopens.NewWithCollector(stop, db, collector, func() error {
		if reason := s.ingestPause.Load(); reason != nil {
			return errors.New(*reason)
		}
		total, free, err := diskSpace(cfg.Storage)
		if runtime.GOOS != "windows" && runtime.GOOS != "linux" {
			return nil
		}
		if err != nil {
			return err
		}
		reserve := min(total/10, 24<<30)
		if free < reserve {
			return fmt.Errorf("本地可用 %.1f GiB，需保留 %.1f GiB", float64(free)/(1<<30), float64(reserve)/(1<<30))
		}
		return nil
	}, s.ingestPause.Load() != nil)
	if err != nil {
		return fmt.Errorf("initialize JOPENS: %w", err)
	}
	s.jopens.ResizeQueue(cfg.JOPENSQueue)
	defer s.jopens.Close()
	var active liveSession
	s.mqttSession = &active
	collector.EnableDiagnostics(func() broker.IngressStats {
		if client := active.Load(); client != nil {
			return client.SampleIngress()
		}
		return broker.IngressStats{}
	})
	var mqttMu sync.Mutex
	var cancelSession context.CancelFunc
	disconnect := func() {
		if cancelSession != nil {
			cancelSession()
			cancelSession = nil
		}
		if old := active.Swap(nil); old != nil {
			old.Disconnect(500)
		}
	}
	connect := func(next config.Server) error {
		if stop.Err() != nil {
			return stop.Err()
		}
		disconnect()
		direct := next.Direct

		if direct.MQTT.Broker == "" {
			return nil
		}
		subscriptions := make(map[string]byte, len(direct.Topics))
		for _, topic := range direct.Topics {
			subscriptions[topic] = direct.SubscriptionQoS()
		}
		sessionCtx, end := context.WithCancel(stop)
		cancelSession = end
		client, err := broker.New(sessionCtx, db, direct.MQTT, direct.MQTT.SessionID(), subscriptions, func(_ mqtt.Client, m mqtt.Message) {
			received := time.Now()
			topic, payload := m.Topic(), m.Payload()
			var ack func()
			if m.Qos() > 0 {
				ack = m.Ack
			}
			collector.Submit(sessionCtx, topic, payload, ack)
			if !m.Retained() {
				// Paho allocates a fresh, immutable payload for each incoming PUBLISH.
				// Activity observations are best effort and never delay waveform intake.
				s.activity.enqueue(activityPacket{topic, payload, received})
			}
		})
		if err != nil {
			end()
			return err
		}
		active.Store(client)
		return nil
	}
	var desired config.Server
	s.switchMQTT = func(next config.Server) error {
		mqttMu.Lock()
		defer mqttMu.Unlock()
		desired = next
		if s.ingestPause.Load() != nil {
			return nil
		}
		return connect(next)
	}
	if err = s.switchMQTT(cfg); err != nil {
		return err
	}
	collectorErrors := make(chan error, 1)
	var collectorWorker sync.WaitGroup
	started := make(chan struct{})
	collectorWorker.Go(func() { collectorErrors <- collector.RunReady(stop, started) })
	select {
	case <-started:
	case err := <-collectorErrors:
		disconnect()
		return err
	}
	var checkpointWorker sync.WaitGroup
	checkpointWorker.Go(func() { runCheckpointer(stop, db, checkpoint, cfg.Database+"-wal", collector) })
	var activityWorker sync.WaitGroup
	activityWorker.Go(func() { s.activity.run(stop, cfg.OnlineFor) })
	var overviewWorker sync.WaitGroup
	overviewWorker.Go(func() { s.refreshOverview(stop) })
	var catalogWorker sync.WaitGroup
	catalogWorker.Go(func() { s.runFileCatalog(stop) })
	var archiveWorker sync.WaitGroup
	archiveWorker.Go(func() { s.runArchives(stop, collector) })
	collectorErrorReceived := false
	defer func() {
		cancel()
		catalogWorker.Wait()
		collectorWorker.Wait()
		checkpointWorker.Wait()
		activityWorker.Wait()
		overviewWorker.Wait()
		archiveWorker.Wait()
		mqttMu.Lock()
		disconnect()
		mqttMu.Unlock()
		if !collectorErrorReceived {
			if err := <-collectorErrors; err != nil {
				runErr = errors.Join(runErr, fmt.Errorf("direct MQTT collector shutdown: %w", err))
			}
		}
	}()

	s.control = ctl
	s.requestShutdown = ctl.shutdown
	inst.server = s
	inst.handler = s.router(&active, ctl.web)
	close(ready)
	monitor := time.NewTicker(time.Minute)
	defer monitor.Stop()
	spaceCheck := time.NewTicker(5 * time.Second)
	defer spaceCheck.Stop()
	for {
		select {
		case <-spaceCheck.C:
			reason := s.ingestSpace(probe)
			paused := s.ingestPause.Load() != nil
			if reason != "" {
				s.ingestPause.Store(&reason)
				if !paused {
					log.Printf("暂停采集，继续归档转存：%s", reason)
					mqttMu.Lock()
					disconnect()
					mqttMu.Unlock()
					s.jopens.PauseIngest(true)
				}
			} else if paused {
				mqttMu.Lock()
				err := connect(desired)
				if err == nil {
					s.mqttSince.Store(0)
					if desired.Direct.MQTT.Broker != "" {
						s.mqttSince.Store(time.Now().UnixNano())
					}
					s.ingestPause.Store(nil)
				}
				mqttMu.Unlock()
				if err != nil {
					log.Printf("恢复 MQTT 失败，稍后重试：%v", err)
					continue
				}
				s.jopens.PauseIngest(false)
				log.Print("磁盘空间已恢复，继续采集")
			}
		case <-monitor.C:
			if err := guard(); err != nil {
				return fmt.Errorf("%w: %w", errBufferPaused, err)
			}
		case err = <-collectorErrors:
			collectorErrorReceived = true
			if err == nil && ctx.Err() == nil {
				return errors.New("collector stopped unexpectedly")
			}
			return err
		case <-ctx.Done():
			return nil
		}
	}
}

const (
	walReclaimThreshold = 32 * 1024 * 1024
	walWarningThreshold = 128 * 1024 * 1024
)

func runCheckpointer(ctx context.Context, writer, checkpoint *sql.DB, walPath string, collector *wave.Collector) {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	var lastPassive time.Time
	var nextWarning time.Time
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			info, err := os.Stat(walPath)
			if err != nil && !errors.Is(err, os.ErrNotExist) && ctx.Err() == nil {
				log.Printf("SQLite WAL size: %v", err)
			}
			if info != nil && info.Size() >= walReclaimThreshold {
				short, cancel := context.WithTimeout(ctx, time.Second)
				err := state.ReclaimWAL(short, writer, checkpoint)
				cancel()
				if ctx.Err() != nil {
					return
				}
				if err != nil && info.Size() >= walWarningThreshold {
					if !now.Before(nextWarning) {
						log.Printf("SQLite WAL size=%d bytes, truncate deferred: %v", info.Size(), err)
						nextWarning = now.Add(time.Minute)
					}
				} else if err != nil && !errors.Is(err, state.ErrCheckpointBusy) && !errors.Is(err, context.DeadlineExceeded) {
					log.Printf("SQLite WAL reclaim: %v", err)
				}
				continue
			}
			interval := 8 * time.Second
			if info != nil && info.Size() < walReclaimThreshold/2 {
				interval = max(interval, collector.IOPolicy().Delay)
			}
			if now.Sub(lastPassive) < interval {
				continue
			}
			lastPassive = now
			frames, flushed, err := state.Checkpoint(ctx, checkpoint)
			if err != nil && ctx.Err() == nil {
				log.Printf("SQLite background checkpoint: %v", err)
			}
			if frames-flushed > 32768 {
				log.Printf("SQLite WAL pending checkpoint pages=%d", frames-flushed)
			}
		}
	}
}

func (s *Server) readDB() *sql.DB {
	if s.reader != nil {
		return s.reader
	}
	return s.db
}
