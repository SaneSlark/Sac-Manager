package wave

import (
	"bytes"
	"compress/zlib"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"os"
	"path"
	"runtime"
	"strconv"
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
	filePayloads     bool
	liveHour         int64
	liveOwners       map[int64]map[Key]bool
	liveOwnersMu     sync.Mutex
	liveSyncAt       map[string]int64
	liveSyncMu       sync.Mutex
	publishLocks     [24]sync.Mutex
	finalizeCursor   directHourCursor
	nameCursor       directHourCursor
	reconcileCursor  directHourCursor
	reconcileMissing []missingDirectFile
	finalizeBoundary int64
	writeFailures    atomic.Uint64
	project, storage string
}
type hourState struct {
	Key
	network, group, relative, digest string
	mask                             []byte
	applied                          int64
	retainsHistory                   bool
	quality
}

const hourKey = "project=? AND hour=? AND node=? AND channel=? AND rate=?"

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
	if err := migrateHistory(db); err != nil {
		return nil, err
	}
	if err := migrateDirectNames(db); err != nil {
		return nil, err
	}
	if err := migrateIngestStats(db); err != nil {
		return nil, err
	}
	return &Archive{db: db, reader: db, project: project, storage: storage, filePayloads: true}, nil
}

func archiveName(key Key) string {
	local := time.Unix(key.Hour, 0).In(sac.China)
	name := fmt.Sprintf("%s_%s_%s_%dHz_%d.sac", local.Format("20060102.150405"), stationNode(key.Node), key.Channel, key.Rate, key.Rate*3600)
	return path.Join(local.Format("2006-01-02/15"), name)
}

func (a *Archive) traceID(key Key) string {
	return protocol.FileID(a.project, "mqtt-direct", key.Node+"/"+key.Channel+"/"+strconv.Itoa(key.Rate), strconv.FormatInt(key.Hour, 10))
}

func (a *Archive) reserveArchivePath(ctx context.Context, root *os.Root, filename, previous, fileID string) error {
	occupied := fmt.Errorf("SAC path is already occupied: %s", filename)
	var liveOwner string
	if err := a.reader.QueryRowContext(ctx, `SELECT file_id FROM wave_live_paths WHERE relative=? COLLATE NOCASE`, filename).Scan(&liveOwner); err != nil && !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	if liveOwner != "" && liveOwner != fileID {
		return occupied
	}
	if filename == previous || liveOwner == fileID {
		var ownedElsewhere bool
		if err := a.db.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM files WHERE relative=? COLLATE NOCASE AND id<>?)`, filename, fileID).Scan(&ownedElsewhere); err != nil {
			return err
		}
		if ownedElsewhere {
			return occupied
		}
		return nil
	}
	if _, err := root.Lstat(filename); err == nil {
		return occupied
	} else if !errors.Is(err, os.ErrNotExist) {
		return err
	}
	// Reserve the name before publishing, including against the file indexer.
	result, err := a.db.ExecContext(ctx, `INSERT INTO wave_cleanup(relative)
		SELECT ? WHERE NOT EXISTS (SELECT 1 FROM files WHERE relative=? COLLATE NOCASE)
		AND NOT EXISTS (SELECT 1 FROM wave_cleanup WHERE relative=? COLLATE NOCASE)`, filename, filename, filename)
	if err != nil {
		return err
	}
	reserved, err := result.RowsAffected()
	if err == nil && reserved == 0 {
		return occupied
	}
	return err
}

func (a *Archive) exportDue(ctx context.Context, now time.Time, closeDelay, quiet time.Duration, limit int) error {
	return a.exportScheduled(ctx, now, closeDelay, quiet, limit, 0)
}

func (a *Archive) exportScheduled(ctx context.Context, now time.Time, closeDelay, quiet time.Duration, limit int, priorityHour int64) error {
	root, err := os.OpenRoot(a.storage)
	if err != nil {
		return err
	}
	defer root.Close()
	if err = a.cleanup(ctx, root); err != nil {
		log.Printf("direct SAC cleanup retry: %v", err)
	}
	statement := `SELECT hour,node,channel,rate,network,station_group,relative,sha,mask,missing,unlocked,duplicates,conflicts,correction_ns,applied_batch,retain_history
	 FROM wave_hours WHERE project=? AND pending_since>0 AND hour<=? AND retry_after<=? AND arrived<=? ORDER BY `
	args := []any{a.project, now.Add(-time.Hour - closeDelay).Unix(), now.Unix(), now.Add(-quiet).Unix()}
	if priorityHour != 0 {
		statement += `CASE WHEN hour=? AND relative='' THEN 0 ELSE 1 END,`
		args = append(args, priorityHour)
	}
	rows, err := a.reader.QueryContext(ctx, statement+`pending_since,hour,node LIMIT ?`, append(args, limit)...)
	if err != nil {
		return err
	}
	var pending []hourState
	for rows.Next() {
		var state hourState
		if err = rows.Scan(&state.Hour, &state.Node, &state.Channel, &state.Rate, &state.network, &state.group, &state.relative, &state.digest, &state.mask, &state.Missing, &state.Unlocked, &state.Duplicates, &state.Conflicts, &state.Correction, &state.applied, &state.retainsHistory); err != nil {
			rows.Close()
			return err
		}
		pending = append(pending, state)
	}
	err = errors.Join(rows.Err(), rows.Close())
	if err != nil {
		return err
	}
	for _, state := range pending {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if err = a.export(ctx, root, state, now); err != nil {
			log.Printf("direct SAC %s %s %s: %v", state.Node, state.Channel, time.Unix(state.Hour, 0).UTC(), err)
			_, saveErr := a.db.ExecContext(ctx, `UPDATE wave_hours SET error=?,retry_after=? WHERE `+hourKey, err.Error(), now.Add(time.Minute).Unix(), a.project, state.Hour, state.Node, state.Channel, state.Rate)
			if saveErr != nil {
				return errors.Join(err, saveErr)
			}
		}
	}
	return a.cleanup(ctx, root)
}

func (a *Archive) export(ctx context.Context, root *os.Root, state hourState, now time.Time) error {
	key := []any{a.project, state.Hour, state.Node, state.Channel, state.Rate}
	var maxBatch int64
	if err := a.reader.QueryRowContext(ctx, `SELECT COALESCE(MAX(id),0) FROM wave_batches WHERE `+hourKey, key...).Scan(&maxBatch); err != nil {
		return err
	}
	if maxBatch == 0 {
		return nil
	}
	n := state.Rate * 3600
	mask := make([]byte, (n+7)/8)
	samples, restoreErr := readExisting(root, state, mask)
	q := state.quality
	lastBatch := state.applied
	if samples == nil {
		samples = make([]float32, n)
		nan := float32(math.NaN())
		for i := range samples {
			samples[i] = nan
		}
		clear(mask)
		q.Missing = n
		q.Unlocked = 0
		lastBatch = 0
	}
	changed := false
	const batchReadSize = 256
	readers := make(map[string]*os.File)
	defer closePayloadReaders(readers)
	var redundant []int64
	type staged struct {
		id   int64
		data []byte
		file string
	}
	for {
		rows, queryErr := a.reader.QueryContext(ctx, `SELECT id,payload,payload_file FROM wave_batches WHERE `+hourKey+` AND id>? AND id<=? ORDER BY id LIMIT ?`, append(append(key, lastBatch, maxBatch), batchReadSize)...)
		if queryErr != nil {
			return queryErr
		}
		var batches []staged
		var scanErr error
		for rows.Next() {
			var id int64
			var payload []byte
			var payloadFile string
			if scanErr = rows.Scan(&id, &payload, &payloadFile); scanErr != nil {
				break
			}
			lastBatch = id
			batches = append(batches, staged{id, payload, payloadFile})
		}
		if scanErr = errors.Join(scanErr, rows.Err(), rows.Close()); scanErr != nil {
			return scanErr
		}
		for _, batch := range batches {
			unlocked, duplicates, conflicts := q.Unlocked, q.Duplicates, q.Conflicts
			payload, err := readStagedPayload(root, batch.file, batch.data, readers)
			if err != nil {
				return err
			}
			update, err := applyBatch(samples, mask, &q, payload)
			if err != nil {
				return err
			}
			if restoreErr != nil && state.retainsHistory && batch.id <= state.applied {
				// Rebuilding the grid must not count previously indexed batches again.
				q.Duplicates, q.Conflicts = duplicates, conflicts
			}
			changed = changed || update
			if state.retainsHistory && restoreErr == nil && !update && q.Unlocked == unlocked && q.Conflicts == conflicts {
				redundant = append(redundant, batch.id)
			}
		}
		if len(batches) < batchReadSize {
			break
		}
	}
	if restoreErr != nil && q.Missing > 0 && (!state.retainsHistory || q.Missing > state.Missing) {
		return fmt.Errorf("archived SAC cannot be trusted; awaiting full resend: %w", restoreErr)
	}
	if q.Missing < 0 || q.Unlocked < 0 || q.Unlocked > n-q.Missing {
		return fmt.Errorf("invalid hour integrity counts")
	}
	start := time.Unix(state.Hour, 0).UTC()
	fileID := a.traceID(state.Key)
	filename, digest := state.relative, state.digest
	maskData, err := encodeMask(mask, q.Unlocked)
	if err != nil {
		return err
	}
	// A replacement and a live append for the same hour share the SAC path.
	publishLock := a.publishLock(state.Hour)
	publishLock.Lock()
	defer publishLock.Unlock()
	if changed || restoreErr != nil {
		filename = archiveName(state.Key)
		if err := a.reserveArchivePath(ctx, root, filename, state.relative, fileID); err != nil {
			return err
		}
		digest, err = writeGrid(root, filename, sac.Grid{Station: stationNode(state.Node), Channel: state.Channel, Network: state.network, Group: state.group, Hour: start, Rate: state.Rate, Samples: samples})
		if err != nil {
			return err
		}
	}
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if changed || restoreErr != nil {
		name := path.Base(filename)
		if _, err = tx.Exec(`INSERT INTO files VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
		 name=excluded.name,relative=excluded.relative,sha=excluded.sha,received=excluded.received`, fileID, a.project, "mqtt-direct", name, filename, stationNode(state.Node), state.Channel, start.Format(time.RFC3339Nano), 1/float64(state.Rate), n, 632+int64(4*n), digest, now.Unix()); err != nil {
			return err
		}
		if _, err = tx.Exec(`DELETE FROM wave_cleanup WHERE relative=?`, filename); err != nil {
			return err
		}
		if state.relative != "" && state.relative != filename {
			if _, err = tx.Exec(`INSERT OR IGNORE INTO wave_cleanup VALUES(?)`, state.relative); err != nil {
				return err
			}
		}
	}
	if q.Missing == 0 {
		// Only a complete SAC, already written successfully, releases the raw
		// waveform batches. A concurrently arriving batch has a larger ID.
		if _, err = tx.Exec(`DELETE FROM wave_batches WHERE `+hourKey+` AND id<=?`, append(key, maxBatch)...); err != nil {
			return err
		}
	} else {
		for _, id := range redundant {
			if _, err = tx.Exec(`DELETE FROM wave_batches WHERE id=?`, id); err != nil {
				return err
			}
		}
	}
	if _, err = tx.Exec(`INSERT OR IGNORE INTO wave_cleanup VALUES(?)`, legacyLiveName(state.Key)); err != nil {
		return err
	}
	if _, err = tx.Exec(`DELETE FROM wave_live_paths WHERE relative=? AND file_id=?`, filename, fileID); err != nil {
		return err
	}
	snapshot := max(maxBatch, state.applied)
	args := append([]any{filename, digest, maskData, q.Missing, q.Unlocked, q.Duplicates, q.Conflicts, filename, digest, now.Unix(), snapshot, q.Missing}, key...)
	args = append(append(args, snapshot), key...)
	if _, err = tx.Exec(`UPDATE wave_hours SET relative=?,sha=?,mask=?,missing=?,unlocked=?,duplicates=?,conflicts=?,published=CASE WHEN relative<>? OR sha<>? THEN ? ELSE published END, error='',retry_after=0,
	 applied_batch=?,retain_history=CASE WHEN ?=0 THEN 0 ELSE retain_history END,
	 pending_since=CASE WHEN EXISTS(SELECT 1 FROM wave_batches WHERE `+hourKey+` AND id>?) THEN arrived ELSE 0 END WHERE `+hourKey, args...); err != nil {
		return err
	}
	return tx.Commit()
}

// Recover an incomplete SAC whose retained database samples survived a crash
// or a missing NAS file. Healthy files are left alone until a new batch arrives.
func (a *Archive) recoverIncomplete(ctx context.Context, now time.Time) error {
	root, err := os.OpenRoot(a.storage)
	if err != nil {
		return err
	}
	defer root.Close()
	var newest int64
	if err := a.reader.QueryRowContext(ctx, `SELECT COALESCE(MAX(rowid),0) FROM wave_hours`).Scan(&newest); err != nil {
		return err
	}
	// Check a bounded range of hours at a time and never hold SQLite while reading NAS files.
	var checkErrors error
	for end := newest; end > 0; end -= 1024 {
		rows, err := a.reader.QueryContext(ctx, `SELECT hour,node,channel,rate,relative,total,sha FROM wave_hours NOT INDEXED
		 WHERE rowid>? AND rowid<=? AND project=? AND retain_history=1 AND relative<>'' AND missing>0 AND pending_since=0`,
			end-1024, end, a.project)
		if err != nil {
			return err
		}
		type saved struct {
			Key
			relative, digest string
			total            int
		}
		var files []saved
		for rows.Next() {
			var f saved
			if err = rows.Scan(&f.Hour, &f.Node, &f.Channel, &f.Rate, &f.relative, &f.total, &f.digest); err != nil {
				rows.Close()
				return err
			}
			files = append(files, f)
		}
		if err = errors.Join(rows.Err(), rows.Close()); err != nil {
			return err
		}
		for _, f := range files {
			for a.ingestBusy != nil && a.ingestBusy() {
				select {
				case <-ctx.Done():
					return ctx.Err()
				case <-time.After(time.Second):
				}
			}
			if ctx.Err() != nil {
				return ctx.Err()
			}
			valid, err := checkSACDigest(root, f.relative, f.digest, 632+int64(f.total)*4)
			if err != nil && !errors.Is(err, os.ErrNotExist) {
				if checkErrors == nil {
					checkErrors = fmt.Errorf("%s: %w", f.relative, err)
				}
			} else if !valid {
				if _, err = a.db.ExecContext(ctx, `UPDATE wave_hours SET pending_since=?,retry_after=0 WHERE `+hourKey+` AND pending_since=0 AND relative=? AND sha=? AND retain_history=1 AND missing>0`,
					now.Unix(), a.project, f.Hour, f.Node, f.Channel, f.Rate, f.relative, f.digest); err != nil {
					return err
				}
			}
			// Spread verification I/O across time while live export proceeds independently.
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(2 * time.Second):
			}
		}
	}
	return checkErrors
}

func checkSACDigest(root *os.Root, relative, digest string, size int64) (bool, error) {
	file, err := root.Open(relative)
	if err != nil {
		return false, err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || info.Size() != size {
		return false, err
	}
	hash := sha256.New()
	n, err := io.Copy(hash, file)
	return err == nil && n == size && hex.EncodeToString(hash.Sum(nil)) == digest, err
}

func readExisting(root *os.Root, h hourState, mask []byte) ([]float32, error) {
	if h.relative == "" {
		return nil, nil
	}
	f, err := root.Open(h.relative)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return nil, err
	}
	sha := sha256.New()
	header, samples, err := sac.ReadGrid(io.TeeReader(f, sha), info.Size(), h.Rate*3600)
	if err != nil {
		return nil, err
	}
	if header.Station != stationNode(h.Node) || header.Channel != h.Channel || header.Start.UnixNano() != time.Unix(h.Hour, 0).UnixNano() || math.Abs(header.Delta-1/float64(h.Rate)) > 1e-7 || hex.EncodeToString(sha.Sum(nil)) != h.digest {
		return nil, fmt.Errorf("SAC header or SHA256 mismatch: %s", h.relative)
	}
	if len(h.mask) > 0 {
		reader, err := zlib.NewReader(bytes.NewReader(h.mask))
		if err != nil {
			return nil, err
		}
		_, err = io.ReadFull(reader, mask)
		err = errors.Join(err, reader.Close())
		if err != nil {
			return nil, err
		}
	}
	return samples, nil
}

func encodeMask(mask []byte, unlocked int) ([]byte, error) {
	if unlocked == 0 {
		return nil, nil
	}
	var bytes bytes.Buffer
	w, err := zlib.NewWriterLevel(&bytes, zlib.BestSpeed)
	if err != nil {
		return nil, err
	}
	_, err = w.Write(mask)
	err = errors.Join(err, w.Close())
	return bytes.Bytes(), err
}

func writeGrid(root *os.Root, name string, grid sac.Grid) (string, error) {
	dir := path.Dir(name)
	if err := root.MkdirAll(dir, 0o750); err != nil {
		return "", err
	}
	tmp := path.Join(dir, ".sac-"+rand.Text()+".tmp")
	f, err := root.OpenFile(tmp, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o640)
	if err != nil {
		return "", err
	}
	defer root.Remove(tmp)
	sha := sha256.New()
	err = sac.WriteGrid(io.MultiWriter(f, sha), grid)
	if err == nil {
		err = f.Sync()
	}
	err = errors.Join(err, f.Close())
	if err != nil {
		return "", err
	}
	if err = root.Rename(tmp, name); err != nil {
		return "", err
	}
	if runtime.GOOS != "windows" {
		directory, err := root.Open(dir)
		if err != nil {
			return "", err
		}
		if err = errors.Join(directory.Sync(), directory.Close()); err != nil {
			return "", err
		}
	}
	return hex.EncodeToString(sha.Sum(nil)), nil
}

func (a *Archive) cleanup(ctx context.Context, root *os.Root) error {
	rows, err := a.db.QueryContext(ctx, `SELECT c.relative FROM wave_cleanup c WHERE NOT EXISTS(SELECT 1 FROM files f WHERE f.relative=c.relative COLLATE NOCASE) LIMIT 64`)
	if err != nil {
		return err
	}
	var files []string
	for rows.Next() {
		var name string
		if err = rows.Scan(&name); err != nil {
			rows.Close()
			return err
		}
		files = append(files, name)
	}
	if err = errors.Join(rows.Err(), rows.Close()); err != nil {
		return err
	}
	for _, name := range files {
		if err = root.Remove(name); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
		if _, err = a.db.ExecContext(ctx, `DELETE FROM wave_cleanup WHERE relative=?`, name); err != nil {
			return err
		}
	}
	return nil
}
