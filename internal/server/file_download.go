package server

import (
	"archive/zip"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/protocol"
)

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
	for _, id := range request.IDs {
		if !protocol.ValidID(id) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "文件编号无效"})
			return
		}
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
	seen := make(map[string]bool, len(request.IDs))
	names := make(map[string]bool, len(request.IDs))
	for _, id := range request.IDs {
		if seen[id] {
			continue
		}
		seen[id] = true
		if c.Request.Context().Err() != nil || !s.addDownloadFile(c, archive, id, names) {
			return
		}
	}
	if err := archive.Close(); err != nil {
		failed(c, err)
		return
	}
	c.Header("Content-Type", "application/zip")
	c.Header("Content-Disposition", `attachment; filename="`+filename+`"`)
	http.ServeContent(c.Writer, c.Request, filename, time.Time{}, file)
}

func (s *Server) addDownloadFile(c *gin.Context, archive *zip.Writer, id string, names map[string]bool) bool {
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
