package server

import (
	"context"
	"errors"
	"fmt"
	"log"
	"slices"
	"sync"
	"sync/atomic"
	"time"

	"sacmanager/internal/config"
	"sacmanager/internal/wave"
)

const archiveCheckInterval = time.Hour

type archiveTargetStatus struct {
	config.ArchiveTarget
	archiveTargetCounts
	Capacity     uint64 `json:"capacity"`
	Available    uint64 `json:"available"`
	Checked      bool   `json:"checked"`
	Phase        string `json:"phase,omitempty"`
	LastCheckAt  int64  `json:"last_check_at,omitempty"`
	NextCheckAt  int64  `json:"next_check_at,omitempty"`
	LastMovedAt  int64  `json:"last_moved_at,omitempty"`
	LastBatch    int    `json:"last_batch"`
	Error        string `json:"error,omitempty"`
	CountsReady  bool   `json:"counts_ready"`
	lastActivity time.Time
}

type archiveTargetCounts struct {
	wave.ArchiveBacklog
	Archived      int64 `json:"archived_files"`
	ArchivedBytes int64 `json:"archived_bytes"`
	CleanupFiles  int64 `json:"cleanup_pending_files"`
}

type archivePlan struct {
	targets []config.ArchiveTarget
	health  []atomic.Pointer[archiveTargetStatus]
	counts  atomic.Pointer[[]archiveTargetCounts]
}

func newArchivePlan(targets []config.ArchiveTarget) *archivePlan {
	return &archivePlan{targets: slices.Clone(targets), health: make([]atomic.Pointer[archiveTargetStatus], len(targets))}
}

type archiveManager struct {
	requested atomic.Pointer[archivePlan]
	active    atomic.Pointer[archivePlan]
	wake      chan struct{}
}

func newArchiveManager(targets []config.ArchiveTarget) *archiveManager {
	m := &archiveManager{wake: make(chan struct{}, 1)}
	plan := newArchivePlan(targets)
	m.requested.Store(plan)
	m.active.Store(plan)
	return m
}

// update is called by the settings handler while holding settingsMu.
func (m *archiveManager) update(targets []config.ArchiveTarget) bool {
	if slices.Equal(targets, m.requested.Load().targets) {
		return false
	}
	m.requested.Store(newArchivePlan(targets))
	select {
	case m.wake <- struct{}{}:
	default:
	}
	return true
}

func (s *Server) runArchives(ctx context.Context, collector *wave.Collector) {
	for ctx.Err() == nil {
		plan := s.archives.requested.Load()
		s.archives.active.Store(plan)
		planCtx, cancel := context.WithCancel(ctx)
		var workers sync.WaitGroup
		for slot := range plan.targets {
			workers.Go(func() { s.runArchiveTarget(planCtx, ctx, collector, plan, slot) })
		}
		if len(plan.targets) > 0 {
			workers.Go(func() { s.refreshArchiveCounts(planCtx, plan) })
		}
		for ctx.Err() == nil && plan == s.archives.requested.Load() {
			select {
			case <-ctx.Done():
			case <-s.archives.wake:
			}
		}
		// Finish in-flight batches before starting any workers with new shard assignments.
		cancel()
		workers.Wait()
		collector.ResetArchiveScans()
	}
}

func (s *Server) archiveTargetsPending() bool {
	return s.archives != nil && s.archives.requested.Load() != s.archives.active.Load()
}

func (s *Server) runArchiveTarget(ctx, batchCtx context.Context, collector *wave.Collector, plan *archivePlan, slot int) {
	target := plan.targets[slot]
	delay := time.NewTimer(0)
	defer delay.Stop()
	var lastError string
	for {
		select {
		case <-ctx.Done():
			return
		case <-delay.C:
		}
		polling := archiveTargetStatus{ArchiveTarget: target, lastActivity: time.Now()}
		if recent := plan.health[slot].Load(); recent != nil {
			polling = *recent
			polling.lastActivity = time.Now()
		}
		polling.Phase = "checking"
		polling.LastCheckAt = polling.lastActivity.Unix()
		polling.NextCheckAt = 0
		polling.Error = ""
		plan.health[slot].Store(&polling)
		status, err := runArchiveRound(ctx, batchCtx, collector, plan, slot, polling)
		if ctx.Err() != nil {
			return
		}
		status.lastActivity = time.Now()
		status.Phase = "idle"
		if err != nil {
			status.Phase = "retry"
			status.Error = err.Error()
			if status.Error != lastError {
				log.Printf("SAC archive target %s: %v", target.ID, err)
			}
		}
		lastError = status.Error
		status.NextCheckAt = status.lastActivity.Add(archiveCheckInterval).Unix()
		plan.health[slot].Store(&status)
		delay.Reset(archiveCheckInterval)
	}
}

func runArchiveRound(ctx, batchCtx context.Context, collector *wave.Collector, plan *archivePlan, slot int, status archiveTargetStatus) (archiveTargetStatus, error) {
	target := plan.targets[slot]
	reserve := target.MinFreeGiB << 30
	status.LastBatch = 0
	var roundErr error
	for ctx.Err() == nil {
		// Recheck available space before copying each page of an active round.
		total, free, err := diskSpace(target.Path)
		if ctx.Err() != nil {
			break
		}
		status.Capacity, status.Available = total, free
		status.Checked = true
		if err != nil {
			return status, fmt.Errorf("无法读取归档位置容量：%w", err)
		}
		if free < reserve {
			return status, errors.New("剩余空间低于配置下限")
		}
		processing := status
		processing.Phase = "processing"
		processing.lastActivity = time.Now()
		plan.health[slot].Store(&processing)
		moved, more, err := collector.ArchiveTo(batchCtx, target.ID, target.Path, slot, len(plan.targets), free-reserve)
		status.LastBatch += moved
		if moved > 0 {
			status.LastMovedAt = time.Now().Unix()
		}
		if err != nil {
			roundErr = err
		}
		if !more {
			break
		}
		select {
		case <-ctx.Done():
		case <-time.After(time.Second):
		}
	}
	return status, roundErr
}

func (s *Server) loadArchiveCounts(ctx context.Context, plan *archivePlan) error {
	targets := plan.targets
	backlogs, err := wave.ArchiveBacklogs(ctx, s.readDB(), s.cfg.Direct.Project, wave.ArchiveCutoff(time.Now(), s.cfg.Direct.MaxPast), len(targets))
	if err != nil {
		return err
	}
	counts := make([]archiveTargetCounts, len(targets))
	for slot, target := range targets {
		counts[slot].ArchiveBacklog = backlogs[slot]
		if err := s.readDB().QueryRowContext(ctx, `SELECT COUNT(*),COALESCE(SUM(size),0),COUNT(*) FILTER (WHERE local_removed=0)
			FROM sac_archive_moves WHERE target_id=? AND target_root=?`, target.ID, target.Path).
			Scan(&counts[slot].Archived, &counts[slot].ArchivedBytes, &counts[slot].CleanupFiles); err != nil {
			return err
		}
	}
	plan.counts.Store(&counts)
	return nil
}

func (s *Server) refreshArchiveCounts(ctx context.Context, plan *archivePlan) {
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for {
		readCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
		err := s.loadArchiveCounts(readCtx, plan)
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
	if s.archives == nil {
		return []archiveTargetStatus{}
	}
	plan := s.archives.active.Load()
	targets := plan.targets
	result := make([]archiveTargetStatus, 0, len(targets))
	counts := plan.counts.Load()
	for slot, target := range targets {
		status := archiveTargetStatus{ArchiveTarget: target}
		if cached := plan.health[slot].Load(); cached != nil {
			status = *cached
			if status.Phase == "checking" && time.Since(status.lastActivity) > time.Minute {
				status.Phase = "stalled"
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
