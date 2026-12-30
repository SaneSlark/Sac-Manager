package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/config"
	"sacmanager/internal/wave"
)

type bufferPause struct {
	retryOnly bool
	reason    string
	revision  uint64
}

func (ctl *controller) startOrPause(cfg config.Server) error {
	err := ctl.start(cfg)
	if !errors.Is(err, errBufferPaused) {
		return err
	}
	ctl.pauseBuffer(err)
	return nil
}

// No open collector, archive worker, catalog reconciliation or subscriptions
// while paused. Keep the same HTTP listener and administrator authentication.
func (ctl *controller) pauseBuffer(reason error) {
	log.Printf("采集和归档已暂停，请登录管理台检查存储：%v", reason)
	ctl.revision++
	pause := &bufferPause{reason: reason.Error(), revision: ctl.revision}
	for _, cause := range []error{errNoSpace, errSharedMemory} {
		if errors.Is(reason, cause) {
			pause.retryOnly = true
			pause.reason = cause.Error()
			break
		}
	}
	s := &Server{cfg: ctl.cfg, control: ctl, requestShutdown: ctl.shutdown, paused: pause}
	done := make(chan struct{})
	ctl.current = &instance{server: s, handler: s.router(nil, ctl.web), done: done, cancel: func() { close(done) }}
}

func bufferIdentity(dir string) (string, os.FileInfo, error) {
	f, err := os.Open(dir)
	if err != nil {
		return "", nil, err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return "", nil, err
	}
	if !info.IsDir() {
		return "", nil, errors.New("请选择目录")
	}
	id, err := wave.StorageIdentity(f)
	return id, info, err
}

// A storage save is the administrator's explicit selection of the current
// mount. Never rebind on login, a YAML watcher event, or failed filesystem I/O.
func (s *Server) savePausedStorage(c *gin.Context) {
	ctl := s.control
	var req struct {
		Storage  string
		Revision *uint64
	}
	if c.ShouldBindJSON(&req) != nil || req.Storage != ctl.cfg.Storage || req.Revision == nil || *req.Revision != ctl.revision {
		c.JSON(409, gin.H{"error": "存储设置已变化，请刷新后重试"})
		return
	}
	if err := checkWritable(req.Storage); err != nil {
		c.JSON(400, gin.H{"error": "请检查当前缓冲目录的挂载和写入权限：" + err.Error()})
		return
	}
	if s.paused.retryOnly {
		// Disk exhaustion is not permission to replace the volume or prune indexes.
		s.resumeStorage(c, 0)
		return
	}
	if err := ctl.save(ctl.cfg); err != nil {
		c.JSON(400, gin.H{"error": "无法保存配置：" + err.Error()})
		return
	}
	removed, err := s.reconcileBuffer(c.Request.Context())
	if err != nil {
		c.JSON(409, gin.H{"error": "文件核对失败，采集保持暂停：" + err.Error()})
		return
	}
	s.resumeStorage(c, removed)
}

func (s *Server) resumeStorage(c *gin.Context, removed int64) {
	ctl := s.control
	ctl.resources.Lock()
	defer ctl.resources.Unlock()
	old := ctl.current
	if err := ctl.start(ctl.cfg); err != nil {
		log.Printf("存储恢复失败：%v", err)
		c.JSON(503, gin.H{"error": "服务尚未恢复，请检查服务日志后重试"})
		return
	}
	old.cancel()
	ctl.revision++
	log.Printf("已恢复采集和归档，清理 %d 条失效索引", removed)
	c.JSON(200, gin.H{"resumed": true, "removed": removed})
}

func (s *Server) reconcileBuffer(ctx context.Context) (int64, error) {
	dir := s.cfg.Storage
	id, original, err := bufferIdentity(dir)
	if err != nil {
		return 0, err
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return 0, err
	}
	defer root.Close()
	opened, err := root.Stat(".")
	if err != nil || !os.SameFile(original, opened) {
		return 0, errors.New("缓冲目录已变化")
	}
	if info, err := os.Stat(s.cfg.Database); err != nil || !info.Mode().IsRegular() {
		return 0, errors.New("原数据库不可用，请检查数据库挂载")
	}
	db, err := openDatabase(s.cfg.Database)
	if err != nil {
		return 0, err
	}
	defer db.Close()
	if _, err = wave.NewArchive(db, s.cfg.Direct.Project, dir); err != nil {
		return 0, err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	removed, err := pruneLocalIndex(ctx, tx, root)
	if err != nil {
		return 0, err
	}
	current, now, err := bufferIdentity(dir)
	if err != nil || current != id || !os.SameFile(original, now) {
		return 0, errors.New("核对期间挂载已变化")
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO buffer_volumes(root,identity) VALUES(?,?)
 ON CONFLICT(root) DO UPDATE SET identity=excluded.identity`, dir, id); err != nil {
		return 0, err
	}
	return removed, tx.Commit()
}

// Only inspect indexed local paths. Archive locations are managed by their
// own volume guards. In particular a reserved base name may already have
// been renamed to a sealed SAC file, so process reservations last.
func pruneLocalIndex(ctx context.Context, tx *sql.Tx, root *os.Root) (int64, error) {
	// Build lookup indexes only for this offline check. Otherwise a correlated
	// lookup by hour or archived path can scan the entire history for every file.
	if _, err := tx.ExecContext(ctx, `
 CREATE TEMP TABLE recovery_moves AS SELECT project,base_relative,local_relative FROM sac_archive_moves;
 CREATE INDEX temp.recovery_base ON recovery_moves(project,base_relative);
 CREATE INDEX temp.recovery_local ON recovery_moves(project,local_relative);
`); err != nil {
		return 0, err
	}
	var total int64
	for _, q := range []struct{ table, query string }{
		{"wave_direct_hours", `SELECT d.rowid,COALESCE(NULLIF(d.archive_relative,''),NULLIF(h.relative,''),d.relative),d.rename_to
 FROM wave_direct_hours d LEFT JOIN wave_hours h USING(project,hour,node,channel,rate)
 WHERE d.rowid>? AND d.archived_storage=0 AND NOT EXISTS(
 SELECT 1 FROM recovery_moves m WHERE m.project=d.project AND m.base_relative=d.relative)
 ORDER BY d.rowid LIMIT 512`},
		{"wave_hours", `SELECT h.rowid,h.relative,'' FROM wave_hours h
 WHERE h.rowid>? AND h.relative<>'' AND NOT EXISTS(
 SELECT 1 FROM recovery_hours d WHERE d.project=h.project AND d.hour=h.hour AND d.node=h.node AND d.channel=h.channel AND d.rate=h.rate)
 AND NOT EXISTS(SELECT 1 FROM recovery_moves m WHERE m.project=h.project AND m.local_relative=h.relative)
 ORDER BY h.rowid LIMIT 512`},
		{"files", `SELECT f.rowid,f.relative,'' FROM files f WHERE f.rowid>? AND f.source='mqtt-direct'
 AND NOT EXISTS(SELECT 1 FROM sac_archive_moves m WHERE m.file_id=f.id)
 AND NOT EXISTS(SELECT 1 FROM recovery_protected d WHERE d.project=f.project AND d.archive_relative=f.relative)
 ORDER BY f.rowid LIMIT 512`},
		{"wave_live_paths", `SELECT p.rowid,p.relative,'' FROM wave_live_paths p WHERE p.rowid>?
 AND NOT EXISTS(SELECT 1 FROM files f WHERE f.id=p.file_id)
 AND NOT EXISTS(SELECT 1 FROM sac_archive_moves m WHERE m.file_id=p.file_id)
 ORDER BY p.rowid LIMIT 512`},
	} {
		if q.table == "wave_hours" {
			if _, err := tx.ExecContext(ctx, `
 CREATE TEMP TABLE recovery_protected AS SELECT project,archive_relative FROM wave_direct_hours
 WHERE archived_storage<>0 OR rename_to<>'';
 CREATE INDEX temp.recovery_archived ON recovery_protected(project,archive_relative);
 CREATE TEMP TABLE recovery_hours AS SELECT project,hour,node,channel,rate FROM wave_direct_hours;
 CREATE INDEX temp.recovery_key ON recovery_hours(project,hour,node,channel,rate);`); err != nil {
				return 0, err
			}
		}
		var cursor int64
		for {
			rows, err := tx.QueryContext(ctx, q.query, cursor)
			if err != nil {
				return 0, err
			}
			var missing []any
			count := 0
			for rows.Next() {
				var name, renaming string
				if err = rows.Scan(&cursor, &name, &renaming); err != nil {
					rows.Close()
					return 0, err
				}
				count++
				info, e := root.Lstat(filepath.FromSlash(name))
				if errors.Is(e, os.ErrNotExist) && renaming != "" {
					info, e = root.Lstat(filepath.FromSlash(renaming))
				}
				if errors.Is(e, os.ErrNotExist) {
					missing = append(missing, cursor)
					continue
				}
				if e != nil {
					rows.Close()
					return 0, e
				}
				if !info.Mode().IsRegular() {
					rows.Close()
					return 0, fmt.Errorf("文件类型异常：%s", name)
				}
			}
			if err = errors.Join(rows.Err(), rows.Close()); err != nil {
				return 0, err
			}
			if len(missing) > 0 {
				sqlText := "DELETE FROM " + q.table + " WHERE rowid IN (?" + strings.Repeat(",?", len(missing)-1) + ")"
				result, e := tx.ExecContext(ctx, sqlText, missing...)
				if e != nil {
					return 0, e
				}
				n, e := result.RowsAffected()
				if e != nil {
					return 0, e
				}
				total += n
			}
			if count < 512 {
				break
			}
		}
	}
	return total, nil
}
