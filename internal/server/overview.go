package server

import (
	"context"
	"database/sql"
	"log"
	"math/rand"
	"net/http"
	"sort"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
)

func (s *Server) overviewRoutes(api *gin.RouterGroup, client mqttStatus) {
	api.GET("/mqtt/status", func(c *gin.Context) {
		subscribed := client != nil && client.Subscribed()
		phase := "disabled"
		if s.mqttSession != nil {
			if active := s.mqttSession.Load(); active != nil {
				phase = active.Phase()
			}
		}
		c.JSON(http.StatusOK, gin.H{
			"phase":         phase,
			"ingest_paused": s.ingestPause.Load() != nil,
			"enabled":       s.brokerAddress() != "" || subscribed,
			"subscribed":    subscribed,
			"connected":     subscribed || (client != nil && client.IsConnectionOpen()),
		})
	})
	api.GET("/stations/live/waveform", s.liveWaveform)
	api.GET("/stations/live", func(c *gin.Context) {
		rows := s.activity.online(time.Now().Add(-s.runtimeConfig().OnlineFor))
		count := len(rows)
		if c.Query("preview") == "1" && count > 10 {
			rand.Shuffle(count, func(i, j int) { rows[i], rows[j] = rows[j], rows[i] })
			rows = rows[:10]
		}
		c.JSON(http.StatusOK, gin.H{
			"online": count, "items": rows, "window_seconds": s.runtimeConfig().OnlineFor.Seconds(),
			"mqtt_connected":           client != nil && client.Subscribed(),
			"mqtt_transport_connected": client != nil && client.IsConnectionOpen(),
		})
	})
	api.GET("/overview", func(c *gin.Context) {
		result := gin.H{
			"stations": nil, "today_bytes": nil, "files": nil, "trend": nil,
			"online_stations":          len(s.activity.online(time.Now().Add(-s.runtimeConfig().OnlineFor))),
			"mqtt_connected":           client != nil && client.Subscribed(),
			"mqtt_transport_connected": client != nil && client.IsConnectionOpen(),
		}
		if snapshot := s.overview.Load(); snapshot != nil {
			result["stations"] = snapshot.stations
			result["today_bytes"] = snapshot.dayBytes
			result["files"] = snapshot.files
			result["trend"] = snapshot.trend
			result["deferred_raw"] = snapshot.deferredRaw
			result["archive_updated"] = snapshot.updated
		}
		c.JSON(http.StatusOK, result)
	})
}

const (
	healthHistoryMinutes  = 60
	healthStationsMinutes = 10
	ingestStallMS         = 500
)

func ingestStatsRow(stats wave.IngestStats) map[string]any {
	return map[string]any{
		"minute": stats.Minute, "submitted": stats.Submitted, "decoded": stats.Decoded,
		"written": stats.Written, "invalid": stats.Invalid, "stale": stats.Stale,
		"dropped": stats.Dropped, "acks_dropped": stats.AcksDropped,
		"layout_deferred": stats.LayoutDeferred, "layout_overflow": stats.LayoutOverflow,
		"empty_payload": stats.EmptyPayload, "queue_bytes": stats.QueueBytes,
		"push_max_ms": stats.PushMaxMS, "push_wait_ms": stats.PushWaitMS,
	}
}

func (s *Server) healthRoutes(api *gin.RouterGroup) {
	api.GET("/ingest/health", func(c *gin.Context) {
		ctx := c.Request.Context()
		currentMinute := time.Now().Truncate(time.Minute).Unix()
		history, err := query(ctx, s.reader, `SELECT minute,submitted,decoded,written,invalid,stale,dropped,
			acks_dropped,layout_deferred,layout_overflow,queue_bytes,push_max_ms,push_wait_ms,
			(SELECT COALESCE(SUM(d.empty_payload),0) FROM wave_ingest_station_stats d WHERE d.minute=s.minute) AS empty_payload
			FROM wave_ingest_stats s WHERE minute BETWEEN ? AND ? ORDER BY minute DESC LIMIT ?`,
			currentMinute-healthHistoryMinutes*60, currentMinute, healthHistoryMinutes)
		if err != nil {
			failed(c, err)
			return
		}
		latest := map[string]any{}
		if len(history) > 0 {
			latest = history[0]
		}
		if s.ingestStatus != nil {
			current := s.ingestStatus()
			if current.Minute == currentMinute {
				row := ingestStatsRow(current)
				latest = row
				merged := make([]map[string]any, 0, healthHistoryMinutes)
				merged = append(merged, row)
				for _, past := range history {
					if asInt64(past["minute"]) != currentMinute && len(merged) < healthHistoryMinutes {
						merged = append(merged, past)
					}
				}
				history = merged
			}
		}
		windowEnd := max(currentMinute-60, asInt64(latest["minute"]))
		cacheCutoff := windowEnd - (healthHistoryMinutes-1)*60
		cacheHistory, err := query(ctx, s.reader, `SELECT minute,bytes,capacity_bytes,packets,span_seconds,
			evicted,replayed_windows,checked_windows,gaps FROM wave_frame_cache_stats
			WHERE minute BETWEEN ? AND ? ORDER BY minute DESC LIMIT ?`, cacheCutoff, windowEnd, healthHistoryMinutes)
		if err != nil {
			failed(c, err)
			return
		}
		var cacheCurrent *wave.FrameCacheSnapshot
		if s.frameCacheStatus != nil {
			cacheCurrent = s.frameCacheStatus()
		}
		stationCutoff := windowEnd - (healthStationsMinutes-1)*60
		stations, err := query(ctx, s.reader, `WITH recent AS (
			SELECT station,minute,stale,invalid,empty_payload,detail FROM wave_ingest_station_stats WHERE minute BETWEEN ? AND ?
		), ranked AS (
			SELECT station,SUM(stale) AS stale,SUM(invalid) AS invalid,SUM(empty_payload) AS empty_payload,
				SUM(stale+invalid+empty_payload) AS total
			FROM recent GROUP BY station ORDER BY total DESC,station
		)
		SELECT r.station,r.stale,r.invalid,r.empty_payload,r.total,COALESCE((SELECT d.detail FROM recent d
			WHERE d.station=r.station AND d.detail<>'' ORDER BY d.minute DESC LIMIT 1),'') AS detail
		FROM ranked r WHERE r.empty_payload>0 OR r.station IN (SELECT station FROM ranked ORDER BY total DESC,station LIMIT 8)
		ORDER BY r.total DESC,r.station`, stationCutoff, windowEnd)
		if err != nil {
			failed(c, err)
			return
		}
		alert := asInt64(latest["dropped"])
		// The ingest queue is memory only: a deep backlog means the archive
		// writer is falling behind, and a crash would lose what is queued.
		limit, pending, capacity := int64(wave.QueueCapacityBytes), int64(0), int64(wave.WriteBufferLimit)
		if s.collector != nil {
			limit, pending, capacity = s.collector.WriteBuffer()
		}
		warn := limit / 2
		stall := asInt64(latest["queue_bytes"]) >= warn || asInt64(latest["push_max_ms"]) >= ingestStallMS
		c.JSON(http.StatusOK, gin.H{
			"storage_alerts": s.storageAlerts(),
			"ingest_pause":   s.ingestPause.Load(),
			"latest":         latest, "history": history, "stations": stations,
			"frame_cache": gin.H{"current": cacheCurrent, "history": cacheHistory},
			"alert":       alert > 0, "stall": stall, "window_minutes": healthHistoryMinutes,
			"window_end_minute": windowEnd,
			"disk_io":           s.collector.IOStats(),
			"queue_capacity":    limit, "pending_bytes": pending, "buffer_limit": capacity, "queue_warn_bytes": warn, "push_warn_ms": ingestStallMS,
		})
	})
}

type archiveOverview struct {
	stations    int64
	dayBytes    int64
	files       int64
	deferredRaw int64
	trend       []map[string]any
	updated     time.Time
}

func (s *Server) refreshOverview(ctx context.Context) {
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for ctx.Err() == nil {
		readCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
		snapshot, err := s.readOverview(readCtx)
		cancel()
		if err == nil {
			s.overview.Store(snapshot)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (s *Server) readOverview(ctx context.Context) (*archiveOverview, error) {
	now := time.Now().In(sac.China)
	day := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, sac.China)
	today := (day.Unix() + 28800) / 86400
	snapshot := &archiveOverview{}
	if err := s.readDB().QueryRowContext(ctx, `SELECT
		(SELECT COUNT(*) FROM wave_stations WHERE project=?),
		COALESCE((SELECT bytes FROM file_days WHERE day=?),0),
		(SELECT COALESCE(SUM(files),0) FROM file_projects),
		(SELECT COUNT(*) FROM wave_raw_pending WHERE project=?)`,
		s.cfg.Direct.Project, today, s.cfg.Direct.Project,
	).Scan(&snapshot.stations, &snapshot.dayBytes, &snapshot.files, &snapshot.deferredRaw); err != nil {
		return nil, err
	}
	trend, err := query(ctx, s.readDB(), `SELECT strftime('%Y-%m-%d',day*86400,'unixepoch') AS day,bytes
		FROM file_days WHERE day BETWEEN ? AND ? ORDER BY day`, today-29, today)
	if err != nil {
		return nil, err
	}
	snapshot.trend = trend
	snapshot.updated = now
	return snapshot, nil
}

type stationActivity struct {
	window  atomic.Int64
	mu      sync.Mutex
	seen    map[wave.Station]int64
	pending chan activityPacket
	skipped atomic.Uint64
}

type activityPacket struct {
	topic    string
	payload  []byte
	received time.Time
}

type activeStation struct {
	Station string `json:"station"`
	Network string `json:"network"`
	Group   string `json:"station_group"`
	Seen    int64  `json:"seen"`
}

func (a *stationActivity) enqueue(packet activityPacket) {
	if len(packet.payload) > wave.MaxPacket {
		return
	}
	select {
	case a.pending <- packet:
	default:
		a.skipped.Add(1)
	}
}

func (a *stationActivity) run(ctx context.Context, onlineFor time.Duration) {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case packet := <-a.pending:
			a.record(packet.topic, packet.payload, packet.received)
		case now := <-ticker.C:
			if window := a.window.Load(); window > 0 {
				onlineFor = time.Duration(window)
			}
			a.online(now.Add(-onlineFor))
			if skipped := a.skipped.Swap(0); skipped > 0 {
				log.Printf("MQTT station activity updates skipped=%d", skipped)
			}
		}
	}
}

func (a *stationActivity) record(topic string, packet []byte, now time.Time) {
	station, valid := wave.Address(topic)
	if !valid || !wave.IsWavePacket(packet) {
		return
	}
	a.mu.Lock()
	a.seen[station] = now.Unix()
	a.mu.Unlock()
}

func (a *stationActivity) online(since time.Time) []activeStation {
	a.mu.Lock()
	rows := make([]activeStation, 0, len(a.seen))
	for station, seen := range a.seen {
		if seen < since.Unix() {
			delete(a.seen, station)
			continue
		}
		rows = append(rows, activeStation{station.Node, station.Network, station.Group, seen})
	}
	a.mu.Unlock()
	sort.Slice(rows, func(i, j int) bool {
		left, right := rows[i], rows[j]
		if left.Station != right.Station {
			return left.Station < right.Station
		}
		if left.Network != right.Network {
			return left.Network < right.Network
		}
		return left.Group < right.Group
	})
	return rows
}

const fileSummarySchema = `
CREATE TABLE IF NOT EXISTS file_days(day INTEGER PRIMARY KEY, files INTEGER NOT NULL, bytes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS file_projects(project TEXT PRIMARY KEY, files INTEGER NOT NULL, bytes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS file_stations(project TEXT, station TEXT, channel TEXT, files INTEGER NOT NULL, PRIMARY KEY(project,station,channel));
CREATE TABLE IF NOT EXISTS file_locations(relative TEXT PRIMARY KEY, bytes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS file_storage(id INTEGER PRIMARY KEY, files INTEGER NOT NULL, bytes INTEGER NOT NULL);
INSERT OR IGNORE INTO file_storage(id,files,bytes) VALUES(1,0,0);
CREATE INDEX IF NOT EXISTS files_wave_time ON files(replace(start,'Z','') DESC,id DESC);
CREATE INDEX IF NOT EXISTS files_project_wave_time ON files(project,replace(start,'Z','') DESC,id DESC);
CREATE INDEX IF NOT EXISTS files_relative_size ON files(relative,size);
`

const addFileSummary = `
 INSERT INTO file_days VALUES((NEW.received+28800)/86400,1,NEW.size)
 ON CONFLICT(day) DO UPDATE SET files=files+1,bytes=bytes+NEW.size;
 INSERT INTO file_projects VALUES(NEW.project,1,NEW.size)
 ON CONFLICT(project) DO UPDATE SET files=files+1,bytes=bytes+NEW.size;
 INSERT INTO file_stations VALUES(NEW.project,NEW.station,NEW.channel,1)
 ON CONFLICT(project,station,channel) DO UPDATE SET files=files+1;
`

const removeFileSummary = `
 UPDATE file_days SET files=files-1,bytes=bytes-OLD.size WHERE day=(OLD.received+28800)/86400;
 UPDATE file_projects SET files=files-1,bytes=bytes-OLD.size WHERE project=OLD.project;
 UPDATE file_stations SET files=files-1 WHERE project=OLD.project AND station=OLD.station AND channel=OLD.channel;
`

const refreshOldFileLocation = `
 UPDATE file_locations SET bytes=COALESCE((SELECT MAX(size) FROM files WHERE relative=OLD.relative),bytes)
 WHERE relative=OLD.relative;
 DELETE FROM file_locations WHERE relative=OLD.relative AND NOT EXISTS(SELECT 1 FROM files WHERE relative=OLD.relative);
`

const addFileLocation = `
 INSERT INTO file_locations VALUES(NEW.relative,NEW.size)
 ON CONFLICT(relative) DO UPDATE SET bytes=MAX(bytes,NEW.size) WHERE NEW.size>bytes;
`

const fileSummaryTriggers = `
CREATE TRIGGER IF NOT EXISTS file_locations_insert AFTER INSERT ON file_locations BEGIN
 UPDATE file_storage SET files=files+1,bytes=bytes+NEW.bytes WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS file_locations_delete AFTER DELETE ON file_locations BEGIN
 UPDATE file_storage SET files=files-1,bytes=bytes-OLD.bytes WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS file_locations_update AFTER UPDATE OF bytes ON file_locations BEGIN
 UPDATE file_storage SET bytes=bytes+NEW.bytes-OLD.bytes WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS files_summary_insert AFTER INSERT ON files BEGIN
` + addFileSummary + addFileLocation + `END;
CREATE TRIGGER IF NOT EXISTS files_summary_delete AFTER DELETE ON files BEGIN
` + removeFileSummary + refreshOldFileLocation + `END;
CREATE TRIGGER IF NOT EXISTS files_summary_update AFTER UPDATE OF received,size,project,station,channel,relative ON files BEGIN
` + removeFileSummary + addFileSummary + refreshOldFileLocation + addFileLocation + `END;`

func initFileSummaries(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec(fileSummarySchema); err != nil {
		return err
	}
	if _, err = tx.Exec(fileSummaryTriggers); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Server) brokerAddress() string {
	if p := s.live.Load(); p != nil {
		return p.Direct.MQTT.Broker
	}
	return s.mqttBroker
}
