package server

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/protocol"
	"sacmanager/internal/wave"
)

func (s *Server) projectRoutes(api *gin.RouterGroup) {
	api.GET("/projects", s.listProjects)
	api.PUT("/projects/:id", s.saveProject)
	api.DELETE("/projects/:id", s.deleteProject)
	api.GET("/projects/:id/stations", func(c *gin.Context) {
		id := c.Param("id")
		if !protocol.ValidName(id) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "项目编号无效"})
			return
		}
		statement := `SELECT ps.station,ps.name FROM project_stations ps
			JOIN projects p ON p.id=ps.project LEFT JOIN project_numbers n ON n.project=p.id
			WHERE COALESCE(n.number,p.id)=? AND COALESCE(n.deleted,0)=0 ORDER BY ps.station`
		args := []any{id}
		if s.cfg.Direct != nil && id == s.cfg.Direct.Project {
			liveIDs := make([]string, 0)
			for _, row := range s.activity.online(time.Now().Add(-s.runtimeConfig().OnlineFor)) {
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
				SELECT 1 FROM project_stations ps LEFT JOIN project_numbers n ON n.project=ps.project
				WHERE ps.station=o.station AND COALESCE(n.deleted,0)=0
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
		result, err := s.db.ExecContext(c.Request.Context(), `INSERT INTO project_stations(project,station,name)
			SELECT p.id,?,? FROM projects p LEFT JOIN project_numbers n ON n.project=p.id
			WHERE COALESCE(n.number,p.id)=? AND COALESCE(n.deleted,0)=0
			ON CONFLICT(project,station) DO UPDATE SET name=excluded.name`, station, strings.TrimSpace(row.Name), id)
		if err != nil {
			failed(c, err)
			return
		}
		if count, _ := result.RowsAffected(); count == 0 {
			c.JSON(http.StatusNotFound, gin.H{"error": "项目不存在"})
			return
		}
		c.Status(http.StatusNoContent)
	})
}

func (s *Server) stationRoutes(api *gin.RouterGroup) {
	api.DELETE("/stations", s.deleteOfflineStation)
	api.GET("/stations/projects", func(c *gin.Context) {
		ctx, db := c.Request.Context(), s.readDB()
		var defaultProjectName string
		if err := db.QueryRowContext(ctx, `SELECT COALESCE((SELECT name FROM projects WHERE id=?1), ?1)`, s.cfg.Direct.Project).Scan(&defaultProjectName); err != nil {
			failed(c, err)
			return
		}
		assignments, err := query(ctx, db, `SELECT ps.station,p.name AS project_name
			FROM project_stations ps JOIN projects p ON p.id=ps.project
			LEFT JOIN project_numbers n ON n.project=p.id WHERE COALESCE(n.deleted,0)=0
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
			strftime('%Y-%m-%dT%H:%M:%S',NULLIF(s.sample_ns,0)/1000000000,'unixepoch') || printf('.%09dZ',s.sample_ns%1000000000) AS latest,
			CAST(s.sample_ns AS TEXT) AS last_sample_ns,CAST(s.seen_ns AS TEXT) AS seen_ns,
			s.seen_ns/1000000000 AS seen,s.frames,s.sample_ns/1000000000 AS last_sample,s.seen_ns>=? AS online
			FROM stations s LEFT JOIN project_stations p ON p.project=s.project AND p.station=s.device
			ORDER BY s.project,s.device,s.network,s.station_group LIMIT 10000`,
			s.cfg.Direct.Project, time.Now().Add(-s.runtimeConfig().OnlineFor).UnixNano(),
		)
		if err != nil {
			failed(c, err)
			return
		}
		c.JSON(200, results)
	})
}

func (s *Server) deleteOfflineStation(c *gin.Context) {
	id := c.Query("id")
	seen, err := strconv.ParseInt(c.Query("seen_ns"), 10, 64)
	if id == "" || err != nil || seen < 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "台站标识或最后收数时间无效"})
		return
	}
	ctx := c.Request.Context()
	project := s.cfg.Direct.Project
	var station wave.Station
	err = s.readDB().QueryRowContext(ctx, `SELECT network,station_group,substr(node,instr(node,':')+1)
		FROM wave_stations WHERE project=? AND node=?`, project, id).Scan(&station.Network, &station.Group, &station.Node)
	if errors.Is(err, sql.ErrNoRows) {
		c.Status(http.StatusNotFound)
		return
	}
	if err != nil {
		failed(c, err)
		return
	}
	// MQTT activity can precede the SQLite batch commit.
	since := time.Now().Add(-s.runtimeConfig().OnlineFor)
	s.activity.mu.Lock()
	last, known := s.activity.seen[station]
	s.activity.mu.Unlock()
	if known && last >= since.Unix() {
		c.JSON(http.StatusConflict, gin.H{"error": "台站已上线，无法删除"})
		return
	}
	result, err := s.db.ExecContext(ctx, `DELETE FROM wave_stations
		WHERE project=? AND node=? AND seen_ns=? AND seen_ns<?`, project, id, seen, since.UnixNano())
	if err != nil {
		failed(c, err)
		return
	}
	if n, err := result.RowsAffected(); err != nil {
		failed(c, err)
	} else if n == 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "台站已上线或记录已更新，请刷新后重试"})
	} else {
		c.Status(http.StatusNoContent)
	}
}

func (s *Server) defaultProject() string {
	if s.cfg.Direct != nil {
		return s.cfg.Direct.Project
	}
	return ""
}

func (s *Server) listProjects(c *gin.Context) {
	rows, err := query(c.Request.Context(), s.readDB(), `SELECT COALESCE(n.number,p.id) AS id,p.name,
		COALESCE(f.files,0) AS files,COALESCE(f.bytes,0) AS bytes,p.id<>? AS number_editable
		FROM projects p LEFT JOIN file_projects f ON f.project=p.id
		LEFT JOIN project_numbers n ON n.project=p.id WHERE COALESCE(n.deleted,0)=0 ORDER BY id`, s.defaultProject())
	if err != nil {
		failed(c, err)
		return
	}
	c.JSON(http.StatusOK, rows)
}

func (s *Server) saveProject(c *gin.Context) {
	var row struct {
		Name       string `json:"name"`
		NewID      string `json:"new_id"`
		CreateOnly bool   `json:"create_only"`
	}
	id := c.Param("id")
	if !protocol.ValidName(id) || c.ShouldBindJSON(&row) != nil || strings.TrimSpace(row.Name) == "" || len(row.Name) > 128 ||
		(row.NewID != "" && (!protocol.ValidName(row.NewID) || row.CreateOnly)) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "项目编号或名称无效"})
		return
	}
	ctx := c.Request.Context()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		failed(c, err)
		return
	}
	defer tx.Rollback()
	key, err := projectKey(ctx, tx, id)
	if err != nil {
		failed(c, err)
		return
	}
	name := strings.TrimSpace(row.Name)
	switch {
	case row.NewID != "":
		if key == "" {
			c.JSON(http.StatusNotFound, gin.H{"error": "项目不存在"})
			return
		}
		if row.NewID != id {
			if key == s.defaultProject() {
				c.JSON(http.StatusConflict, gin.H{"error": "默认采集项目的编号不可修改"})
				return
			}
			target, err := projectKey(ctx, tx, row.NewID)
			if err != nil {
				failed(c, err)
				return
			}
			if target != "" || row.NewID == s.defaultProject() {
				c.JSON(http.StatusConflict, gin.H{"error": "项目编号已存在"})
				return
			}
			// The storage key also determines file IDs and stays fixed across renames.
			if _, err := tx.ExecContext(ctx, `INSERT INTO project_numbers(project,number) VALUES(?,?)
				ON CONFLICT(project) DO UPDATE SET number=excluded.number`, key, row.NewID); err != nil {
				failed(c, err)
				return
			}
		}
		_, err = tx.ExecContext(ctx, `UPDATE projects SET name=? WHERE id=?`, name, key)
	case row.CreateOnly && (key != "" || id == s.defaultProject()):
		c.JSON(http.StatusConflict, gin.H{"error": "项目编号已存在"})
		return
	case key != "":
		_, err = tx.ExecContext(ctx, `UPDATE projects SET name=? WHERE id=?`, name, key)
	default:
		key = id
		var occupied bool
		if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM projects WHERE id=?)`, key).Scan(&occupied); err != nil {
			failed(c, err)
			return
		}
		if occupied {
			key = "@" + rand.Text()
			if _, err := tx.ExecContext(ctx, `INSERT INTO project_numbers(project,number) VALUES(?,?)`, key, id); err != nil {
				failed(c, err)
				return
			}
		}
		_, err = tx.ExecContext(ctx, `INSERT INTO projects VALUES(?,?)`, key, name)
	}
	if err == nil {
		err = tx.Commit()
	}
	if err != nil {
		failed(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) deleteProject(c *gin.Context) {
	id := c.Param("id")
	if !protocol.ValidName(id) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "项目编号无效"})
		return
	}
	if id == s.defaultProject() {
		c.JSON(http.StatusConflict, gin.H{"error": "默认采集项目不可删除"})
		return
	}
	result, err := s.db.ExecContext(c.Request.Context(), `INSERT INTO project_numbers(project,number,deleted)
		SELECT p.id,?,1 FROM projects p LEFT JOIN project_numbers n ON n.project=p.id
		WHERE COALESCE(n.number,p.id)=? AND COALESCE(n.deleted,0)=0 AND p.id<>?
		ON CONFLICT(project) DO UPDATE SET deleted=1`, id, id, s.defaultProject())
	if err != nil {
		failed(c, err)
		return
	}
	if count, _ := result.RowsAffected(); count == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "项目不存在"})
		return
	}
	c.Status(http.StatusNoContent)
}

func projectKey(ctx context.Context, tx *sql.Tx, number string) (string, error) {
	var key string
	err := tx.QueryRowContext(ctx, `SELECT p.id FROM projects p LEFT JOIN project_numbers n ON n.project=p.id
		WHERE COALESCE(n.number,p.id)=? AND COALESCE(n.deleted,0)=0`, number).Scan(&key)
	if errors.Is(err, sql.ErrNoRows) {
		err = nil
	}
	return key, err
}
