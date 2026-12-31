package wave

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"path"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"sacmanager/internal/protocol"
	"sacmanager/internal/sac"
)

type Archive struct {
	handles          traceCache
	transfer         *Collector
	syncCount        syncCounter
	slowSyncUntil    atomic.Int64
	db               *sql.DB
	reader           *sql.DB
	ingestBusy       func() bool
	noteLiveGap      func(Key, int, int)
	noteCacheGap     func(Key, int, int)
	noteLiveWrite    func(Key, int, int)
	liveHour         int64
	liveOwners       map[int64]map[Key]bool
	liveOwnersMu     sync.Mutex
	localDirsMu      sync.RWMutex // Protect day removal against concurrent hour creation.
	hoursMu          sync.Mutex
	hours            map[int64]*hourGate
	finalizeCursor   directHourCursor
	reconcileCursor  directHourCursor
	reconcileMissing []missingDirectFile
	storageScans     sync.Map // target path to *archiveScan
	finalizeBoundary int64
	writeFailures    atomic.Uint64
	project, storage string
}

// A slow archive volume must not serialize unrelated hours (including the
// same clock hour on different days). Count waiters too, so a gate cannot
// be replaced while another goroutine is acquiring it.
type hourGate struct {
	publication sync.RWMutex
	source      [2]sync.Mutex
	refs        int
}

func (a *Archive) pinHour(hour int64) *hourGate {
	a.hoursMu.Lock()
	defer a.hoursMu.Unlock()
	if a.hours == nil {
		a.hours = make(map[int64]*hourGate)
	}
	g := a.hours[hour]
	if g == nil {
		g = new(hourGate)
		a.hours[hour] = g
	}
	g.refs++
	return g
}

func (a *Archive) unpinHour(hour int64) {
	a.hoursMu.Lock()
	defer a.hoursMu.Unlock()
	g := a.hours[hour]
	g.refs--
	if g.refs == 0 {
		delete(a.hours, hour)
	}
}

type publicationLock struct {
	a    *Archive
	hour int64
}

func (a *Archive) publishLock(hour int64) publicationLock {
	return publicationLock{a, hour}
}

func (l publicationLock) Lock() {
	l.a.pinHour(l.hour).publication.Lock()
}

func (l publicationLock) TryLock() bool {
	if l.a.pinHour(l.hour).publication.TryLock() {
		return true
	}
	l.a.unpinHour(l.hour)
	return false
}

func (l publicationLock) Unlock() {
	l.a.hoursMu.Lock()
	g := l.a.hours[l.hour]
	l.a.hoursMu.Unlock()
	g.publication.Unlock()
	l.a.unpinHour(l.hour)
}

func NewArchive(db *sql.DB, project, storage string) (*Archive, error) {
	if !protocol.ValidName(project) {
		return nil, fmt.Errorf("invalid direct MQTT project")
	}
	if _, err := db.Exec(schema); err != nil {
		return nil, err
	}
	return &Archive{db: db, reader: db, project: project, storage: storage}, nil
}

const hourDirLayout = "2006-01-02/15"

func archiveName(key Key) string {
	local := time.Unix(key.Hour, 0).In(sac.China)
	name := fmt.Sprintf("%s_%s_%s_%dHz_%d.sac", local.Format("20060102.150405"), stationNode(key.Node), key.Channel, key.Rate, key.Rate*3600)
	return path.Join(local.Format(hourDirLayout), name)
}

// Keep the original source-specific database key and download ID independent
// of the filename. This also lets late data find previously archived files.
func directBase(key Key) string {
	name := archiveName(key)
	if identity, ok := strings.CutPrefix(key.Node, "jopens/"); ok {
		codes, _, _ := strings.Cut(identity, ":")
		return path.Join(path.Dir(name), "JOPENS_"+strings.ReplaceAll(codes, "/", "_")+"_"+path.Base(name))
	}
	return name
}

type pendingHour struct {
	hour int64
	root string
	ArchiveBacklog
}

func pendingHours(ctx context.Context, db *sql.DB, project string, cutoff int64) ([]pendingHour, error) {
	rows, err := db.QueryContext(ctx, `SELECT d.hour,
 COALESCE((SELECT target_root FROM sac_archive_hours r WHERE r.project=?1 AND r.hour=d.hour),''),
 COUNT(*), SUM(f.size)`+archiveCandidates+` GROUP BY d.hour ORDER BY d.hour`, project, cutoff)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var hours []pendingHour
	for rows.Next() {
		var d pendingHour
		if err := rows.Scan(&d.hour, &d.root, &d.Files, &d.Bytes); err != nil {
			return nil, err
		}
		hours = append(hours, d)
	}
	return hours, rows.Err()
}

func currentArchiveSlot(ctx context.Context, db *sql.DB, project string, roots []string) (int, error) {
	var root string
	err := db.QueryRowContext(ctx, "SELECT target_root FROM sac_archive_hours WHERE project=? ORDER BY hour DESC LIMIT 1", project).Scan(&root)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}
	return max(0, slices.Index(roots, root)), nil
}

func ArchiveBacklogs(ctx context.Context, db *sql.DB, project string, window time.Duration, roots []string) ([]ArchiveBacklog, error) {
	result := make([]ArchiveBacklog, len(roots))
	if len(roots) == 0 {
		return result, nil
	}
	hours, err := pendingHours(ctx, db, project, ArchiveCutoff(time.Now(), window))
	if err != nil {
		return nil, err
	}
	slot, err := currentArchiveSlot(ctx, db, project, roots)
	if err != nil {
		return nil, err
	}
	for _, d := range hours {
		i := slices.Index(roots, d.root)
		if i < 0 {
			i = slot
		}
		result[i].Files += d.Files
		result[i].Bytes += d.Bytes
	}
	return result, nil
}

// PlanArchiveHours runs under the active plan's lock. Never hold a database
// transaction while probing a mount. Existing assignments survive restarts.
func (c *Collector) PlanArchiveHours(ctx context.Context, roots []string, available func(int) (uint64, error)) error {
	a := c.archive
	cutoff := ArchiveCutoff(time.Now(), c.currentPolicy().archiveWindow)
	hours, err := pendingHours(ctx, a.reader, a.project, cutoff)
	if err != nil || len(hours) == 0 {
		return err
	}
	slot, err := currentArchiveSlot(ctx, a.reader, a.project, roots)
	if err != nil {
		return err
	}
	reserved := make([]uint64, len(roots))
	for _, d := range hours {
		if i := slices.Index(roots, d.root); i >= 0 {
			reserved[i] += uint64(d.Bytes)
		}
	}
	// Sample each volume once per plan. Account for pending bytes even
	// when the search wraps around to an earlier volume.
	free := make([]uint64, len(roots))
	checked := make([]bool, len(roots))
	for _, d := range hours {
		if slices.Contains(roots, d.root) {
			continue
		}
		for tried := 0; ; tried++ {
			if tried == len(roots) {
				return ErrArchiveSpace
			}
			if !checked[slot] {
				free[slot], err = available(slot)
				if err != nil {
					return err
				}
				checked[slot] = true
			}
			if free[slot] >= reserved[slot] && free[slot]-reserved[slot] >= uint64(d.Bytes) {
				break
			}
			slot = (slot + 1) % len(roots)
		}
		_, err = a.db.ExecContext(ctx, `INSERT INTO sac_archive_hours(project,hour,target_root) VALUES(?,?,?)
 ON CONFLICT(project,hour) DO UPDATE SET target_root=excluded.target_root`, a.project, d.hour, roots[slot])
		if err != nil {
			return err
		}
		reserved[slot] += uint64(d.Bytes)
	}
	return nil
}
