package server

import (
	"encoding/base64"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/protocol"
	"sacmanager/internal/sac"
)

const dateLayout = "2006-01-02"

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
	var after time.Time
	afterID := ""
	if cursor := c.Query("cursor"); cursor != "" {
		raw, err := base64.RawURLEncoding.DecodeString(cursor)
		stamp, id, ok := strings.Cut(string(raw), "|")
		instant, stampErr := time.Parse(time.RFC3339Nano, stamp)
		if err != nil || !ok || stampErr != nil || !protocol.ValidID(id) || instant.Before(from) || !instant.Before(to.AddDate(0, 0, 1)) {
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
	items, err := s.catalog.list(c.Request.Context(), from, to.AddDate(0, 0, 1), project, keyword, after, afterID, limit+1)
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
	c.JSON(http.StatusOK, gin.H{"items": items, "next_cursor": next, "from": from.Format(dateLayout), "to": to.Format(dateLayout)})
}
