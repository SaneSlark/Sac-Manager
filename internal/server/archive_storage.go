package server

import (
	"context"
	"errors"
	"fmt"
	"log"
	"sync"
	"time"

	"sacmanager/internal/config"
	"sacmanager/internal/wave"
)

type archiveTargetStatus struct {
	config.ArchiveTarget
	archiveTargetCounts
	Capacity     uint64 `json:"capacity"`
	Available    uint64 `json:"available"`
	Checked      bool   `json:"checked"`
	Error        string `json:"error,omitempty"`
	CountsReady  bool   `json:"counts_ready"`
	lastActivity time.Time
}

type archiveTargetCounts struct {
	wave.ArchiveBacklog
	Archived int64 `json:"archived_files"`
}

func (s *Server) runArchiveTarget(ctx context.Context, collector *wave.Collector, target config.ArchiveTarget, slot int) {
	delay := time.NewTimer(0)
	defer delay.Stop()
	var lastError string
	for {
		select {
		case <-ctx.Done():
			return
		case <-delay.C:
		}
		status := archiveTargetStatus{ArchiveTarget: target, lastActivity: time.Now()}
		if recent, ok := s.archiveTargetHealth.Load(target.ID); ok {
			status = recent.(archiveTargetStatus)
			status.lastActivity = time.Now()
		}
		s.archiveTargetHealth.Store(target.ID, status)
		total, free, err := diskSpace(target.Path)
		status.Capacity, status.Available = total, free
		reserve := target.MinFreeGiB << 30
		var moved int
		switch {
		case err != nil:
			err = fmt.Errorf("无法读取归档位置容量：%w", err)
		case free < reserve:
			err = errors.New("剩余空间低于配置下限")
		default:
			moved, err = collector.ArchiveTo(ctx, s.cfg.ID, target.ID, target.Path, slot, len(s.cfg.ArchiveTargets), free-reserve)
		}
		if ctx.Err() != nil {
			return
		}
		status.Checked = true
		status.lastActivity = time.Now()
		status.Error = ""
		if err != nil {
			status.Error = err.Error()
			if status.Error != lastError {
				log.Printf("SAC archive target %s: %v", target.ID, err)
			}
		}
		lastError = status.Error
		s.archiveTargetHealth.Store(target.ID, status)
		if moved > 0 && err == nil {
			delay.Reset(time.Second)
		} else {
			delay.Reset(10 * time.Second)
		}
	}
}

func (s *Server) loadArchiveCounts(ctx context.Context) error {
	targets := s.cfg.ArchiveTargets
	backlogs, err := wave.ArchiveBacklogs(ctx, s.readDB(), s.cfg.Direct.Project, wave.ArchiveCutoff(time.Now(), s.cfg.Direct.MaxPast), len(targets))
	if err != nil {
		return err
	}
	counts := make([]archiveTargetCounts, len(targets))
	for slot, target := range targets {
		counts[slot].ArchiveBacklog = backlogs[slot]
		if err := s.readDB().QueryRowContext(ctx, `SELECT COUNT(*) FROM sac_archive_moves WHERE target_id=? AND target_root=?`,
			target.ID, target.Path).Scan(&counts[slot].Archived); err != nil {
			return err
		}
	}
	s.archiveCounts.Store(&counts)
	return nil
}

func (s *Server) refreshArchiveCounts(ctx context.Context) {
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for {
		readCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
		err := s.loadArchiveCounts(readCtx)
		cancel()
		if err != nil && ctx.Err() == nil {
			log.Printf("SAC archive target counts: %v", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (s *Server) archiveTargets() []archiveTargetStatus {
	targets := s.cfg.ArchiveTargets
	result := make([]archiveTargetStatus, 0, len(targets))
	counts := s.archiveCounts.Load()
	for slot, target := range targets {
		status := archiveTargetStatus{ArchiveTarget: target}
		if cached, ok := s.archiveTargetHealth.Load(target.ID); ok {
			status = cached.(archiveTargetStatus)
			if time.Since(status.lastActivity) > time.Minute {
				status.Error = "归档位置长时间未响应"
			}
		}
		if counts != nil {
			status.archiveTargetCounts = (*counts)[slot]
			status.CountsReady = true
		}
		result = append(result, status)
	}
	return result
}

type archiveReadLimit struct {
	downloads chan struct{}
	waveforms chan struct{}
}

func (s *Server) acquireArchiveRead(root string, waveform bool) (func(), bool) {
	value, ok := s.archiveReadSlots.Load(root)
	if !ok {
		value, _ = s.archiveReadSlots.LoadOrStore(root, archiveReadLimit{
			downloads: make(chan struct{}, 4),
			waveforms: make(chan struct{}, 1),
		})
	}
	limit := value.(archiveReadLimit)
	slots := limit.downloads
	if waveform {
		slots = limit.waveforms
	}
	select {
	case slots <- struct{}{}:
		return sync.OnceFunc(func() { <-slots }), true
	default:
		return nil, false
	}
}
