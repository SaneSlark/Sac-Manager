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
