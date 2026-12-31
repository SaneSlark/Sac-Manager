package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"slices"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/config"
	"sacmanager/internal/wave"
)

func (s *Server) storageRoutes(api *gin.RouterGroup, client mqttStatus) {
	api.POST("/storage/confirm-volume", s.confirmArchiveVolume)
	api.GET("/storage", func(c *gin.Context) {
		ctx := c.Request.Context()
		var bytes, files, pending int64
		var oldest sql.NullInt64
		if err := s.readDB().QueryRowContext(ctx, `SELECT bytes,files FROM file_storage WHERE id=1`).Scan(&bytes, &files); err != nil {
			failed(c, err)
			return
		}
		if err := s.readDB().QueryRowContext(ctx, `SELECT COUNT(*),MIN(hour) FROM wave_direct_hours
			WHERE project=? AND finalized=0 AND hour<?`, s.cfg.Direct.Project, time.Now().UTC().Truncate(time.Hour).Unix()).Scan(&pending, &oldest); err != nil {
			failed(c, err)
			return
		}
		status, err := os.Stat(s.cfg.Storage)
		capacity, available, capacityErr := diskSpace(s.cfg.Storage)
		result := gin.H{"path": s.cfg.Storage, "accessible": err == nil && status.IsDir(), "indexed_bytes": bytes, "files": files, "mqtt_broker": s.brokerAddress(), "mqtt_connected": client != nil && client.Subscribed(), "mqtt_transport_connected": client != nil && client.IsConnectionOpen()}
		if capacityErr == nil {
			result["capacity"] = capacity
			result["available"] = available
		}
		result["pending_archives"] = pending
		if oldest.Valid {
			result["oldest_pending_hour"] = oldest.Int64
		}
		var databaseBytes int64
		for _, filename := range []string{s.cfg.Database, s.cfg.Database + "-wal", s.cfg.Database + "-shm"} {
			if info, err := os.Stat(filename); err == nil {
				databaseBytes += info.Size()
			}
		}
		result["database_bytes"] = databaseBytes
		if total, free, err := diskSpace(filepath.Dir(s.cfg.Database)); err == nil {
			result["database_capacity"], result["database_available"] = total, free
			result["database_low_space"] = total > 0 && free < total/10
		}
		result["archive_targets"] = s.archiveTargets()
		result["archive_targets_pending"] = s.archiveTargetsPending()
		result["archivetime"] = config.DurationText(s.runtimeConfig().Direct.ArchiveLateWindow)
		result["mqtt_max_past"] = config.DurationText(s.runtimeConfig().Direct.MaxPast)
		c.JSON(200, result)
	})
}

func (s *Server) confirmArchiveVolume(c *gin.Context) {
	var req struct {
		ID    string `json:"id"`
		Token string `json:"token"`
	}
	if c.ShouldBindJSON(&req) != nil || req.Token == "" || s.archives == nil {
		c.JSON(400, gin.H{"error": "无效的归档确认请求"})
		return
	}
	s.settingsMu.Lock()
	defer s.settingsMu.Unlock()
	if !s.archiveTargetsPending() {
		for _, target := range s.archiveTargets() {
			if target.ID != req.ID || target.VolumeToken != req.Token {
				continue
			}
			if err := wave.ConfirmArchiveVolume(c.Request.Context(), s.db, target.Path, req.Token); err != nil {
				c.JSON(409, gin.H{"error": err.Error()})
				return
			}
			plan := s.archives.active.Load()
			s.archives.requested.Store(newArchivePlan(plan.targets))
			select {
			case s.archives.wake <- struct{}{}:
			default:
			}
			c.Status(204)
			return
		}
	}
	c.JSON(409, gin.H{"error": "归档状态已变化，请刷新后重新确认"})
}

const archiveCheckInterval = time.Hour

type archiveTargetStatus struct {
	config.ArchiveTarget
	archiveTargetCounts
	Capacity        uint64 `json:"capacity"`
	Available       uint64 `json:"available"`
	Checked         bool   `json:"checked"`
	Phase           string `json:"phase,omitempty"`
	LastCheckAt     int64  `json:"last_check_at,omitempty"`
	NextCheckAt     int64  `json:"next_check_at,omitempty"`
	LastMovedAt     int64  `json:"last_moved_at,omitempty"`
	LastBatch       int    `json:"last_batch"`
	Error           string `json:"error,omitempty"`
	LowSpace        bool   `json:"low_space,omitempty"`
	VolumeToken     string `json:"volume_token,omitempty"`
	CandidateVolume string `json:"candidate_volume,omitempty"`
	CountsReady     bool   `json:"counts_ready"`
	lastActivity    time.Time
}

type archiveTargetCounts struct {
	wave.ArchiveBacklog
	FirstHour     string `json:"first_hour,omitempty"`
	LastHour      string `json:"last_hour,omitempty"`
	Archived      int64  `json:"archived_files"`
	ArchivedBytes int64  `json:"archived_bytes"`
	CleanupFiles  int64  `json:"cleanup_pending_files"`
}

type archivePlan struct {
	planning sync.Mutex
	roots    []string
	targets  []config.ArchiveTarget
	health   []atomic.Pointer[archiveTargetStatus]
	counts   atomic.Pointer[[]archiveTargetCounts]
}

func newArchivePlan(targets []config.ArchiveTarget) *archivePlan {
	roots := make([]string, len(targets))
	for i, t := range targets {
		roots[i] = t.Path
	}
	return &archivePlan{roots: roots, targets: slices.Clone(targets), health: make([]atomic.Pointer[archiveTargetStatus], len(targets))}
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
			if plan.targets[slot].Paused {
				continue
			}
			recheck := make(chan struct{})
			workers.Go(func() { s.runArchiveTarget(planCtx, ctx, collector, plan, slot, recheck) })
			workers.Go(func() {
				target := plan.targets[slot]
				for planCtx.Err() == nil {
					if err := collector.ReconcileArchive(planCtx, target.ID, target.Path); err != nil && planCtx.Err() == nil {
						if status := plan.health[slot].Load(); status != nil && status.Phase == "idle" {
							log.Printf("SAC archive check %s: %v", target.ID, err)
							select {
							case recheck <- struct{}{}:
							default:
							}
						}
					}
					select {
					case <-planCtx.Done():
						return
					case <-time.After(10 * time.Minute):
					}
				}
			})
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
		// Publish the next plan only after transfers and reconciliation have stopped.
		cancel()
		workers.Wait()
		collector.ResetArchiveScans()
	}
}

func (s *Server) archiveTargetsPending() bool {
	return s.archives != nil && s.archives.requested.Load() != s.archives.active.Load()
}

func (s *Server) runArchiveTarget(ctx, batchCtx context.Context, collector *wave.Collector, plan *archivePlan, slot int, recheck <-chan struct{}) {
	target := plan.targets[slot]
	delay := time.NewTimer(0)
	defer delay.Stop()
	var lastError string
	for {
		select {
		case <-ctx.Done():
			return
		case <-delay.C:
		case <-recheck:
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
		polling.LowSpace = false
		polling.VolumeToken, polling.CandidateVolume = "", ""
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
			var mismatch *wave.VolumeMismatch
			if errors.As(err, &mismatch) {
				status.VolumeToken = mismatch.Token
				status.CandidateVolume = mismatch.Identity
			}
			if status.Error != lastError {
				log.Printf("SAC archive target %s: %v", target.ID, err)
			}
		}
		lastError = status.Error
		interval := archiveCheckInterval
		if err != nil && !status.Checked {
			interval = time.Minute
		}
		status.NextCheckAt = status.lastActivity.Add(interval).Unix()
		plan.health[slot].Store(&status)
		delay.Reset(interval)
	}
}

func (plan *archivePlan) assignHours(ctx context.Context, collector *wave.Collector, slot int) error {
	if len(plan.targets) < 2 {
		return nil
	}
	plan.planning.Lock()
	defer plan.planning.Unlock()
	// A mount error belongs to the affected target only. Other workers
	// can still finish hours already assigned to their own volumes.
	failedSlot := -1
	err := collector.PlanArchiveHours(ctx, plan.roots, func(i int) (uint64, error) {
		t := plan.targets[i]
		// Keep existing hours pinned, but never probe a paused mount.
		if t.Paused {
			return 0, nil
		}
		if err := collector.PrepareArchive(ctx, t.Path); err != nil {
			failedSlot = i
			return 0, fmt.Errorf("%s: %w", t.ID, err)
		}
		_, free, err := diskSpace(t.Path)
		if err != nil {
			failedSlot = i
			return 0, fmt.Errorf("%s: %w", t.ID, err)
		}
		reserve := t.MinFreeGiB << 30
		return free - min(free, reserve), nil
	})
	if failedSlot >= 0 && failedSlot != slot {
		return nil
	}
	return err
}

func runArchiveRound(ctx, batchCtx context.Context, collector *wave.Collector, plan *archivePlan, slot int, status archiveTargetStatus) (archiveTargetStatus, error) {
	target := plan.targets[slot]
	reserve := target.MinFreeGiB << 30
	status.LastBatch = 0
	status.Checked = false
	status.Capacity, status.Available = 0, 0
	if err := collector.PrepareArchive(ctx, target.Path); err != nil {
		return status, err
	}
	roundErr := plan.assignHours(ctx, collector, slot)
	if errors.Is(roundErr, wave.ErrArchiveSpace) {
		status.LowSpace = true
	}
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
			status.LowSpace = true
			return status, errors.New("剩余空间低于配置下限")
		}
		processing := status
		processing.Phase = "processing"
		processing.lastActivity = time.Now()
		plan.health[slot].Store(&processing)
		moved, more, err := collector.ArchiveTo(batchCtx, target.ID, target.Path, len(plan.targets) > 1, free-reserve)
		status.LastBatch += moved
		if moved > 0 {
			status.LastMovedAt = time.Now().Unix()
		}
		if err != nil {
			roundErr = err
			status.LowSpace = status.LowSpace || errors.Is(err, wave.ErrArchiveSpace) || noSpace(err)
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
	backlogs, err := wave.ArchiveBacklogs(ctx, s.readDB(), s.cfg.Direct.Project, s.runtimeConfig().Direct.ArchiveLateWindow, plan.roots)
	if err != nil {
		return err
	}
	counts := make([]archiveTargetCounts, len(targets))
	for slot, target := range targets {
		counts[slot].ArchiveBacklog = backlogs[slot]
		if err := s.readDB().QueryRowContext(ctx, `SELECT COUNT(*),COALESCE(SUM(size),0),COUNT(*) FILTER (WHERE local_removed=0),
 COALESCE(strftime('%Y-%m-%d %H:00',MIN(hour),'unixepoch','+8 hours'),''),COALESCE(strftime('%Y-%m-%d %H:00',MAX(hour),'unixepoch','+8 hours'),'')
			FROM sac_archive_moves WHERE target_id=? AND target_root=?`, target.ID, target.Path).
			Scan(&counts[slot].Archived, &counts[slot].ArchivedBytes, &counts[slot].CleanupFiles, &counts[slot].FirstHour, &counts[slot].LastHour); err != nil {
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
		if target.Paused {
			status.Phase = "paused"
		} else if cached := plan.health[slot].Load(); cached != nil {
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
