package server

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"math/rand"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/config"
	"sacmanager/internal/protocol"
	"sacmanager/internal/sac"
)

type mqttStatus interface {
	IsConnectionOpen() bool
	Subscribed() bool
}

func (s *Server) router(client mqttStatus, web fs.FS) http.Handler {
	r := gin.New()
	r.Use(gin.Recovery())
	_ = r.SetTrustedProxies(nil)
	r.Use(func(c *gin.Context) {
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("Referrer-Policy", "same-origin")
		c.Next()
	})
	r.GET("/healthz", func(c *gin.Context) { c.JSON(200, gin.H{"ok": true}) })
	api := r.Group("/api")
	wantedUsername := sha256.Sum256([]byte(s.cfg.Admin.Username))
	wantedPassword := sha256.Sum256([]byte(s.cfg.Admin.Password))
	api.Use(func(c *gin.Context) {
		username, password, ok := c.Request.BasicAuth()
		providedUsername := sha256.Sum256([]byte(username))
		providedPassword := sha256.Sum256([]byte(password))
		valid := subtle.ConstantTimeCompare(wantedUsername[:], providedUsername[:]) &
			subtle.ConstantTimeCompare(wantedPassword[:], providedPassword[:])
		if !ok || valid != 1 {
			c.AbortWithStatusJSON(401, gin.H{"error": "管理员用户名或密码错误"})
			return
		}
		c.Header("Cache-Control", "no-store")
		if c.Request.Method == http.MethodPut {
			const maxBody = 128 * 1024
			if c.Request.ContentLength > maxBody {
				c.AbortWithStatusJSON(http.StatusRequestEntityTooLarge, gin.H{"error": "请求内容过大"})
				return
			}
			c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxBody)
		}
		c.Next()
	})
	api.GET("/session", func(c *gin.Context) { c.Status(http.StatusNoContent) })
	api.POST("/admin/shutdown", func(c *gin.Context) {
		if s.requestShutdown == nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "停机暂不可用"})
			return
		}
		s.requestShutdown()
		c.JSON(http.StatusAccepted, gin.H{"stopping": true})
	})
	api.GET("/mqtt/status", func(c *gin.Context) {
		subscribed := client != nil && client.Subscribed()
		c.JSON(http.StatusOK, gin.H{
			"subscribed": subscribed,
			"connected":  subscribed || (client != nil && client.IsConnectionOpen()),
		})
	})
	api.GET("/stations/live", func(c *gin.Context) {
		rows := s.activity.online(time.Now().Add(-s.cfg.OnlineFor))
		count := len(rows)
		if c.Query("preview") == "1" && count > 10 {
			rand.Shuffle(count, func(i, j int) { rows[i], rows[j] = rows[j], rows[i] })
			rows = rows[:10]
		}
		c.JSON(http.StatusOK, gin.H{
			"online": count, "items": rows, "window_seconds": s.cfg.OnlineFor.Seconds(),
			"mqtt_connected":           client != nil && client.Subscribed(),
			"mqtt_transport_connected": client != nil && client.IsConnectionOpen(),
		})
	})
	api.GET("/overview", func(c *gin.Context) {
		result := gin.H{
			"stations": nil, "today_bytes": nil, "files": nil, "trend": nil,
			"online_stations":          len(s.activity.online(time.Now().Add(-s.cfg.OnlineFor))),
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
	api.GET("/projects", s.list(`SELECT p.id,p.name,COALESCE(f.files,0) AS files,COALESCE(f.bytes,0) AS bytes FROM projects p LEFT JOIN file_projects f ON f.project=p.id ORDER BY p.id`))
	api.PUT("/projects/:id", func(c *gin.Context) {
		var row struct {
			Name string `json:"name"`
		}
		id := c.Param("id")
		if !protocol.ValidName(id) || c.ShouldBindJSON(&row) != nil || strings.TrimSpace(row.Name) == "" || len(row.Name) > 128 {
			c.JSON(400, gin.H{"error": "项目编号或名称无效"})
			return
		}
		if _, err := s.db.ExecContext(c.Request.Context(), `INSERT INTO projects VALUES(?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name`, id, strings.TrimSpace(row.Name)); err != nil {
			failed(c, err)
			return
		}
		c.Status(204)
	})
	api.GET("/projects/:id/stations", func(c *gin.Context) {
		id := c.Param("id")
		if !protocol.ValidName(id) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "项目编号无效"})
			return
		}
		statement := `SELECT station,name FROM project_stations WHERE project=? ORDER BY station`
		args := []any{id}
		if s.cfg.Direct != nil && id == s.cfg.Direct.Project {
			liveIDs := make([]string, 0)
			for _, row := range s.activity.online(time.Now().Add(-s.cfg.OnlineFor)) {
				liveIDs = append(liveIDs, row.Station)
			}
			liveJSON, _ := json.Marshal(liveIDs)
			args = append(args, string(liveJSON))
			statement = `WITH observed(station) AS (
				SELECT substr(node,instr(node,':')+1) FROM wave_stations WHERE project=?1
				UNION SELECT station FROM file_stations WHERE project=?1 AND files>0
				UNION SELECT value FROM json_each(?2)
			) SELECT station,name FROM project_stations WHERE project=?1
			UNION ALL SELECT station,'' FROM observed o WHERE NOT EXISTS (
				SELECT 1 FROM project_stations ps WHERE ps.station=o.station
			) ORDER BY station`
		}
		results, err := query(c.Request.Context(), s.readDB(), statement, args...)
		if err != nil {
			failed(c, err)
			return
		}
		c.JSON(http.StatusOK, results)
	})
	api.PUT("/projects/:id/stations/:station", func(c *gin.Context) {
		id, station := c.Param("id"), c.Param("station")
		var row struct {
			Name string `json:"name"`
		}
		if !protocol.ValidName(id) || !protocol.ValidName(station) || c.ShouldBindJSON(&row) != nil ||
			strings.TrimSpace(row.Name) == "" || len(row.Name) > 128 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "项目编号、台站编号或名称无效"})
			return
		}
		var exists int
		if err := s.readDB().QueryRowContext(c.Request.Context(), `SELECT COUNT(*) FROM projects WHERE id=?`, id).Scan(&exists); err != nil {
			failed(c, err)
			return
		}
		if exists == 0 {
			c.JSON(http.StatusNotFound, gin.H{"error": "项目不存在"})
			return
		}
		if _, err := s.db.ExecContext(c.Request.Context(), `INSERT INTO project_stations(project,station,name) VALUES(?,?,?)
			ON CONFLICT(project,station) DO UPDATE SET name=excluded.name`, id, station, strings.TrimSpace(row.Name)); err != nil {
			failed(c, err)
			return
		}
		c.Status(http.StatusNoContent)
	})
	api.GET("/ingest/health", func(c *gin.Context) {
		ctx := c.Request.Context()
		history, err := query(ctx, s.reader, `SELECT minute,submitted,decoded,written,invalid,stale,dropped,
			acks_dropped,layout_deferred,layout_overflow,queue_bytes,push_max_ms,push_wait_ms
			FROM wave_ingest_stats ORDER BY minute DESC LIMIT ?`, healthHistoryMinutes)
		if err != nil {
			failed(c, err)
			return
		}
		latest := map[string]any{}
		if len(history) > 0 {
			latest = history[0]
		}
		remainder := time.Now().Unix()/60*60 - (healthStationsMinutes-1)*60
		stations, err := query(ctx, s.reader, `SELECT s.station,SUM(s.stale) AS stale,SUM(s.invalid) AS invalid,
			SUM(s.stale)+SUM(s.invalid) AS total,
			COALESCE((SELECT d.detail FROM wave_ingest_station_stats d
				WHERE d.station=s.station AND d.minute>=? AND d.detail<>''
				ORDER BY d.minute DESC LIMIT 1),'') AS detail
			FROM wave_ingest_station_stats s WHERE s.minute>=?
			GROUP BY s.station ORDER BY total DESC LIMIT ?`, remainder, remainder, 8)
		if err != nil {
			failed(c, err)
			return
		}
		alert := asInt64(latest["dropped"])
		// The ingest queue is memory only: a deep backlog means the archive
		// writer is falling behind, and a crash would lose what is queued.
		stall := asInt64(latest["queue_bytes"]) >= ingestQueueWarnBytes || asInt64(latest["push_max_ms"]) >= ingestStallMS
		c.JSON(http.StatusOK, gin.H{
			"latest": latest, "history": history, "stations": stations,
			"alert": alert > 0, "stall": stall, "window_minutes": healthHistoryMinutes,
		})
	})
	api.GET("/stations/projects", func(c *gin.Context) {
		ctx, db := c.Request.Context(), s.readDB()
		var defaultProjectName string
		if err := db.QueryRowContext(ctx, `SELECT COALESCE((SELECT name FROM projects WHERE id=?1), ?1)`, s.cfg.Direct.Project).Scan(&defaultProjectName); err != nil {
			failed(c, err)
			return
		}
		assignments, err := query(ctx, db, `SELECT ps.station,p.name AS project_name
			FROM project_stations ps JOIN projects p ON p.id=ps.project
			ORDER BY ps.station,p.id`)
		if err != nil {
			failed(c, err)
			return
		}
		c.JSON(http.StatusOK, gin.H{"default_project_name": defaultProjectName, "assignments": assignments})
	})
	api.GET("/stations", func(c *gin.Context) {
		results, err := query(c.Request.Context(), s.readDB(), `WITH stations AS (
			SELECT *,substr(node,instr(node,':')+1) AS device FROM wave_stations WHERE project=?
			) SELECT s.project,s.node AS id,s.device AS station,COALESCE(p.name,'') AS station_name,s.network,s.station_group,
			(SELECT GROUP_CONCAT(channel) FROM file_stations f WHERE f.project=s.project AND f.station=s.device AND f.files>0) AS channels,
			(SELECT GROUP_CONCAT(rate,' / ') FROM (
				SELECT DISTINCT h.rate FROM wave_hours h WHERE h.project=s.project AND h.node=s.node
				AND h.hour=(SELECT MAX(r.hour) FROM wave_hours r WHERE r.project=s.project AND r.node=s.node)
				ORDER BY h.rate
			)) AS sample_rates_hz,
			(SELECT COALESCE(SUM(files),0) FROM file_stations f WHERE f.project=s.project AND f.station=s.device) AS files,
			strftime('%Y-%m-%dT%H:%M:%SZ',NULLIF(s.last_sample,0),'unixepoch') AS latest,
			s.last_seen AS seen,s.frames,s.last_sample,s.last_seen>=? AS online
			FROM stations s LEFT JOIN project_stations p ON p.project=s.project AND p.station=s.device
			ORDER BY s.project,s.device,s.network,s.station_group LIMIT 10000`,
			s.cfg.Direct.Project, time.Now().Add(-s.cfg.OnlineFor).Unix(),
		)
		if err != nil {
			failed(c, err)
			return
		}
		c.JSON(200, results)
	})
	api.GET("/storage", func(c *gin.Context) {
		ctx := c.Request.Context()
		var bytes, files, pending int64
		var oldest sql.NullInt64
		if err := s.readDB().QueryRowContext(ctx, `SELECT bytes,files FROM file_storage WHERE id=1`).Scan(&bytes, &files); err != nil {
			failed(c, err)
			return
		}
		if err := s.readDB().QueryRowContext(ctx, `SELECT COUNT(*),MIN(hour) FROM (
			SELECT hour FROM wave_direct_hours WHERE project=?1 AND finalized=0 AND hour<?2
			UNION ALL
			SELECT h.hour FROM wave_hours h WHERE h.project=?1 AND h.pending_since>0 AND h.hour<?2
			AND NOT EXISTS (SELECT 1 FROM wave_direct_hours d WHERE d.project=h.project AND d.hour=h.hour
				AND (d.relative=h.relative OR d.archive_relative=h.relative))
		)`, s.cfg.Direct.Project, time.Now().UTC().Truncate(time.Hour).Unix()).Scan(&pending, &oldest); err != nil {
			failed(c, err)
			return
		}
		status, err := os.Stat(s.cfg.Storage)
		capacity, available, capacityErr := diskSpace(s.cfg.Storage)
		result := gin.H{"path": s.cfg.Storage, "accessible": err == nil && status.IsDir(), "indexed_bytes": bytes, "files": files, "mqtt_broker": s.mqttBroker, "mqtt_connected": client != nil && client.Subscribed(), "mqtt_transport_connected": client != nil && client.IsConnectionOpen()}
		if capacityErr == nil {
			result["capacity"] = capacity
			result["available"] = available
		}
		result["pending_archives"] = pending
		if oldest.Valid {
			result["oldest_pending_hour"] = oldest.Int64
		}
		var databaseBytes int64
		for _, filename := range []string{s.cfg.Database, s.cfg.Database + "-wal", s.cfg.Database + "-shm"} {
			if info, err := os.Stat(filename); err == nil {
				databaseBytes += info.Size()
			}
		}
		result["database_bytes"] = databaseBytes
		if total, free, err := diskSpace(filepath.Dir(s.cfg.Database)); err == nil {
			result["database_capacity"], result["database_available"] = total, free
			result["database_low_space"] = total > 0 && free < total/10
		}
		result["archive_targets"] = s.archiveTargets()
		result["archive_late_window"] = s.cfg.Direct.MaxPast.String()
		c.JSON(200, result)
	})
	api.GET("/settings", func(c *gin.Context) {
		if s.cfg.ConfigPath == "" {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "当前服务未启用可编辑的配置文件"})
			return
		}
		pending, err := config.LoadServer(s.cfg.ConfigPath)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "读取系统设置失败: " + err.Error()})
			return
		}
		settings := pending.Direct
		c.JSON(200, gin.H{
			"storage":             pending.Storage,
			"archive_targets":     pending.ArchiveTargets,
			"archive_late_window": settings.MaxPast.String(),
			"config_file":         pending.ConfigPath,
			"mqtt_broker":         settings.MQTT.Broker,
			"mqtt_username":       settings.MQTT.Username,
			"mqtt_password_set":   settings.MQTT.Password != "",
			"topics":              settings.Topics,
		})
	})
	api.PUT("/settings", func(c *gin.Context) {
		var request struct {
			Storage           *string                 `json:"storage"`
			ArchiveTargets    *[]config.ArchiveTarget `json:"archive_targets"`
			ArchiveLateWindow *string                 `json:"archive_late_window"`
			MQTTBroker        *string                 `json:"mqtt_broker"`
			MQTTUsername      *string                 `json:"mqtt_username"`
			MQTTPassword      *string                 `json:"mqtt_password"`
			Topics            *[]string               `json:"topics"`
		}
		if err := c.ShouldBindJSON(&request); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "设置内容无效"})
			return
		}
		if s.cfg.ConfigPath == "" {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "当前服务未启用可编辑的配置文件"})
			return
		}
		s.settingsMu.Lock()
		defer s.settingsMu.Unlock()
		pending, err := config.LoadServer(s.cfg.ConfigPath)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "读取系统设置失败: " + err.Error()})
			return
		}
		if pending.Direct == nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "当前服务未启用 MQTT 采集"})
			return
		}
		if request.Storage != nil {
			storage := strings.TrimSpace(*request.Storage)
			if !filepath.IsAbs(storage) {
				c.JSON(http.StatusBadRequest, gin.H{"error": "本地缓冲路径必须是绝对路径"})
				return
			}
			pending.Storage = filepath.Clean(storage)
		}
		if request.ArchiveTargets != nil {
			pending.ArchiveTargets = *request.ArchiveTargets
		}
		if request.Storage != nil || request.ArchiveTargets != nil {
			pending.ArchiveTargets, err = config.NormalizeArchiveTargets(pending.Storage, pending.ArchiveTargets)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
				return
			}
		}
		if request.ArchiveLateWindow != nil {
			lateWindow, err := time.ParseDuration(strings.TrimSpace(*request.ArchiveLateWindow))
			if err != nil || lateWindow < time.Hour {
				c.JSON(http.StatusBadRequest, gin.H{"error": "迟到补写窗口至少为 1 小时，例如 24h"})
				return
			}
			pending.Direct.MaxPast = lateWindow
		}
		if request.MQTTBroker != nil {
			brokerAddress := strings.TrimSpace(*request.MQTTBroker)
			brokerURL, err := url.Parse(brokerAddress)
			if err != nil || brokerURL.Scheme == "" || brokerURL.Host == "" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "MQTT Broker 地址无效，例如 tcp://192.168.1.119:1885"})
				return
			}
			pending.Direct.MQTT.Broker = brokerAddress
		}
		if request.MQTTUsername != nil {
			username := strings.TrimSpace(*request.MQTTUsername)
			if username == "" || len(username) > 256 {
				c.JSON(http.StatusBadRequest, gin.H{"error": "MQTT 用户名无效"})
				return
			}
			pending.Direct.MQTT.Username = username
		}
		if request.MQTTPassword != nil && *request.MQTTPassword != "" {
			if len(*request.MQTTPassword) > 1024 {
				c.JSON(http.StatusBadRequest, gin.H{"error": "MQTT 密码过长"})
				return
			}
			pending.Direct.MQTT.Password = *request.MQTTPassword
		}
		if request.Topics != nil {
			if len(*request.Topics) == 0 || len(*request.Topics) > 64 {
				c.JSON(http.StatusBadRequest, gin.H{"error": "至少需要一个 MQTT 主题过滤器，最多 64 个"})
				return
			}
			for i, topic := range *request.Topics {
				topic = strings.TrimSpace(topic)
				if len(topic) > 256 || !protocol.ValidMQTTFilter(topic) {
					c.JSON(http.StatusBadRequest, gin.H{"error": "MQTT 主题过滤器无效"})
					return
				}
				(*request.Topics)[i] = topic
			}
			pending.Direct.Topics = *request.Topics
		}
		if request.Storage != nil {
			if err := os.MkdirAll(pending.Storage, 0750); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": "无法创建本地缓冲目录: " + err.Error()})
				return
			}
		}
		if err := config.SaveSystemSettings(pending); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "保存系统设置失败: " + err.Error()})
			return
		}
		c.JSON(http.StatusOK, gin.H{"saved": true, "restart_required": true})
	})
	api.GET("/files", s.listFiles)
	api.GET("/files/:id/download", func(c *gin.Context) {
		f, name, ok := s.openFile(c, false)
		if !ok {
			return
		}
		defer f.Close()
		info, err := f.Stat()
		if err != nil {
			failed(c, err)
			return
		}
		c.Header("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": name}))
		c.Header("Content-Type", "application/octet-stream")
		http.ServeContent(c.Writer, c.Request, name, info.ModTime(), f)
	})
	api.GET("/files/:id/waveform", func(c *gin.Context) {
		interval, useTrace := c.GetQuery("interval_ms")
		method, hasMethod := c.GetQuery("sampling")
		var intervalMS int
		if useTrace || hasMethod {
			var err error
			intervalMS, err = strconv.Atoi(interval)
			if err != nil || intervalMS < 1 || intervalMS > 60000 || (method != "decimate" && method != "extrema") {
				c.JSON(http.StatusBadRequest, gin.H{"error": "降采样参数无效"})
				return
			}
		}
		f, _, ok := s.openFile(c, true)
		if !ok {
			return
		}
		defer f.Close()
		h, err := sac.Read(f.File)
		if err != nil {
			c.JSON(422, gin.H{"error": err.Error()})
			return
		}
		if useTrace {
			trace, err := sac.Resample(c.Request.Context(), f, h, intervalMS, method)
			if err != nil {
				if c.Request.Context().Err() == nil {
					failed(c, err)
				}
				return
			}
			c.JSON(http.StatusOK, gin.H{"header": h, "trace": trace})
			return
		}
		bins, err := sac.Envelope(f.File, h, 800)
		if err != nil {
			failed(c, err)
			return
		}
		c.JSON(200, gin.H{"header": h, "bins": bins})
	})
	r.NoRoute(func(c *gin.Context) {
		if c.Request.Method != http.MethodGet && c.Request.Method != http.MethodHead || strings.HasPrefix(c.Request.URL.Path, "/api/") {
			c.Status(404)
			return
		}
		// Assets use fixed names, so every response must be revalidated.
		c.Header("Cache-Control", "no-cache")
		http.FileServer(http.FS(web)).ServeHTTP(c.Writer, c.Request)
	})
	return r
}

func failed(c *gin.Context, err error) {
	_ = c.Error(err)
	c.JSON(500, gin.H{"error": "请求失败，请检查服务状态"})
}

// healthHistoryMinutes is the trend window; healthStationsMinutes is how far
// back the per-station discard table looks.
const (
	healthHistoryMinutes  = 60
	healthStationsMinutes = 10
	// ingestStallMS is the enqueue latency that indicates the MQTT callback was
	// held up; ingestQueueWarnBytes is the backlog at which the archive writer
	// is falling behind the memory queue.
	ingestStallMS        = 500
	ingestQueueWarnBytes = 64 << 20
)

func asInt64(value any) int64 {
	switch typed := value.(type) {
	case int64:
		return typed
	case int:
		return int64(typed)
	case float64:
		return int64(typed)
	case []byte:
		number, _ := strconv.ParseInt(string(typed), 10, 64)
		return number
	case string:
		number, _ := strconv.ParseInt(typed, 10, 64)
		return number
	}
	return 0
}

type openArchiveFile struct {
	*os.File
	release func()
}

func (f openArchiveFile) Close() error {
	if f.release != nil {
		defer f.release()
	}
	return f.File.Close()
}

func openSACAt(rootPath, relative string) (*os.File, error) {
	root, err := os.OpenRoot(rootPath)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	return root.Open(relative)
}

func (s *Server) openFile(c *gin.Context, waveform bool) (*openArchiveFile, string, bool) {
	id := c.Param("id")
	if !protocol.ValidID(id) {
		c.Status(404)
		return nil, "", false
	}
	if s.catalog == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "SAC 文件索引暂不可用"})
		return nil, "", false
	}
	file, err := s.catalog.get(id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			c.Status(404)
		} else {
			failed(c, err)
		}
		return nil, "", false
	}
	name, relative := file.Name, file.Relative
	f, err := openSACAt(s.cfg.Storage, relative)
	if err != nil {
		// The Bolt catalog follows SQLite asynchronously after a local rename.
		var updatedName, updatedRelative, archiveRoot, archiveRelative string
		lookupErr := s.readDB().QueryRowContext(c.Request.Context(), `SELECT f.name,f.relative,
			COALESCE(m.target_root,''),COALESCE(m.target_relative,'') FROM files f
			LEFT JOIN sac_archive_moves m ON m.file_id=f.id WHERE f.id=?`, id).
			Scan(&updatedName, &updatedRelative, &archiveRoot, &archiveRelative)
		if lookupErr != nil && !errors.Is(lookupErr, sql.ErrNoRows) {
			failed(c, lookupErr)
			return nil, "", false
		}
		if lookupErr == nil && updatedRelative != relative {
			f, err = openSACAt(s.cfg.Storage, updatedRelative)
			name = updatedName
		}
		if err != nil && archiveRoot != "" {
			release, ok := s.acquireArchiveRead(archiveRoot, waveform)
			if !ok {
				c.JSON(http.StatusTooManyRequests, gin.H{"error": "该归档位置正在处理其他读取请求"})
				return nil, "", false
			}
			f, err = openSACAt(archiveRoot, archiveRelative)
			if err != nil {
				release()
				c.JSON(http.StatusServiceUnavailable, gin.H{"error": "该文件所在的归档位置暂不可用"})
				return nil, "", false
			}
			return &openArchiveFile{f, release}, updatedName, true
		}
	}
	if errors.Is(err, os.ErrNotExist) {
		c.Status(http.StatusNotFound)
		return nil, "", false
	}
	if err != nil {
		failed(c, err)
		return nil, "", false
	}
	var release func()
	if waveform {
		var ok bool
		release, ok = s.acquireArchiveRead(s.cfg.Storage, true)
		if !ok {
			f.Close()
			c.JSON(http.StatusTooManyRequests, gin.H{"error": "正在读取另一个本地波形，请稍后重试"})
			return nil, "", false
		}
	}
	return &openArchiveFile{f, release}, name, true
}

func (s *Server) list(sqlText string) gin.HandlerFunc {
	return func(c *gin.Context) {
		rows, err := query(c.Request.Context(), s.readDB(), sqlText)
		if err != nil {
			failed(c, err)
			return
		}
		c.JSON(200, rows)
	}
}

func query(ctx context.Context, db *sql.DB, statement string, args ...any) ([]map[string]any, error) {
	rows, err := db.QueryContext(ctx, statement, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	columns, err := rows.Columns()
	if err != nil {
		return nil, err
	}
	results := make([]map[string]any, 0)
	for rows.Next() {
		values := make([]any, len(columns))
		ptr := make([]any, len(columns))
		for i := range values {
			ptr[i] = &values[i]
		}
		if err = rows.Scan(ptr...); err != nil {
			return nil, fmt.Errorf("read status: %w", err)
		}
		row := make(map[string]any, len(columns))
		for i, key := range columns {
			row[key] = values[i]
		}
		results = append(results, row)
	}
	return results, rows.Err()
}
