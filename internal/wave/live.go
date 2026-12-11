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
	"time"

	"sacmanager/internal/sac"
)

const sacHeaderSize = 632

// liveSyncInterval bounds how long written samples may stay only in the OS
// page cache. Flushing every file on every 750ms batch costs hundreds of
// FlushFileBuffers per second with five hundred stations open.
const liveSyncInterval = 5 * time.Second

var errLiveHeader = errors.New("unreadable live SAC header")

func (a *Archive) syncLiveFile(file *os.File, name string) error {
	a.liveSyncMu.Lock()
	if a.liveSyncAt == nil {
		a.liveSyncAt = make(map[string]time.Time)
	}
	now := time.Now()
	if last, ok := a.liveSyncAt[name]; ok && now.Sub(last) < liveSyncInterval {
		a.liveSyncMu.Unlock()
		return nil
	}
	a.liveSyncMu.Unlock()
	if err := file.Sync(); err != nil {
		return err
	}
	a.liveSyncMu.Lock()
	now = time.Now()
	a.liveSyncAt[name] = now
	for entry, last := range a.liveSyncAt {
		if now.Sub(last) > 2*liveSyncInterval {
			delete(a.liveSyncAt, entry)
		}
	}
	a.liveSyncMu.Unlock()
	return nil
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
	key       Key
	station   Station
	reference []byte
	file      string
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
		pending = append(pending, candidate{key, name, a.directPathID(name), info != nil})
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
		if owner != "" {
			if !entry.exists || otherIndexed || !(indexed || knownHour) {
				reject(entry.key, errors.New("SAC path is already occupied"))
				continue
			}
			if _, err := tx.ExecContext(ctx, `UPDATE wave_live_paths SET file_id=? WHERE relative=? COLLATE NOCASE`, entry.id, entry.name); err != nil {
				return nil, err
			}
			continue
		}
		if otherIndexed || (entry.exists && !indexed && !knownHour) {
			reject(entry.key, errors.New("SAC path is already occupied"))
			continue
		}
		if indexed || knownHour {
			if _, err := tx.ExecContext(ctx, `INSERT INTO wave_live_paths(relative,file_id) VALUES(?,?)`, entry.name, entry.id); err != nil {
				return nil, err
			}
			if _, err := tx.ExecContext(ctx, `DELETE FROM wave_cleanup WHERE relative=?`, entry.name); err != nil {
				return nil, err
			}
			continue
		}
		result, err := tx.ExecContext(ctx, `INSERT INTO wave_live_paths(relative,file_id) SELECT ?,?
		 WHERE NOT EXISTS (SELECT 1 FROM files WHERE relative=? COLLATE NOCASE)
		 AND NOT EXISTS (SELECT 1 FROM wave_cleanup WHERE relative=? COLLATE NOCASE)`, entry.name, entry.id, entry.name, entry.name)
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

func (a *Archive) writeLiveTrace(root *os.Root, name string, batches []liveBatch, readers map[string]*os.File) error {
	grid := liveGrid(batches[0])
	file, err := root.OpenFile(name, os.O_RDWR, 0640)
	if errors.Is(err, os.ErrNotExist) {
		return a.createLiveTrace(root, name, grid, batches, readers)
	}
	if err != nil {
		return err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return err
	}
	existing, err := sac.ReadPrefix(file, info.Size())
	if err != nil || existing.Station != grid.Station || existing.Channel != grid.Channel || !existing.Start.Equal(grid.Hour) || math.Abs(existing.Delta-1/float64(grid.Rate)) > 1e-7 || existing.Points > grid.Rate*3600 {
		return fmt.Errorf("%s: %w", name, errLiveHeader)
	}
	points := existing.Points
	if err := a.appendLiveData(root, file, grid.Rate, &points, batches, readers); err != nil {
		return err
	}
	if points != existing.Points {
		if err := updateLiveHeader(file, grid, points); err != nil {
			return err
		}
	}
	// A replay can find data from a previous write whose sync failed.
	return a.syncLiveFile(file, name)
}

func (a *Archive) createLiveTrace(root *os.Root, name string, grid sac.Grid, batches []liveBatch, readers map[string]*os.File) error {
	temp := path.Join(path.Dir(name), ".sac-"+rand.Text()+".tmp")
	file, err := root.OpenFile(temp, os.O_CREATE|os.O_EXCL|os.O_RDWR, 0640)
	if err != nil {
		return err
	}
	defer root.Remove(temp)
	points := 0
	if err = a.appendLiveData(root, file, grid.Rate, &points, batches, readers); err == nil && points > 0 {
		err = updateLiveHeader(file, grid, points)
	}
	if err == nil && points > 0 {
		err = file.Sync()
	}
	if err = errors.Join(err, file.Close()); err != nil {
		return err
	}
	if points == 0 {
		return nil
	}
	if err := root.Rename(temp, name); err != nil {
		return err
	}
	return syncStorageDir(root, path.Dir(name))
}

func updateLiveHeader(file *os.File, grid sac.Grid, points int) error {
	header := sac.GridHeader(grid, points)
	_, err := file.WriteAt(header[:], 0)
	return err
}

func (a *Archive) appendLiveData(root *os.Root, file *os.File, rate int, points *int, batches []liveBatch, readers map[string]*os.File) error {
	start := 0
	var values []byte
	flush := func() error {
		if len(values) == 0 {
			return nil
		}
		previous := *points
		if err := writeLiveRange(file, start, values, points); err != nil {
			return err
		}
		if a.noteLiveWrite != nil {
			a.noteLiveWrite(batches[0].key, start, start+len(values)/4)
		}
		if start > previous {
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
		payload, err := readStagedPayload(root, batch.file, batch.reference, readers)
		if err != nil {
			return err
		}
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

func writeLiveRange(file *os.File, start int, samples []byte, points *int) error {
	count := len(samples) / 4
	if start > *points {
		if err := fillMissing(file, *points, start); err != nil {
			return err
		}
	}
	dst := make([]byte, 4*count)
	overlap := max(0, min(count, *points-start))
	if overlap > 0 {
		if _, err := file.ReadAt(dst[:4*overlap], sampleOffset(start)); err != nil {
			return err
		}
	}
	first, last := count, 0
	for i := 0; i < count; i++ {
		if i >= overlap || math.IsNaN(float64(math.Float32frombits(little.Uint32(dst[4*i:])))) {
			sample := int32(little.Uint32(samples[4*i:]))
			little.PutUint32(dst[4*i:], math.Float32bits(float32(sample)))
			first = min(first, i)
			last = i + 1
		}
	}
	if first < last {
		if _, err := file.WriteAt(dst[4*first:4*last], sampleOffset(start+first)); err != nil {
			return err
		}
	}
	*points = max(*points, start+count)
	return nil
}

func sampleOffset(index int) int64 { return sacHeaderSize + int64(index)*4 }

var nanBits = math.Float32bits(float32(math.NaN()))

// fillMissing materializes NaN for samples that were never received. Existing
// bytes are preserved: after a crash between the data write and the header
// update the header lags the file, and the samples already on disk must not be
// overwritten. Values read as zero come from file extension and mean "not
// written", so they are converted to NaN rather than left looking like data.
func fillMissing(file *os.File, start, end int) error {
	const chunkSamples = 32 * 1024
	buffer := make([]byte, 4*chunkSamples)
	for start < end {
		count := min(end-start, chunkSamples)
		segment := buffer[:4*count]
		read, err := file.ReadAt(segment, sampleOffset(start))
		if err != nil && !errors.Is(err, io.EOF) {
			return err
		}
		changed := false
		for i := 0; i < count; i++ {
			pos := 4 * i
			if pos+4 > read || little.Uint32(segment[pos:]) == 0 {
				little.PutUint32(segment[pos:], nanBits)
				changed = true
			}
		}
		if changed {
			if _, err := file.WriteAt(segment, sampleOffset(start)); err != nil {
				return err
			}
		}
		start += count
	}
	return nil
}

func readStagedPayload(root *os.Root, name string, reference []byte, readers map[string]*os.File) ([]byte, error) {
	if name == "" {
		return reference, nil
	}
	if len(reference) != 16 {
		return nil, errors.New("invalid SAC staging reference")
	}
	f := readers[name]
	if f == nil {
		if len(readers) >= 64 {
			for path, f := range readers {
				f.Close()
				delete(readers, path)
				break
			}
		}
		var err error
		f, err = root.Open(name)
		if err != nil {
			return nil, err
		}
		readers[name] = f
	}
	return readPayloadSection(f, name, reference)
}

func closePayloadReaders(readers map[string]*os.File) {
	for _, f := range readers {
		f.Close()
	}
}
