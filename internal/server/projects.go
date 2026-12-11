package server

import (
	"context"
	"crypto/rand"
	"database/sql"
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/protocol"
)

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
