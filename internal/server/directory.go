package server

import (
	"context"
	"encoding/base64"
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
)

const directoryPrefix = "dir."

type directoryFile struct {
	ID       string    `json:"id"`
	Name     string    `json:"name"`
	Size     int64     `json:"size"`
	Modified time.Time `json:"modified"`
	*directoryTrace
}

type directoryTrace struct {
	Station string  `json:"station"`
	Channel string  `json:"channel"`
	Start   string  `json:"start"`
	Delta   float64 `json:"delta"`
	Points  int     `json:"points"`
	Missing int     `json:"missing"`
}

func directoryID(target, name string) string {
	return directoryPrefix + base64.RawURLEncoding.EncodeToString([]byte(target+"\x00"+name))
}

// Both listings and file reads must resolve the current target and verify its volume.
func (s *Server) directoryRoot(c *gin.Context, target string, waveform bool) (*os.Root, []string, func()) {
	rootPath := s.cfg.Storage
	targets := []string{}
	for _, t := range s.archiveTargets() {
		targets = append(targets, t.ID)
		if target != "" && t.ID == target {
			rootPath = t.Path
		}
	}
	if target != "" && rootPath == s.cfg.Storage {
		c.JSON(http.StatusBadRequest, gin.H{"error": "归档位置不存在"})
		return nil, nil, nil
	}
	release, ok := s.acquireArchiveRead(rootPath, waveform)
	if !ok {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "存储位置繁忙，请稍后重试"})
		return nil, nil, nil
	}
	ctx := c.Request.Context()
	var root *os.Root
	var err error
	if target == "" {
		root, err = os.OpenRoot(rootPath)
	} else {
		root, err = wave.OpenArchiveRoot(ctx, s.db, rootPath)
	}
	if err != nil {
		release()
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "存储位置暂不可用，请检查存储设置", "targets": targets})
		return nil, nil, nil
	}
	return root, targets, release
}

func localDirectoryPath(name string) (string, bool) {
	if !fs.ValidPath(name) || strings.ContainsAny(name, "\\\x00") {
		return "", false
	}
	relative, err := filepath.Localize(name)
	return relative, err == nil
}

func (s *Server) openDirectoryFile(c *gin.Context, id string, waveform bool) (*openArchiveFile, string, bool) {
	raw, err := base64.RawURLEncoding.DecodeString(strings.TrimPrefix(id, directoryPrefix))
	target, name, ok := strings.Cut(string(raw), "\x00")
	relative, valid := localDirectoryPath(name)
	if err != nil || !ok || !valid || !strings.EqualFold(path.Ext(name), ".sac") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "SAC 文件路径无效"})
		return nil, "", false
	}
	root, _, release := s.directoryRoot(c, target, waveform)
	if root == nil {
		return nil, "", false
	}
	defer root.Close()
	info, err := root.Lstat(relative)
	if err == nil && info.Mode().IsRegular() {
		if f, err := root.Open(relative); err == nil {
			if opened, err := f.Stat(); err == nil && os.SameFile(info, opened) && opened.Mode().IsRegular() {
				return &openArchiveFile{f, release}, path.Base(name), true
			}
			f.Close()
		}
	}
	release()
	c.JSON(http.StatusNotFound, gin.H{"error": "SAC 文件不存在或无法读取，请刷新目录"})
	return nil, "", false
}

func (s *Server) listSACDirectory(c *gin.Context) {
	dir := c.DefaultQuery("path", ".")
	relative, ok := localDirectoryPath(dir)
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "目录路径无效"})
		return
	}
	target := c.Query("target")
	root, targets, release := s.directoryRoot(c, target, false)
	if root == nil {
		return
	}
	defer release()
	defer root.Close()
	info, err := root.Lstat(relative)
	if err != nil || !info.IsDir() {
		c.JSON(http.StatusNotFound, gin.H{"error": "目录不存在或无法访问"})
		return
	}
	entries, err := fs.ReadDir(root.FS(), dir)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "无法读取目录"})
		return
	}
	folders, files := []string{}, []string{}
	details := c.Query("details") == "1"
	items := []directoryFile{}
	for _, entry := range entries {
		if c.Request.Context().Err() != nil {
			return
		}
		if entry.IsDir() {
			folders = append(folders, entry.Name())
		} else if entry.Type().IsRegular() && strings.EqualFold(path.Ext(entry.Name()), ".sac") {
			if details {
				info, err := entry.Info()
				if err != nil || !info.Mode().IsRegular() {
					continue
				}
				items = append(items, directoryFile{
					ID: directoryID(target, path.Join(dir, entry.Name())), Name: entry.Name(),
					Size: info.Size(), Modified: info.ModTime(),
				})
				continue
			}
			files = append(files, entry.Name())
		}
	}
	if details {
		s.directoryTraces(c.Request.Context(), root, dir, target, items)
		if c.Request.Context().Err() != nil {
			return
		}
		c.JSON(http.StatusOK, gin.H{"targets": targets, "folders": folders, "files": items})
	} else {
		c.JSON(http.StatusOK, gin.H{"targets": targets, "folders": folders, "files": files})
	}
}

func (s *Server) directoryTraces(ctx context.Context, root *os.Root, dir, target string, items []directoryFile) {
	// Avoid reading an entire hour of waveforms from a NAS for indexed files.
	// Finish each SQLite query before doing any disk reads.
	if db := s.readDB(); db != nil {
		for start := 0; start < len(items); start += 256 {
			batch := items[start:min(start+256, len(items))]
			paths := make(map[string]*directoryFile, len(batch))
			args := make([]any, 0, len(batch)+2)
			for i := range batch {
				name := path.Join(dir, batch[i].Name)
				paths[name] = &batch[i]
				args = append(args, name)
			}
			query := `SELECT f.relative,f.size,f.station,f.channel,f.start,f.delta,f.points,w.missing
				FROM files f JOIN wave_hours w ON w.project=f.project AND w.relative=f.relative
				LEFT JOIN sac_archive_moves m ON m.file_id=f.id
				WHERE f.source='mqtt-direct' AND f.relative IN (` + strings.Repeat("?,", len(batch)-1) + "?)"
			if target == "" {
				query += " AND COALESCE(m.local_removed,0)=0"
			} else {
				query += " AND m.target_id=? AND m.target_root=? AND m.target_relative=f.relative"
				args = append(args, target, root.Name())
			}
			rows, err := db.QueryContext(ctx, query, args...)
			if err != nil {
				break
			}
			for rows.Next() {
				var name string
				var size int64
				var t directoryTrace
				if rows.Scan(&name, &size, &t.Station, &t.Channel, &t.Start, &t.Delta, &t.Points, &t.Missing) == nil {
					if item := paths[name]; item != nil && item.Size == size && t.Points > 0 && t.Missing >= 0 && t.Missing <= t.Points {
						item.directoryTrace = &t
					}
				}
			}
			rows.Close()
		}
	}
	var buf []byte
	for i := range items {
		if ctx.Err() != nil {
			return
		}
		item := &items[i]
		if item.directoryTrace != nil || item.Size < 632 {
			continue
		}
		relative, ok := localDirectoryPath(path.Join(dir, item.Name))
		if !ok {
			continue
		}
		f, err := root.Open(relative)
		if err != nil {
			continue
		}
		h, err := sac.Read(f)
		if err == nil {
			if buf == nil {
				buf = make([]byte, 64<<10)
			}
			missing, err := h.CountMissing(ctx, f, buf)
			if err == nil {
				item.directoryTrace = &directoryTrace{h.Station, h.Channel, h.Start.Format(time.RFC3339Nano), h.Delta, h.Points, missing}
			}
		}
		f.Close()
	}
}
