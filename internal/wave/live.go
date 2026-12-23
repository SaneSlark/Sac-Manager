package wave

import (
	"context"
	"crypto/rand"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"path"
	"runtime"
	"strings"
	"time"

	"sacmanager/internal/sac"
)

const sacHeaderSize = 632

var errLiveHeader = errors.New("unreadable live SAC header")

// One sync per trace per write batch, before metadata commit and MQTT ACK.
func (a *Archive) syncLiveFile(file *os.File, name string) error {
	a.syncCount.record()
	started := time.Now()
	err := file.Sync()
	if err != nil || time.Since(started) >= 100*time.Millisecond {
		a.slowSyncUntil.Store(time.Now().Add(5 * time.Second).UnixNano())
	}
	if err != nil {
		return fmt.Errorf("sync %s: %w", name, err)
	}
	return nil
}

// The writer materializes every gap before appending. Complete floats beyond
// NPTS can therefore be recovered even when a header update was interrupted.
func physicalPoints(size int64, rate int) (int, error) {
	if size < sacHeaderSize || size > sampleOffset(rate*3600) {
		return 0, errLiveHeader
	}
	return int((size - sacHeaderSize) / 4), nil
}

func syncStorageDir(root *os.Root, dir string) error {
	if runtime.GOOS == "windows" {
		return nil
	}
	f, err := root.Open(dir)
	if err != nil {
		return err
	}
	return errors.Join(f.Sync(), f.Close())
}

type liveBatch struct {
	report    *WriteReport
	key       Key
	station   Station
	reference []byte
}

func (a *Archive) livePathOwners(hour int64) map[Key]bool {
	if a.liveOwners == nil {
		a.liveOwners = make(map[int64]map[Key]bool)
	}
	if hour > a.liveHour || len(a.liveOwners) == 0 {
		a.liveHour = hour
		for cached := range a.liveOwners {
			if cached < hour-3600 {
				delete(a.liveOwners, cached)
			}
		}
	}
	if hour < a.liveHour-3600 {
		return make(map[Key]bool)
	}
	if a.liveOwners[hour] == nil {
		a.liveOwners[hour] = make(map[Key]bool)
	}
	return a.liveOwners[hour]
}

func (a *Archive) reserveLivePaths(ctx context.Context, root *os.Root, hour int64, keys []Key) (map[Key]error, error) {
	a.liveOwnersMu.Lock()
	defer a.liveOwnersMu.Unlock()
	owners := a.livePathOwners(hour)
	var rejected map[Key]error
	err := retryDirectSQLite(ctx, "reserve SAC paths", func() error {
		var err error
		rejected, err = a.prepareLivePaths(ctx, root, keys, owners)
		return err
	})
	return rejected, err
}

func (a *Archive) prepareLivePaths(ctx context.Context, root *os.Root, keys []Key, owners map[Key]bool) (map[Key]error, error) {
	type candidate struct {
		key      Key
		name, id string
		exists   bool
	}
	var pending []candidate
	var rejected map[Key]error
	reject := func(key Key, err error) {
		if rejected == nil {
			rejected = make(map[Key]error)
		}
		rejected[key] = err
	}
	for _, key := range keys {
		if owners[key] {
			continue
		}
		name := archiveName(key)
		info, err := root.Lstat(name)
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			reject(key, err)
			continue
		}
		if info != nil && !info.Mode().IsRegular() {
			reject(key, errors.New("SAC path is not a regular file"))
			continue
		}
		pending = append(pending, candidate{key, name, a.directPathID(directBase(key)), info != nil})
	}
	if len(pending) == 0 {
		return rejected, nil
	}
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	for _, entry := range pending {
		var owner string
		err := tx.QueryRowContext(ctx, `SELECT file_id FROM wave_live_paths WHERE relative=? COLLATE NOCASE`, entry.name).Scan(&owner)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return nil, err
		}
		var otherIndexed bool
		if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM files WHERE relative=? COLLATE NOCASE AND project<>?)`,
			entry.name, a.project).Scan(&otherIndexed); err != nil {
			return nil, err
		}
		if owner == entry.id {
			if otherIndexed {
				reject(entry.key, errors.New("SAC path is already occupied"))
			}
			continue
		}
		// A physical path may already belong to a different source, network
		// or location. Never adopt its reservation for another trace.
		if owner != "" {
			reject(entry.key, errors.New("SAC path is already occupied"))
			continue
		}
		var indexed, knownHour bool
		if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM files WHERE relative=? COLLATE NOCASE AND project=? AND source='mqtt-direct')`,
			entry.name, a.project).Scan(&indexed); err != nil {
			return nil, err
		}
		if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM wave_hours WHERE project=? AND hour=? AND channel=? AND rate=?
			AND (relative=? OR node=? OR substr(node,instr(node,':')+1)=?))`,
			a.project, entry.key.Hour, entry.key.Channel, entry.key.Rate, entry.name, entry.key.Node, stationNode(entry.key.Node)).Scan(&knownHour); err != nil {
			return nil, err
		}
		if otherIndexed || (entry.exists && !indexed && !knownHour) {
			reject(entry.key, errors.New("SAC path is already occupied"))
			continue
		}
		if indexed || knownHour {
			if _, err := tx.ExecContext(ctx, `INSERT INTO wave_live_paths(relative,file_id) VALUES(?,?)`, entry.name, entry.id); err != nil {
				return nil, err
			}
			continue
		}
		result, err := tx.ExecContext(ctx, `INSERT INTO wave_live_paths(relative,file_id) SELECT ?,?
		 WHERE NOT EXISTS (SELECT 1 FROM files WHERE relative=? COLLATE NOCASE)`, entry.name, entry.id, entry.name)
		if err != nil {
			return nil, err
		}
		n, err := result.RowsAffected()
		if err != nil {
			return nil, err
		}
		if n == 0 {
			reject(entry.key, errors.New("SAC path is already indexed or reserved"))
		}
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	for _, entry := range pending {
		if rejected[entry.key] != nil {
			continue
		}
		owners[entry.key] = true
	}
	return rejected, nil
}

func liveGrid(batch liveBatch) sac.Grid {
	return sac.Grid{Station: batch.station.Node, Channel: batch.key.Channel, Network: batch.station.Network, Group: batch.station.Group, Rate: batch.key.Rate, Hour: time.Unix(batch.key.Hour, 0)}
}

// Stage a bounded group of dirty files before asking the device to flush.
// Each handle remains open until sync, including on replay of unchanged samples.
type stagedTrace struct {
	file       *os.File
	name, temp string
	key        Key
	points     int
}

func (t *stagedTrace) finish(root *os.Root, a *Archive) error {
	err := a.syncLiveFile(t.file, t.name)
	if err == nil && t.temp == "" && a.handles.put(t) {
		return nil
	}
	err = errors.Join(err, t.file.Close())
	if t.temp != "" {
		if err == nil {
			err = root.Rename(t.temp, t.name)
		}
		if err != nil {
			_ = root.Remove(t.temp)
		}
	}
	return err
}

func (a *Archive) stageTrace(root *os.Root, name string, batches []liveBatch) (*stagedTrace, error) {
	grid := liveGrid(batches[0])
	key := batches[0].key
	if t := a.handles.take(root, name, key); t != nil {
		if err := a.extendTraceAt(t, grid, t.points, batches); err != nil {
			t.file.Close()
			return nil, err
		}
		return t, nil
	}
	file, err := root.OpenFile(name, os.O_RDWR, 0640)
	if errors.Is(err, os.ErrNotExist) {
		temp := path.Join(path.Dir(name), ".sac-"+rand.Text()+".tmp")
		file, err = root.OpenFile(temp, os.O_CREATE|os.O_EXCL|os.O_RDWR, 0640)
		if err != nil {
			return nil, err
		}
		points := 0
		err = a.appendLiveData(file, grid.Rate, &points, batches)
		if err == nil && points > 0 {
			err = updateLiveHeader(file, grid, points)
		}
		if err != nil || points == 0 {
			err = errors.Join(err, file.Close(), root.Remove(temp))
			return nil, err
		}
		return &stagedTrace{file: file, name: name, temp: temp}, nil
	}
	if err != nil {
		return nil, err
	}
	t := &stagedTrace{file: file, name: name, key: key}
	if err = a.updateTrace(t, grid, batches); err != nil {
		file.Close()
		return nil, err
	}
	return t, nil
}

func (a *Archive) updateTrace(t *stagedTrace, grid sac.Grid, batches []liveBatch) error {
	file, name := t.file, t.name
	hintRandomRead(file)
	info, err := file.Stat()
	if err != nil {
		return err
	}
	existing, err := sac.ReadPrefix(file, info.Size())
	if err != nil || existing.Station != grid.Station || existing.Channel != grid.Channel || !existing.Start.Equal(grid.Hour) || math.Abs(existing.Delta-1/float64(grid.Rate)) > 1e-7 || existing.Points > grid.Rate*3600 {
		return fmt.Errorf("%s: %w", name, errLiveHeader)
	}
	points, err := physicalPoints(info.Size(), grid.Rate)
	if err != nil {
		return err
	}
	t.points = existing.Points
	return a.extendTraceAt(t, grid, points, batches)
}
func (a *Archive) extendTraceAt(t *stagedTrace, grid sac.Grid, points int, batches []liveBatch) error {
	file := t.file
	if err := a.appendLiveData(file, grid.Rate, &points, batches); err != nil {
		return err
	}
	if points != t.points {
		t.points = points
		if err := updateLiveHeader(file, grid, points); err != nil {
			return err
		}
	}
	return nil
}

func updateLiveHeader(file *os.File, grid sac.Grid, points int) error {
	header := sac.GridHeader(grid, points)
	_, err := file.WriteAt(header[:], 0)
	return err
}

func (a *Archive) appendLiveData(file *os.File, rate int, points *int, batches []liveBatch) error {
	start := 0
	var values []byte
	flush := func() error {
		if len(values) == 0 {
			return nil
		}
		previous := *points
		if err := writeLiveRange(file, start, values, points, batches[0].report); err != nil {
			return err
		}
		mqtt := !strings.HasPrefix(batches[0].key.Node, "jopens/")
		if mqtt && a.noteLiveWrite != nil {
			a.noteLiveWrite(batches[0].key, start, start+len(values)/4)
		}
		if mqtt && start > previous {
			if a.noteCacheGap != nil {
				a.noteCacheGap(batches[0].key, previous, start)
			}
			if a.noteLiveGap != nil && previous > 0 {
				a.noteLiveGap(batches[0].key, previous, start)
			}
		}
		values = values[:0]
		return nil
	}
	for _, batch := range batches {
		payload := batch.reference
		for len(payload) > 0 {
			if len(payload) < 9 {
				return io.ErrUnexpectedEOF
			}
			index, count := int(little.Uint32(payload[:4])), int(little.Uint32(payload[4:8]))
			payload = payload[9:]
			if index < 0 || index >= rate*3600 || count <= 0 || count > rate*3600-index || count > len(payload)/4 {
				return io.ErrUnexpectedEOF
			}
			if len(values) > 0 && (index != start+len(values)/4 || len(values) >= 128*1024) {
				if err := flush(); err != nil {
					return err
				}
			}
			if len(values) == 0 {
				start = index
			}
			values = append(values, payload[:4*count]...)
			payload = payload[4*count:]
		}
	}
	return flush()
}

func writeLiveRange(file *os.File, start int, samples []byte, points *int, report *WriteReport) error {
	if start > *points {
		if err := fillMissing(file, *points, start); err != nil {
			return err
		}
	}
	count := len(samples) / 4
	dst := make([]byte, 4*count)
	overlap := max(0, min(count, *points-start))
	if overlap > 0 {
		if _, err := file.ReadAt(dst[:4*overlap], sampleOffset(start)); err != nil {
			return err
		}
	}
	first, last := count, 0
	flush := func() error {
		if first >= last {
			return nil
		}
		_, err := file.WriteAt(dst[4*first:4*last], sampleOffset(start+first))
		first = count
		return err
	}
	for i := 0; i < count; i++ {
		if i >= overlap || math.IsNaN(float64(math.Float32frombits(little.Uint32(dst[4*i:])))) {
			// Coalesce nearby corrections but don't dirty a long run of
			// valid samples between two holes in the same replay.
			if (i-last)*4 >= 4096 {
				if err := flush(); err != nil {
					return err
				}
			}
			sample := int32(little.Uint32(samples[4*i:]))
			little.PutUint32(dst[4*i:], math.Float32bits(float32(sample)))
			first = min(first, i)
			last = i + 1
			if report != nil {
				report.Added++
			}
		} else if report != nil {
			if math.Float32frombits(little.Uint32(dst[4*i:])) != float32(int32(little.Uint32(samples[4*i:]))) {
				report.Conflicts++
			} else {
				report.Duplicates++
			}
		}
	}
	if err := flush(); err != nil {
		return err
	}
	*points = max(*points, start+count)
	return nil
}

func sampleOffset(index int) int64 { return sacHeaderSize + int64(index)*4 }

var nanBits = math.Float32bits(float32(math.NaN()))

// Preserve complete on-disk samples, including legitimate zeroes.
func fillMissing(file *os.File, start, end int) error {
	info, err := file.Stat()
	if err != nil {
		return err
	}
	start = max(start, int((info.Size()-sacHeaderSize)/4))
	return appendMissing(file, start, end)
}

func appendMissing(file *os.File, start, end int) error {
	if start >= end {
		return nil
	}
	buffer := make([]byte, 4*min(32*1024, end-start))
	for i := 0; i < len(buffer); i += 4 {
		little.PutUint32(buffer[i:], nanBits)
	}
	for start < end {
		n := min(len(buffer)/4, end-start)
		if _, err := file.WriteAt(buffer[:4*n], sampleOffset(start)); err != nil {
			return err
		}
		start += n
	}
	return nil
}
