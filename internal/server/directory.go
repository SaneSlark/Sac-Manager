package server

import (
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/wave"
)

func (s *Server) listSACDirectory(c *gin.Context) {
	dir := c.DefaultQuery("path", ".")
	if !fs.ValidPath(dir) || strings.ContainsAny(dir, "\\\x00") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "目录路径无效"})
		return
	}
	relative, err := filepath.Localize(dir)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "目录路径无效"})
		return
	}
	target := c.Query("target")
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
		return
	}
	release, ok := s.acquireArchiveRead(rootPath, false)
	if !ok {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "存储位置繁忙，请稍后重试"})
		return
	}
	defer release()
	ctx := c.Request.Context()
	var root *os.Root
	if target == "" {
		root, err = os.OpenRoot(rootPath)
	} else {
		root, err = wave.OpenArchiveRoot(ctx, s.db, rootPath)
	}
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "存储位置暂不可用，请检查存储设置", "targets": targets})
		return
	}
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
	for _, entry := range entries {
		if ctx.Err() != nil {
			return
		}
		if entry.IsDir() {
			folders = append(folders, entry.Name())
		} else if entry.Type().IsRegular() && strings.EqualFold(path.Ext(entry.Name()), ".sac") {
			files = append(files, entry.Name())
		}
	}
	c.JSON(http.StatusOK, gin.H{"targets": targets, "folders": folders, "files": files})
}
