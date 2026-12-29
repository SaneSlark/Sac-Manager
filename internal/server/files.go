package server

import (
	"archive/zip"
	"context"
	"database/sql"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"math"
	"mime"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/protocol"
	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
)

func (s *Server) fileRoutes(api *gin.RouterGroup) {
	api.GET("/files", s.listFiles)
	api.POST("/files/query", s.listFiles)
	api.GET("/files/directory", s.listSACDirectory)
	api.POST("/files/batch-download", s.downloadFiles)
	api.GET("/files/:id/download", func(c *gin.Context) {
		f, name, ok := s.openFile(c, c.Param("id"), false)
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
		releaseResources(c.Request)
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
		f, _, ok := s.openFile(c, c.Param("id"), true)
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

func (s *Server) openFile(c *gin.Context, id string, waveform bool) (*openArchiveFile, string, bool) {
	if strings.HasPrefix(id, directoryPrefix) {
		return s.openDirectoryFile(c, id, waveform)
	}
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
			f, err = wave.OpenArchiveFile(c.Request.Context(), s.db, archiveRoot, archiveRelative)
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
	offset, err := strconv.Atoi(c.DefaultQuery("offset", "0"))
	if err != nil || offset < 0 || offset > math.MaxInt-limit-1 || (offset > 0 && afterID != "") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "分页偏移量无效，不能与游标同时使用"})
		return
	}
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
	direction := c.DefaultQuery("order", "desc")
	base := fileOrder{Key: c.DefaultQuery("sort", "start"), Descending: direction == "desc"}
	if !base.valid() || (direction != "asc" && direction != "desc") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "排序参数无效"})
		return
	}
	var ordering *fileOrdering
	if c.Request.Method == http.MethodPost {
		var selection struct {
			IDs   []string  `json:"ids"`
			Order fileOrder `json:"order"`
		}
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 8<<20)
		if c.ShouldBindJSON(&selection) != nil || !selection.Order.valid() {
			c.JSON(http.StatusBadRequest, gin.H{"error": "勾选排序参数无效"})
			return
		}
		pinned := make(map[string]bool, len(selection.IDs))
		for _, id := range selection.IDs {
			if !protocol.ValidID(id) {
				c.JSON(http.StatusBadRequest, gin.H{"error": "文件 ID 无效"})
				return
			}
			pinned[id] = true
		}
		ordering = &fileOrdering{base: base, selected: selection.Order, pinned: pinned, projects: publicNumbers}
	} else if base.Key != "start" || !base.Descending {
		ordering = &fileOrdering{base: base, projects: publicNumbers}
	}
	if ordering != nil && afterID != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "自定义排序请使用 offset 分页"})
		return
	}
	items, total, err := s.catalog.list(c.Request.Context(), from, end, hour, storageProject, keyword, after, afterID, offset, limit+1, countTotal, ordering)
	if err != nil {
		failed(c, err)
		return
	}
	next := ""
	if len(items) > limit {
		items = items[:limit]
		if ordering == nil {
			last := items[limit-1]
			next = base64.RawURLEncoding.EncodeToString([]byte(last.Start + "|" + last.ID))
		}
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

const maxBatchBytes int64 = 512 << 20

func checkDownloadSize(c *gin.Context, size, remaining int64) bool {
	if size < 0 || size > remaining {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "单批文件总量不能超过 512 MiB，请分批或单独下载"})
		return false
	}
	return true
}

func (s *Server) downloadFiles(c *gin.Context) {
	const maxBody = 128 << 10
	const filename = "SAC-files.zip"
	var request struct {
		IDs []string `json:"ids"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxBody)
	if err := c.ShouldBindJSON(&request); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "本次选择的文件过多，请分批下载"})
		} else {
			c.JSON(http.StatusBadRequest, gin.H{"error": "文件列表无效"})
		}
		return
	}
	if len(request.IDs) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请选择要下载的 SAC 文件"})
		return
	}
	if !s.downloadMu.TryLock() {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "已有批量下载正在进行，请稍后重试"})
		return
	}
	defer s.downloadMu.Unlock()
	seen := make(map[string]bool, len(request.IDs))
	ids := make([]string, 0, len(request.IDs))
	var estimated int64
	for _, id := range request.IDs {
		if seen[id] {
			continue
		}
		seen[id] = true
		if strings.HasPrefix(id, directoryPrefix) {
			// Directory files may not be catalogued. addDownloadFile checks
			// the actual size before writing each entry to the temporary ZIP.
			ids = append(ids, id)
			continue
		}
		if !protocol.ValidID(id) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "文件编号无效"})
			return
		}
		if s.catalog == nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "SAC 文件索引暂不可用"})
			return
		}
		item, err := s.catalog.get(id)
		if errors.Is(err, sql.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "所选 SAC 文件已不存在，请刷新列表后重试"})
			return
		}
		if err != nil {
			failed(c, err)
			return
		}
		if !checkDownloadSize(c, item.Size, maxBatchBytes-estimated) {
			return
		}
		estimated += item.Size
		ids = append(ids, id)
	}

	remaining := maxBatchBytes
	if runtime.GOOS == "windows" || runtime.GOOS == "linux" {
		_, free, err := diskSpace(os.TempDir())
		// Reserve room for ZIP metadata and other temporary files.
		const reserve = 128 << 20
		if err != nil || free < uint64(estimated)+reserve {
			c.JSON(http.StatusInsufficientStorage, gin.H{"error": "临时盘可用空间不足或无法读取，请稍后重试"})
			return
		}
		remaining = int64(min(free-reserve, uint64(maxBatchBytes)))
	}
	// Complete the ZIP on disk first so a read failure can still return an HTTP error.
	file, err := os.CreateTemp("", "sac-download-*.zip")
	if err != nil {
		failed(c, err)
		return
	}
	defer os.Remove(file.Name())
	defer file.Close()
	archive := zip.NewWriter(file)
	names := make(map[string]bool, len(ids))
	for _, id := range ids {
		if c.Request.Context().Err() != nil || !s.addDownloadFile(c, archive, id, names, &remaining) {
			return
		}
	}
	if err := archive.Close(); err != nil {
		failed(c, err)
		return
	}
	c.Header("Content-Type", "application/zip")
	c.Header("Content-Disposition", `attachment; filename="`+filename+`"`)
	releaseResources(c.Request)
	http.ServeContent(c.Writer, c.Request, filename, time.Time{}, file)
}

func (s *Server) addDownloadFile(c *gin.Context, archive *zip.Writer, id string, names map[string]bool, remaining *int64) bool {
	file, name, ok := s.openFile(c, id, false)
	if !ok {
		if c.Writer.Status() == http.StatusNotFound && !c.Writer.Written() {
			c.JSON(http.StatusNotFound, gin.H{"error": "所选 SAC 文件已不存在，请刷新列表后重试"})
		}
		return false
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		failed(c, err)
		return false
	}
	if !info.Mode().IsRegular() {
		c.JSON(http.StatusNotFound, gin.H{"error": "所选 SAC 文件已不存在，请刷新列表后重试"})
		return false
	}
	// The catalog can lag behind an on-disk replacement.
	if !checkDownloadSize(c, info.Size(), *remaining) {
		return false
	}
	*remaining -= info.Size()
	name = path.Base(strings.ReplaceAll(name, `\`, "/"))
	if name == "." || name == ".." || name == "/" || strings.Contains(name, ":") {
		name = id + ".sac"
	}
	ext := path.Ext(name)
	base := strings.TrimSuffix(name, ext)
	unique := name
	for suffix := 2; names[strings.ToLower(unique)]; suffix++ {
		unique = fmt.Sprintf("%s (%d)%s", base, suffix, ext)
	}
	names[strings.ToLower(unique)] = true
	entry, err := archive.CreateHeader(&zip.FileHeader{Name: unique, Method: zip.Store, Modified: info.ModTime()})
	if err == nil {
		_, err = io.CopyN(entry, contextReader{ctx: c.Request.Context(), reader: file}, info.Size())
	}
	if err != nil {
		if c.Request.Context().Err() == nil {
			failed(c, err)
		}
		return false
	}
	return true
}

type contextReader struct {
	ctx    context.Context
	reader io.Reader
}

func (r contextReader) Read(buffer []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.reader.Read(buffer)
}
