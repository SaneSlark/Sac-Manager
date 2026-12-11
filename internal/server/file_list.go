package server

import (
	"context"
	"encoding/base64"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/protocol"
	"sacmanager/internal/sac"
)

const dateLayout = "2006-01-02"

type fileStorageLocation struct {
	LocalPath     string `json:"local_path,omitempty"`
	ArchiveTarget string `json:"archive_target,omitempty"`
	ArchivePath   string `json:"archive_path,omitempty"`
}

type fileListItem struct {
	catalogFile
	Location *fileStorageLocation `json:"storage_location,omitempty"`
}

func (s *Server) listFiles(c *gin.Context) {
	keyword, project := strings.TrimSpace(c.Query("q")), c.Query("project")
	if len(keyword) > 128 || (project != "" && !protocol.ValidName(project)) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "搜索条件无效"})
		return
	}
	now := time.Now().In(sac.China)
	to, err := time.ParseInLocation(dateLayout, c.DefaultQuery("to", now.Format(dateLayout)), sac.China)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "结束日期无效"})
		return
	}
	from, err := time.ParseInLocation(dateLayout, c.DefaultQuery("from", to.AddDate(0, 0, -6).Format(dateLayout)), sac.China)
	if err != nil || from.After(to) || to.After(from.AddDate(0, 0, 30)) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请选择有效的日期范围，单次最多 31 天"})
		return
	}
	hour := -1
	if value := c.Query("hour"); value != "" {
		hour, err = strconv.Atoi(value)
		if err != nil || hour < 0 || hour > 23 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "小时必须在 0 到 23 之间"})
			return
		}
	}
	end := to.AddDate(0, 0, 1)
	var after time.Time
	afterID := ""
	if cursor := c.Query("cursor"); cursor != "" {
		raw, err := base64.RawURLEncoding.DecodeString(cursor)
		stamp, id, ok := strings.Cut(string(raw), "|")
		instant, stampErr := time.Parse(time.RFC3339Nano, stamp)
		if err != nil || !ok || stampErr != nil || !protocol.ValidID(id) || instant.Before(from) || !instant.Before(end) ||
			(hour >= 0 && instant.In(sac.China).Hour() != hour) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "分页游标无效"})
			return
		}
		after, afterID = instant, id
	}
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "50"))
	limit = min(max(1, limit), 1000)
	if s.catalog == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "SAC 文件索引暂不可用"})
		return
	}
	countTotal := c.Query("include_total") != "0"
	publicNumbers, storageProject, err := s.fileProjectNumbers(c.Request.Context(), project)
	if err != nil {
		failed(c, err)
		return
	}
	items, total, err := s.catalog.list(c.Request.Context(), from, end, hour, storageProject, keyword, after, afterID, limit+1, countTotal)
	if err != nil {
		failed(c, err)
		return
	}
	next := ""
	if len(items) > limit {
		items = items[:limit]
		last := items[limit-1]
		next = base64.RawURLEncoding.EncodeToString([]byte(last.Start + "|" + last.ID))
	}
	locations, err := s.fileStorageLocations(c.Request.Context(), items)
	if err != nil {
		failed(c, err)
		return
	}
	listed := make([]fileListItem, 0, len(items))
	for _, item := range items {
		if project, exists := publicNumbers[item.Project]; exists {
			item.Project = project.number
			item.ProjectDeleted = project.deleted
		}
		listed = append(listed, fileListItem{catalogFile: item, Location: locations[item.ID]})
	}
	result := gin.H{"items": listed, "next_cursor": next, "from": from.Format(dateLayout), "to": to.Format(dateLayout)}
	if countTotal {
		result["total"] = total
	}
	c.JSON(http.StatusOK, result)
}

func (s *Server) fileStorageLocations(ctx context.Context, items []catalogFile) (map[string]*fileStorageLocation, error) {
	if len(items) == 0 {
		return nil, nil
	}
	ids := make([]any, len(items))
	for i, item := range items {
		ids[i] = item.ID
	}
	// Moves are committed in SQLite independently of updates to the Bolt list.
	placeholders := strings.Repeat("?,", len(ids)-1) + "?"
	rows, err := s.readDB().QueryContext(ctx, `SELECT f.id,f.relative,COALESCE(m.target_id,''),
		COALESCE(m.target_root,''),COALESCE(m.target_relative,''),COALESCE(m.local_removed,0)
		FROM files f LEFT JOIN sac_archive_moves m ON m.file_id=f.id WHERE f.id IN (`+placeholders+`)`, ids...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	locations := make(map[string]*fileStorageLocation, len(items))
	for rows.Next() {
		var id, relative, target, root, remote string
		var removed bool
		if err := rows.Scan(&id, &relative, &target, &root, &remote, &removed); err != nil {
			return nil, err
		}
		location := &fileStorageLocation{ArchiveTarget: target}
		if !removed {
			location.LocalPath = filepath.Join(s.cfg.Storage, filepath.FromSlash(relative))
		}
		if target != "" {
			location.ArchivePath = filepath.Join(root, filepath.FromSlash(remote))
		}
		locations[id] = location
	}
	return locations, rows.Err()
}

type fileProjectNumber struct {
	number  string
	deleted bool
}

func (s *Server) fileProjectNumbers(ctx context.Context, number string) (map[string]fileProjectNumber, string, error) {
	rows, err := s.readDB().QueryContext(ctx, `SELECT project,number,deleted FROM project_numbers`)
	if err != nil {
		return nil, "", err
	}
	defer rows.Close()
	publicNumbers := make(map[string]fileProjectNumber)
	var matchingKey string
	for rows.Next() {
		var key string
		var project fileProjectNumber
		if err := rows.Scan(&key, &project.number, &project.deleted); err != nil {
			return nil, "", err
		}
		publicNumbers[key] = project
		if !project.deleted && project.number == number {
			matchingKey = key
		}
	}
	if matchingKey == "" {
		matchingKey = number
		if _, hasPublicNumber := publicNumbers[number]; hasPublicNumber {
			matchingKey = "@" // No project uses this key.
		}
	}
	return publicNumbers, matchingKey, rows.Err()
}
