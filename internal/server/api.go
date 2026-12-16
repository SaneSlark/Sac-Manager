package server

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/config"
	"sacmanager/internal/jopens"
	"sacmanager/internal/protocol"
	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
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
	if s.jopens != nil {
		s.jopensRoutes(api.Group("/jopens"))
	}
	api.GET("/session", func(c *gin.Context) { c.Status(http.StatusNoContent) })
	api.POST("/admin/shutdown", func(c *gin.Context) {
		if s.requestShutdown == nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "停机暂不可用"})
			return
		}
		s.requestShutdown()
		c.JSON(http.StatusAccepted, gin.H{"stopping": true})
	})
	s.overviewRoutes(api, client)
	s.projectRoutes(api)
	s.healthRoutes(api)
	s.stationRoutes(api)
	s.storageRoutes(api, client)
	s.settingsRoutes(api)
	s.fileRoutes(api)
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
	if c.Request != nil {
		log.Printf("API %s %s: %v", c.Request.Method, c.Request.URL.Path, err)
	} else {
		log.Printf("API error: %v", err)
	}
	_ = c.Error(err)
	c.JSON(500, gin.H{"error": "请求失败，请检查服务状态"})
}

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

func (s *Server) settingsRoutes(api *gin.RouterGroup) {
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
			"archive_late_window": settings.ArchiveLateWindow.String(),
			"mqtt_max_past":       settings.MaxPast.String(),
			"frame_cache_mib":     pending.FrameCacheMiB,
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
			MQTTMaxPast       *string                 `json:"mqtt_max_past"`
			ArchiveLateWindow *string                 `json:"archive_late_window"`
			FrameCacheMiB     *config.FrameCacheMiB   `json:"frame_cache_mib"`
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
				c.JSON(http.StatusBadRequest, gin.H{"error": "归档等待期至少为 1 小时，例如 24h"})
				return
			}
			pending.Direct.ArchiveLateWindow = lateWindow
		}
		if request.MQTTMaxPast != nil {
			d, err := time.ParseDuration(strings.TrimSpace(*request.MQTTMaxPast))
			if err != nil || d < time.Hour {
				c.JSON(400, gin.H{"error": "MQTT 接收时限至少为 1 小时"})
				return
			}
			pending.Direct.MaxPast = d
		}
		if request.FrameCacheMiB != nil {
			if !request.FrameCacheMiB.Valid() {
				c.JSON(http.StatusBadRequest, gin.H{"error": "波形缓存容量必须为有效的正整数（MiB）"})
				return
			}
			pending.FrameCacheMiB = *request.FrameCacheMiB
		}
		if request.MQTTBroker != nil {
			brokerAddress := strings.TrimSpace(*request.MQTTBroker)
			if !config.ValidMQTTBroker(brokerAddress) {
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
		running := s.cfg
		archiveUpdated := false
		if s.archives != nil {
			if request.ArchiveTargets != nil {
				// A location can overlap the old buffer when both paths are edited.
				// In that case save it for restart, when the new buffer will be active.
				if _, err := config.NormalizeArchiveTargets(running.Storage, pending.ArchiveTargets); err == nil {
					archiveUpdated = s.archives.update(pending.ArchiveTargets)
				}
			}
			running.ArchiveTargets = s.archives.requested.Load().targets
		}
		if s.frameCacheStatus != nil {
			if cache := s.frameCacheStatus(); cache != nil {
				running.FrameCacheMiB = config.FrameCacheMiB(cache.CapacityBytes >> 20)
			}
		}
		cacheApplied, cachePending := false, false
		if request.FrameCacheMiB != nil && s.resizeFrameCache != nil {
			applied := s.resizeFrameCache(int64(pending.FrameCacheMiB) << 20)
			wait, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
			select {
			case <-applied:
				cacheApplied = pending.FrameCacheMiB != running.FrameCacheMiB
			case <-wait.Done():
				cachePending = true
			}
			cancel()
			running.FrameCacheMiB = pending.FrameCacheMiB
		}
		archivePending := s.archiveTargetsPending()
		c.JSON(http.StatusOK, gin.H{
			"saved": true, "restart_required": !reflect.DeepEqual(running, pending),
			"frame_cache_applied": cacheApplied, "frame_cache_pending": cachePending,
			"archive_targets_applied": archiveUpdated && !archivePending, "archive_targets_pending": archivePending,
		})
	})
}

func (s *Server) jopensRoutes(g *gin.RouterGroup) {
	m := s.jopens
	g.GET("", func(c *gin.Context) { c.JSON(200, m.Status()) })
	g.GET("/status", func(c *gin.Context) {
		s := m.Status()
		hour, err := m.LastHour(c.Request.Context(), s.Config, time.Now())
		c.JSON(200, struct {
			Hour      *wave.JOPENSHour `json:"hour"`
			HourError bool             `json:"hour_error"`
			Manual    jopens.Progress  `json:"manual"`
			Shared    int              `json:"shared"`
			jopens.StreamStatus
			jopens.Health
			Integrity jopens.IntegrityStatus `json:"integrity"`
			Auto      jopens.Progress        `json:"auto"`
			Selected  int                    `json:"scheduled_count"`
			Interval  int                    `json:"interval"`
			Delay     int                    `json:"delay"`
		}{hour, err != nil, s.History, s.Config.SharedCount(), s.Stream, m.Health(), s.Integrity, s.Auto, len(s.Config.Scheduled), s.Config.Interval, s.Config.Delay})
	})
	g.GET("/file-counts", func(c *gin.Context) {
		counts, err := m.FileCounts(c.Request.Context())
		if err != nil {
			failed(c, err)
			return
		}
		c.JSON(200, counts)
	})
	g.GET("/stations", func(c *gin.Context) {
		c.JSON(200, m.Stations())
	})
	g.GET("/repairs", func(c *gin.Context) {
		page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
		result, err := m.Tasks(c.Request.Context(), c.Query("search"), c.DefaultQuery("state", "all"), page)
		if err != nil {
			c.JSON(400, gin.H{"error": err.Error()})
			return
		}
		c.JSON(200, result)
	})
	g.POST("/repairs/retry", func(c *gin.Context) {
		var body struct {
			Tasks []jopens.TaskKey `json:"tasks"`
		}
		if err := c.ShouldBindJSON(&body); err != nil {
			c.JSON(400, gin.H{"error": "无效的任务选择"})
			return
		}
		if err := m.RetryTasks(c.Request.Context(), body.Tasks); err != nil {
			c.JSON(409, gin.H{"error": err.Error()})
			return
		}
		c.JSON(202, gin.H{"queued": len(body.Tasks)})
	})
	g.PUT("/login", func(c *gin.Context) {
		var cfg jopens.Config
		if err := c.ShouldBindJSON(&cfg); err != nil {
			c.JSON(400, gin.H{"error": "登录参数错误"})
			return
		}
		if err := m.CheckLogin(c.Request.Context(), cfg); err != nil {
			c.JSON(400, gin.H{"error": err.Error()})
			return
		}
		c.JSON(200, gin.H{"ok": true})
	})
	g.PUT("", func(c *gin.Context) {
		var cfg jopens.Config
		if err := c.ShouldBindJSON(&cfg); err != nil {
			c.JSON(400, gin.H{"error": "配置格式错误"})
			return
		}
		if err := m.Update(c.Request.Context(), cfg); err != nil {
			c.JSON(400, gin.H{"error": err.Error()})
			return
		}
		c.JSON(200, m.Status())
	})
	g.PUT("/menu", func(c *gin.Context) {
		var in struct {
			Address string `json:"address"`
		}
		if err := c.ShouldBindJSON(&in); err != nil {
			c.JSON(400, gin.H{"error": "地址格式错误"})
			return
		}
		ids, err := jopens.Menu(c.Request.Context(), in.Address)
		if err != nil {
			c.JSON(400, gin.H{"error": err.Error()})
			return
		}
		c.JSON(200, ids)
	})
	g.PUT("/history", func(c *gin.Context) {
		var in struct {
			Config jopens.Config `json:"config"`
			Begin  string        `json:"begin"`
			End    string        `json:"end"`
		}
		if err := c.ShouldBindJSON(&in); err != nil {
			c.JSON(400, gin.H{"error": "补采参数错误"})
			return
		}
		begin, err1 := time.ParseInLocation(time.DateTime, in.Begin, sac.China)
		end, err2 := time.ParseInLocation(time.DateTime, in.End, sac.China)
		if err1 != nil || err2 != nil {
			c.JSON(400, gin.H{"error": "请填写起止时间"})
			return
		}
		if err := m.History(in.Config, begin, end); err != nil {
			c.JSON(400, gin.H{"error": err.Error()})
			return
		}
		c.JSON(202, m.Status())
	})
	g.POST("/history/resume", func(c *gin.Context) {
		if err := m.ResumeHistory(); err != nil {
			c.JSON(409, gin.H{"error": err.Error()})
			return
		}
		c.JSON(202, m.Status())
	})
	g.DELETE("/history/checkpoint", func(c *gin.Context) {
		if err := m.DiscardHistory(); err != nil {
			c.JSON(409, gin.H{"error": err.Error()})
			return
		}
		c.JSON(200, m.Status())
	})
	g.DELETE("/history", func(c *gin.Context) { m.StopHistory(); c.JSON(200, m.Status()) })
}
