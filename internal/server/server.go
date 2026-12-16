package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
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

const schema = `
CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,project TEXT,source TEXT,name TEXT,relative TEXT,station TEXT,channel TEXT,start TEXT,delta REAL,points INTEGER,size INTEGER,sha TEXT,received INTEGER);
CREATE INDEX IF NOT EXISTS files_project_station ON files(project,station,received);
CREATE INDEX IF NOT EXISTS files_receipt ON files(received);
CREATE INDEX IF NOT EXISTS files_relative_source ON files(relative,source);
CREATE INDEX IF NOT EXISTS files_relative_nocase ON files(relative COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS files_external_relative ON files(relative) WHERE source='sac-file';
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS project_numbers(project TEXT PRIMARY KEY,number TEXT NOT NULL,deleted INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS project_active_number ON project_numbers(number) WHERE deleted=0;
CREATE TABLE IF NOT EXISTS project_stations(project TEXT NOT NULL,station TEXT NOT NULL,name TEXT NOT NULL,PRIMARY KEY(project,station));
CREATE INDEX IF NOT EXISTS project_stations_station ON project_stations(station,project);
CREATE TABLE IF NOT EXISTS sac_file_watch(relative TEXT PRIMARY KEY,size INTEGER NOT NULL,modified_ns INTEGER NOT NULL,station TEXT NOT NULL DEFAULT '',indexed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS wave_cleanup(relative TEXT PRIMARY KEY);
`

type Server struct {
	jopens           *jopens.Manager
	cfg              config.Server
	db               *sql.DB
	reader           *sql.DB
	mqttBroker       string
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

func Run(ctx context.Context, cfg config.Server, web fs.FS) (runErr error) {
	if !protocol.ValidName(cfg.ID) {
		return fmt.Errorf("invalid server id")
	}
	if cfg.Direct == nil {
		return errors.New("direct MQTT collection is not configured")
	}
	if status, err := os.Stat(cfg.Storage); err != nil {
		return fmt.Errorf("storage: %w", err)
	} else if !status.IsDir() {
		return fmt.Errorf("storage must be a directory")
	}
	db, err := state.Open(cfg.Database, schema)
	if err != nil {
		return err
	}
	defer db.Close()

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
		direct.ChannelMapping,
		direct.RawLayout,
		direct.RawLayouts,
		direct.MaxPast,
		direct.MaxFuture,
		int64(cfg.FrameCacheMiB)<<20,
	)
	if err != nil {
		return err
	}
	collector.SetArchiveWindow(direct.ArchiveLateWindow)
	collector.SetArchiveReader(reader)
	s := &Server{cfg: cfg, db: db, reader: reader, mqttBroker: direct.MQTT.Broker, catalog: catalog,
		frameCacheStatus: collector.FrameCacheStatus, ingestStatus: collector.CurrentIngestStats,
		resizeFrameCache: collector.ResizeFrameCache, archives: newArchiveManager(cfg.ArchiveTargets)}
	s.activity.seen = make(map[wave.Station]int64)
	s.activity.pending = make(chan activityPacket, 256)
	stop, cancel := context.WithCancel(ctx)
	defer cancel()
	s.jopens, err = jopens.NewWithCollector(stop, db, collector, func() error {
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
	})
	if err != nil {
		return fmt.Errorf("initialize JOPENS: %w", err)
	}
	defer s.jopens.Close()
	subscriptions := make(map[string]byte, len(direct.Topics))
	for _, topic := range direct.Topics {
		subscriptions[topic] = direct.SubscriptionQoS()
	}
	var ingressClient atomic.Pointer[broker.Session]
	collector.EnableDiagnostics(func() broker.IngressStats {
		if client := ingressClient.Load(); client != nil {
			return client.SampleIngress()
		}
		return broker.IngressStats{}
	})
	client, err := broker.New(stop, db, direct.MQTT, "sac-direct-"+cfg.ID, subscriptions, func(_ mqtt.Client, m mqtt.Message) {
		received := time.Now()
		topic, payload := m.Topic(), m.Payload()
		var ack func()
		if m.Qos() > 0 {
			ack = m.Ack
		}
		collector.Submit(stop, topic, payload, ack)
		if !m.Retained() {
			// Paho allocates a fresh, immutable payload for each incoming PUBLISH.
			// Activity observations are best effort and never delay waveform intake.
			s.activity.enqueue(activityPacket{topic, payload, received})
		}
	})
	if err != nil {
		return err
	}
	ingressClient.Store(client)
	collectorErrors := make(chan error, 1)
	var collectorWorker sync.WaitGroup
	collectorWorker.Go(func() { collectorErrors <- collector.Run(stop) })
	var fileIndexerWorker sync.WaitGroup
	fileIndexerWorker.Go(func() { s.runFileIndexer(stop) })
	var checkpointWorker sync.WaitGroup
	checkpointWorker.Go(func() { runCheckpointer(stop, db, checkpoint, cfg.Database+"-wal") })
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
		fileIndexerWorker.Wait()
		catalogWorker.Wait()
		collectorWorker.Wait()
		checkpointWorker.Wait()
		activityWorker.Wait()
		overviewWorker.Wait()
		archiveWorker.Wait()
		client.Disconnect(500)
		if !collectorErrorReceived {
			if err := <-collectorErrors; err != nil {
				runErr = errors.Join(runErr, fmt.Errorf("direct MQTT collector shutdown: %w", err))
			}
		}
	}()

	httpd := &http.Server{
		Addr:              cfg.Listen,
		Handler:           s.router(client, web),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		IdleTimeout:       45 * time.Second,
	}
	stopRequested := make(chan struct{})
	var stopOnce sync.Once
	s.requestShutdown = func() {
		stopOnce.Do(func() {
			log.Printf("graceful shutdown requested")
			close(stopRequested)
		})
	}
	result := make(chan error, 1)
	go func() {
		log.Printf("Web listening on %s", cfg.Listen)
		result <- httpd.ListenAndServe()
	}()
	select {
	case err = <-result:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case err = <-collectorErrors:
		collectorErrorReceived = true
		deadline, finish := context.WithTimeout(context.Background(), 5*time.Second)
		defer finish()
		_ = httpd.Shutdown(deadline)
		if err == nil {
			return errors.New("direct MQTT collector stopped unexpectedly")
		}
		return err
	case <-stopRequested:
		deadline, finish := context.WithTimeout(context.Background(), 10*time.Second)
		defer finish()
		return httpd.Shutdown(deadline)
	case <-ctx.Done():
		deadline, finish := context.WithTimeout(context.Background(), 5*time.Second)
		defer finish()
		return httpd.Shutdown(deadline)
	}
	return nil
}

const (
	walReclaimThreshold = 32 * 1024 * 1024
	walWarningThreshold = 128 * 1024 * 1024
)

func runCheckpointer(ctx context.Context, writer, checkpoint *sql.DB, walPath string) {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	nextPassive := time.Now()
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
			if time.Now().Before(nextPassive) {
				continue
			}
			nextPassive = time.Now().Add(8 * time.Second)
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
