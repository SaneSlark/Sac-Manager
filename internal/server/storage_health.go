package server

import (
	"errors"
	"fmt"
	"path/filepath"
	"runtime"
	"syscall"

	sqlite3 "modernc.org/sqlite/lib"
)

var (
	errNoSpace      = errors.New("本地存储空间不足，请检查数据库和缓冲目录所在磁盘的可用空间及配额")
	errSharedMemory = errors.New("SQLite 无法扩展共享内存文件，请检查数据库所在磁盘的可用空间、配额和写入权限")
)

func noSpace(err error) bool {
	return errors.Is(err, syscall.ENOSPC) || runtime.GOOS == "windows" &&
		(errors.Is(err, syscall.Errno(112)) || errors.Is(err, syscall.Errno(39)))
}

// Only classify failures that reached the local worker boundary. A full
// archive destination has its own retry loop and must not stop ingestion.
func storageFailure(err error) error {
	if err == nil {
		return nil
	}
	var dbErr interface{ Code() int }
	switch {
	case noSpace(err):
		return fmt.Errorf("%w: %w: %w", errBufferPaused, errNoSpace, err)
	case errors.As(err, &dbErr):
		code := dbErr.Code()
		if code == sqlite3.SQLITE_IOERR_SHMSIZE {
			return fmt.Errorf("%w: %w: %w", errBufferPaused, errSharedMemory, err)
		}
		if code&255 == sqlite3.SQLITE_FULL {
			return fmt.Errorf("%w: %w: %w", errBufferPaused, errNoSpace, err)
		}
	}
	return err
}

type storageAlert struct {
	Name      string `json:"name"`
	Available uint64 `json:"available"`
}

// Leave room for queued writes, WAL checkpoints and archive bookkeeping.
// Require an extra 25% of the reserve before reconnecting to avoid flapping.
func ingestReserve(total uint64, paused bool) uint64 {
	reserve := min(total/10, 2<<30)
	if paused {
		reserve += reserve / 4
	}
	return reserve
}

func (s *Server) ingestSpace(probe func(string) (uint64, uint64, error)) string {
	paused := s.ingestPause.Load() != nil
	for _, disk := range []struct{ name, path string }{{"数据库", filepath.Dir(s.cfg.Database)}, {"本地缓冲", s.cfg.Storage}} {
		total, free, err := probe(disk.path)
		if err != nil {
			if paused {
				return disk.name + "磁盘容量暂不可用"
			}
			continue
		}
		if total > 0 && free <= ingestReserve(total, paused) {
			return fmt.Sprintf("%s磁盘可用空间 %.2f GiB，恢复采集需超过 %.2f GiB", disk.name, float64(free)/(1<<30), float64(ingestReserve(total, true))/(1<<30))
		}
	}
	return ""
}

func criticalSpace(path string) error {
	if total, free, err := diskSpace(path); err == nil && total > 0 && free < 1<<20 {
		return fmt.Errorf("%w: %w: %s 可用空间不足 1 MiB", errBufferPaused, errNoSpace, path)
	}
	return nil
}

func (s *Server) storageAlerts() []storageAlert {
	var alerts []storageAlert
	check := func(name, path string) {
		total, free, err := diskSpace(path)
		if err == nil && total > 0 && free < total/10 {
			alerts = append(alerts, storageAlert{name, free})
		}
	}
	if s.ingestPause.Load() == nil && s.cfg.Database != "" {
		check("数据库", filepath.Dir(s.cfg.Database))
	}
	if s.ingestPause.Load() == nil && s.cfg.Storage != "" {
		check("本地缓冲", s.cfg.Storage)
	}
	for _, target := range s.archiveTargets() {
		if target.LowSpace || target.Capacity > 0 && target.Available <= target.MinFreeGiB<<30 {
			alerts = append(alerts, storageAlert{"归档位置 " + target.ID, target.Available})
		}
	}
	return alerts
}
