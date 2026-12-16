package wave

import (
	"database/sql"
	"fmt"
	"path"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"sacmanager/internal/protocol"
	"sacmanager/internal/sac"
)

type Archive struct {
	db               *sql.DB
	reader           *sql.DB
	ingestBusy       func() bool
	noteLiveGap      func(Key, int, int)
	noteCacheGap     func(Key, int, int)
	noteLiveWrite    func(Key, int, int)
	liveHour         int64
	liveOwners       map[int64]map[Key]bool
	liveOwnersMu     sync.Mutex
	publishLocks     [24]sync.Mutex
	finalizeCursor   directHourCursor
	reconcileCursor  directHourCursor
	reconcileMissing []missingDirectFile
	storageScans     sync.Map // archiveTargetKey to *archiveScan
	finalizeBoundary int64
	writeFailures    atomic.Uint64
	project, storage string
}

func (a *Archive) publishLock(hour int64) *sync.Mutex {
	return &a.publishLocks[a.publishLockIndex(hour)]
}

func (a *Archive) publishLockIndex(hour int64) int {
	return int(uint64(hour/3600) % uint64(len(a.publishLocks)))
}

func NewArchive(db *sql.DB, project, storage string) (*Archive, error) {
	if !protocol.ValidName(project) {
		return nil, fmt.Errorf("invalid direct MQTT project")
	}
	if _, err := db.Exec(schema); err != nil {
		return nil, err
	}
	var hasEmpty bool
	if err := db.QueryRow(`SELECT EXISTS(SELECT 1 FROM pragma_table_info('wave_ingest_station_stats') WHERE name='empty_payload')`).Scan(&hasEmpty); err != nil {
		return nil, err
	}
	if !hasEmpty {
		if _, err := db.Exec(`ALTER TABLE wave_ingest_station_stats ADD COLUMN empty_payload INTEGER NOT NULL DEFAULT 0`); err != nil {
			return nil, err
		}
	}
	a := &Archive{db: db, reader: db, project: project, storage: storage}
	if err := a.migrateLegacyRaw(); err != nil {
		return nil, err
	}
	return a, nil
}

func archiveName(key Key) string {
	local := time.Unix(key.Hour, 0).In(sac.China)
	name := fmt.Sprintf("%s_%s_%s_%dHz_%d.sac", local.Format("20060102.150405"), stationNode(key.Node), key.Channel, key.Rate, key.Rate*3600)
	return path.Join(local.Format("2006-01-02/15"), name)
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
