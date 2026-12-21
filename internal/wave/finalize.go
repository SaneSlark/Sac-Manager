package wave

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"path"
	"strconv"
	"strings"
	"time"

	"sacmanager/internal/sac"
)

type directHour struct {
	hour                   int64
	node, channel, network string
	group, relative        string
	rate                   int
	names                  directNameState
	finalized              bool
}

type directHourCursor struct {
	hour, rowID int64
}

func (a *Archive) finalizeClosed(ctx context.Context, now time.Time) error {
	boundary := now.Add(-archiveGrace).UTC().Truncate(time.Hour).Unix()
	if a.finalizeBoundary != boundary {
		a.finalizeBoundary = boundary
		a.finalizeCursor = directHourCursor{}
	}
	return a.finalizeDirectBatch(ctx, now, boundary, &a.finalizeCursor)
}

// The collector is the sole caller. Keep each pass short enough for live input
// and defer failures so a damaged file cannot delay the next hour.
func (a *Archive) finalizeDirectBatch(ctx context.Context, now time.Time, boundary int64, cursor *directHourCursor) error {
	const batchSize = 32
	stopAfter := time.Now().Add(100 * time.Millisecond)
	if cursor.rowID == 0 {
		cursor.hour = boundary
	}
	rows, err := a.reader.QueryContext(ctx, `SELECT rowid,hour,node,channel,rate,network,station_group,relative
		FROM wave_direct_hours WHERE project=?1 AND finalized=0 AND hour<?2 AND finalize_retry<=?3
		AND (hour<?4 OR (hour=?4 AND rowid>?5))
		ORDER BY hour DESC,rowid LIMIT ?6`, a.project, boundary, now.Unix(), cursor.hour, cursor.rowID, batchSize)
	if err != nil {
		return err
	}
	type candidate struct {
		rowID int64
		item  directHour
	}
	var pending []candidate
	for rows.Next() {
		var entry candidate
		item := &entry.item
		if err := rows.Scan(&entry.rowID, &item.hour, &item.node, &item.channel, &item.rate, &item.network, &item.group, &item.relative); err != nil {
			rows.Close()
			return err
		}
		pending = append(pending, entry)
	}
	if err := errors.Join(rows.Err(), rows.Close()); err != nil {
		return err
	}
	var failures error
	for i, entry := range pending {
		if err := ctx.Err(); err != nil {
			return errors.Join(failures, err)
		}
		if i > 0 && time.Now().After(stopAfter) {
			return failures
		}
		if a.ingestBusy != nil && a.ingestBusy() {
			return failures
		}
		if err := a.tryFinalizeDirectHour(ctx, entry.item, now); err != nil {
			failures = errors.Join(failures, fmt.Errorf("finalize %s: %w", entry.item.relative, err))
		}
		*cursor = directHourCursor{entry.item.hour, entry.rowID}
	}
	if len(pending) < batchSize {
		*cursor = directHourCursor{}
	}
	return failures
}

func (a *Archive) tryFinalizeDirectHour(ctx context.Context, item directHour, now time.Time) error {
	lock := a.publishLock(item.hour)
	if !lock.TryLock() {
		return nil
	}
	defer lock.Unlock()
	if a.ingestBusy != nil && a.ingestBusy() {
		return nil
	}
	// A late packet may have updated this trace after the scheduler read it.
	err := a.reader.QueryRowContext(ctx, `SELECT archive_relative,rename_to,finalized FROM wave_direct_hours
		WHERE project=? AND relative=?`, a.project, item.relative).Scan(&item.names.archived, &item.names.renameTo, &item.finalized)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if item.finalized {
		return nil
	}
	if err := a.finalizeDirectHour(ctx, item, now); err != nil {
		if errors.Is(err, errFinalizeYield) {
			return nil
		}
		retry := time.Minute
		if errors.Is(err, os.ErrNotExist) {
			// The hour never produced a file (dead station or lost hour). New
			// data resets finalize_retry, so back off instead of retrying every
			// second and flooding the log.
			retry = time.Hour
		}
		_, saveErr := a.db.ExecContext(ctx, `UPDATE wave_direct_hours SET finalize_retry=? WHERE project=? AND relative=?`,
			now.Add(retry).Unix(), a.project, item.relative)
		return errors.Join(err, saveErr)
	}
	return nil
}

func (a *Archive) finalizeDirectHour(ctx context.Context, item directHour, now time.Time) error {
	if item.rate <= 0 {
		return fmt.Errorf("invalid SAC sample rate %d", item.rate)
	}

	root, err := os.OpenRoot(a.storage)
	if err != nil {
		return err
	}
	defer root.Close()
	base := item.relative
	if strings.HasPrefix(item.node, "jopens/") {
		key := Key{item.hour, item.node, item.channel, item.rate}
		base = archiveName(key)
		rejected, err := a.reserveLivePaths(ctx, root, item.hour, []Key{key})
		if err != nil {
			return err
		}
		if err := rejected[key]; err != nil {
			return err
		}
	}
	a.handles.discard(base)
	a.handles.discard(item.names.archived)
	a.handles.discard(item.names.renameTo)
	relative, err := resolveDirectName(root, base, item.names)
	if err != nil {
		return err
	}
	grid := sac.Grid{
		Station: stationNode(item.node), Channel: item.channel, Network: item.network, Group: item.group,
		Rate: item.rate, Hour: time.Unix(item.hour, 0).UTC(),
	}
	expected := item.rate * 3600
	fileID := a.directPathID(item.relative)
	var noteMissing func(int, int)
	if a.noteCacheGap != nil && !strings.HasPrefix(item.node, "jopens/") {
		station := Station{Network: grid.Network, Group: grid.Group, Node: grid.Station}
		key := Key{item.hour, station.identity(), item.channel, item.rate}
		noteMissing = func(from, to int) { a.noteCacheGap(key, from, to) }
	}
	facts, err := completeDirectFile(ctx, root, relative, grid, a.ingestBusy, noteMissing)
	if err != nil {
		return err
	}
	target := directNameWithMissing(base, facts.missing)
	if relative != target {
		if _, err := root.Lstat(target); !errors.Is(err, os.ErrNotExist) {
			if err != nil {
				return err
			}
			return fmt.Errorf("SAC rename target is already occupied: %s", target)
		}
		if err := a.planDirectRename(ctx, item.relative, relative, item.names.renameTo, target); err != nil {
			return err
		}
		if _, err := resolveDirectName(root, item.relative, directNameState{relative, target}); err != nil {
			return err
		}
	}

	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `DELETE FROM files WHERE project=? AND relative IN (?,?) AND source='mqtt-direct' AND id<>?`,
		a.project, item.relative, relative, fileID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO files(id,project,source,name,relative,station,channel,start,delta,points,size,sha,received)
		VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
		name=excluded.name,relative=excluded.relative,station=excluded.station,channel=excluded.channel,start=excluded.start,
		delta=excluded.delta,points=excluded.points,size=excluded.size,sha=excluded.sha,received=excluded.received`,
		fileID, a.project, "mqtt-direct", path.Base(target), target, grid.Station, grid.Channel,
		grid.Hour.Format(time.RFC3339Nano), 1/float64(grid.Rate), expected, facts.size, "", now.Unix()); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE wave_direct_hours SET finalized=1,archive_relative=?,rename_to='',finalize_retry=0
		WHERE project=? AND relative=?`, target, a.project, item.relative); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE wave_hours SET relative=?,published=CASE WHEN published=0 THEN ? ELSE published END,
		total=?,missing=? WHERE project=? AND hour=? AND channel=? AND rate=?
		AND substr(node,instr(node,':')+1)=? AND (node=? OR relative IN (?,?,?))`, target, now.Unix(), expected, facts.missing,
		a.project, item.hour, item.channel, item.rate, grid.Station, item.node, item.relative, relative, target); err != nil {
		return err
	}
	return tx.Commit()
}

type directFileFacts struct {
	size    int64
	missing int
}

var errFinalizeYield = errors.New("archive finalization is yielding to live input")

func completeDirectFile(ctx context.Context, root *os.Root, relative string, grid sac.Grid, ingestBusy func() bool, noteMissing func(int, int)) (directFileFacts, error) {
	var facts directFileFacts
	file, err := root.OpenFile(relative, os.O_RDWR, 0640)
	if err != nil {
		return facts, err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return facts, err
	}
	header, err := sac.ReadPrefix(file, info.Size())
	if err != nil {
		return facts, err
	}
	expected := grid.Rate * 3600
	if header.Station != grid.Station || header.Channel != grid.Channel || !header.Start.Equal(grid.Hour) ||
		math.Abs(header.Delta-1/float64(grid.Rate)) > 1e-7 || header.Points > expected {
		return facts, fmt.Errorf("%s: %w", relative, errLiveHeader)
	}
	available, err := physicalPoints(info.Size(), grid.Rate)
	if err != nil {
		return facts, err
	}
	missing, err := countMissingSamples(ctx, file, available, ingestBusy, noteMissing)
	if err != nil {
		return facts, err
	}
	for start := available; start < expected; {
		if err := ctx.Err(); err != nil {
			return facts, err
		}
		if ingestBusy != nil && ingestBusy() {
			return facts, errFinalizeYield
		}
		end := min(expected, start+32*1024)
		if err := appendMissing(file, start, end); err != nil {
			return facts, err
		}
		start = end
	}
	if header.Points < expected {
		if err := updateLiveHeader(file, grid, expected); err != nil {
			return facts, err
		}
	}
	if err := file.Sync(); err != nil {
		return facts, err
	}
	if err := syncStorageDir(root, path.Dir(relative)); err != nil {
		return facts, err
	}
	if noteMissing != nil && available < expected {
		noteMissing(available, expected)
	}
	info, err = file.Stat()
	if err != nil {
		return facts, err
	}
	return directFileFacts{size: info.Size(), missing: missing + expected - available}, nil
}

func countMissingSamples(ctx context.Context, samples io.Reader, points int, ingestBusy func() bool, noteMissing func(int, int)) (int, error) {
	var missing int
	gapStart := -1
	var buffer [128 * 1024]byte
	for remaining := points; remaining > 0; {
		if err := ctx.Err(); err != nil {
			return 0, err
		}
		if ingestBusy != nil && ingestBusy() {
			return 0, errFinalizeYield
		}
		count := min(remaining, len(buffer)/4)
		if _, err := io.ReadFull(samples, buffer[:4*count]); err != nil {
			return 0, err
		}
		for offset := 0; offset < count; offset++ {
			value := math.Float32frombits(little.Uint32(buffer[offset*4:]))
			if math.IsNaN(float64(value)) {
				missing++
				if noteMissing != nil && gapStart < 0 {
					gapStart = points - remaining + offset
				}
			} else if gapStart >= 0 {
				noteMissing(gapStart, points-remaining+offset)
				gapStart = -1
			}
		}
		remaining -= count
	}
	if gapStart >= 0 {
		noteMissing(gapStart, points)
	}
	return missing, nil
}

type directNameState struct {
	archived string
	renameTo string
}

func (names directNameState) relative(base string) string {
	if names.archived != "" {
		return names.archived
	}
	return base
}

func directNameWithMissing(base string, missing int) string {
	return strings.TrimSuffix(base, ".sac") + "_" + strconv.Itoa(missing) + ".sac"
}

func (a *Archive) directNames(ctx context.Context, bases []string) (map[string]directNameState, error) {
	const batchSize = 512
	result := make(map[string]directNameState)
	for first := 0; first < len(bases); first += batchSize {
		batch := bases[first:min(first+batchSize, len(bases))]
		args := make([]any, 1, 1+len(batch))
		args[0] = a.project
		for _, base := range batch {
			args = append(args, base)
		}
		rows, err := a.reader.QueryContext(ctx, `SELECT relative,archive_relative,rename_to FROM wave_direct_hours
			WHERE project=? AND (archive_relative<>'' OR rename_to<>'') AND relative IN (?`+strings.Repeat(",?", len(batch)-1)+`)`, args...)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var base string
			var state directNameState
			if err := rows.Scan(&base, &state.archived, &state.renameTo); err != nil {
				rows.Close()
				return nil, err
			}
			result[base] = state
		}
		if err := errors.Join(rows.Err(), rows.Close()); err != nil {
			return nil, err
		}
	}
	return result, nil
}

func (a *Archive) planDirectRename(ctx context.Context, base, from, previousTarget, target string) error {
	result, err := a.db.ExecContext(ctx, `UPDATE wave_direct_hours SET rename_to=?1,
		archive_relative=CASE WHEN rename_to<>'' THEN ?5 ELSE archive_relative END
		WHERE project=?2 AND relative=?3 AND rename_to=?6
		AND NOT EXISTS (SELECT 1 FROM files WHERE relative=?1 COLLATE NOCASE AND id<>?4)
		AND NOT EXISTS (SELECT 1 FROM wave_live_paths WHERE relative=?1 COLLATE NOCASE AND file_id<>?4)`, target, a.project, base, a.directPathID(base), from, previousTarget)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n != 1 {
		return fmt.Errorf("SAC path is already occupied or reserved: %s", target)
	}
	return err
}

func locateDirectName(root *os.Root, base string, names directNameState) (string, error) {
	from := names.relative(base)
	if names.renameTo == "" {
		return from, nil
	}
	if _, err := root.Lstat(from); err == nil {
		return from, nil
	} else if !errors.Is(err, os.ErrNotExist) {
		return "", err
	}
	if _, err := root.Lstat(names.renameTo); err != nil {
		return "", err
	}
	return names.renameTo, nil
}

// A rename intent is durable before moving the file. The hard link prevents
// overwriting a neighboring file and lets recovery finish after either step.
func resolveDirectName(root *os.Root, base string, names directNameState) (string, error) {
	from, to := names.relative(base), names.renameTo
	if to == "" || to == from {
		return from, nil
	}
	src, srcErr := root.Lstat(from)
	dst, dstErr := root.Lstat(to)
	if srcErr != nil && !errors.Is(srcErr, os.ErrNotExist) {
		return "", srcErr
	}
	if dstErr != nil && !errors.Is(dstErr, os.ErrNotExist) {
		return "", dstErr
	}
	if (src != nil && !src.Mode().IsRegular()) || (dst != nil && !dst.Mode().IsRegular()) {
		return "", fmt.Errorf("SAC rename path is not a regular file: %s -> %s", from, to)
	}
	if src == nil {
		if dst == nil {
			return "", srcErr
		}
		return to, syncStorageDir(root, path.Dir(to))
	}
	if dst == nil {
		if err := root.Link(from, to); err != nil {
			return "", err
		}
	} else if !os.SameFile(src, dst) {
		return "", fmt.Errorf("SAC rename target is already occupied: %s", to)
	}
	if err := syncStorageDir(root, path.Dir(to)); err != nil {
		return "", err
	}
	if err := root.Remove(from); err != nil {
		return "", err
	}
	return to, syncStorageDir(root, path.Dir(to))
}

type missingDirectFile struct {
	rowID, hour int64
	base, path  string
}

const reconcileDirectBatch = 64

// Reconcile only published index entries for closed hours. The collector's
// open root also lets us detect storage replacement during the trial.
func (a *Archive) reconcileDirectFiles(ctx context.Context, root *os.Root, now time.Time) (bool, error) {
	opened, err := root.Stat(".")
	if err != nil {
		return false, err
	}
	current, err := os.Stat(a.storage)
	if err != nil {
		return false, err
	}
	if !os.SameFile(opened, current) {
		return false, errors.New("archive storage changed since startup")
	}
	if len(a.reconcileMissing) > 0 {
		processed, err := a.removeMissingDirectFiles(ctx, root, a.reconcileMissing)
		if err != nil {
			return false, err
		}
		a.reconcileMissing = a.reconcileMissing[processed:]
		return false, nil
	}
	cursor := a.reconcileCursor
	boundary := now.UTC().Truncate(time.Hour).Unix()
	if cursor.rowID == 0 {
		cursor.hour = boundary
	}
	rows, err := a.reader.QueryContext(ctx, `SELECT d.rowid,d.hour,d.relative,COALESCE(NULLIF(d.archive_relative,''),d.relative)
		FROM wave_direct_hours d WHERE d.project=?1 AND d.finalized=1 AND d.hour<?2
		AND (d.hour<?3 OR (d.hour=?3 AND d.rowid>?4)) AND d.rename_to='' AND d.archived_storage=0
		AND EXISTS(SELECT 1 FROM files f WHERE f.source='mqtt-direct' AND f.project=d.project
			AND f.relative=COALESCE(NULLIF(d.archive_relative,''),d.relative)
			AND NOT EXISTS(SELECT 1 FROM sac_archive_moves m WHERE m.file_id=f.id))
		ORDER BY d.hour DESC,d.rowid LIMIT ?5`, a.project, boundary, cursor.hour, cursor.rowID, reconcileDirectBatch)
	if err != nil {
		return false, err
	}
	var files []missingDirectFile
	for rows.Next() {
		var file missingDirectFile
		if err := rows.Scan(&file.rowID, &file.hour, &file.base, &file.path); err != nil {
			rows.Close()
			return false, err
		}
		files = append(files, file)
	}
	if err := errors.Join(rows.Err(), rows.Close()); err != nil {
		return false, err
	}
	for _, file := range files {
		if err := ctx.Err(); err != nil {
			return false, err
		}
		if a.ingestBusy != nil && a.ingestBusy() {
			return false, nil
		}
		if _, err := root.Lstat(file.path); errors.Is(err, os.ErrNotExist) {
			a.reconcileMissing = append(a.reconcileMissing, file)
		} else if err != nil {
			return false, fmt.Errorf("check SAC %s: %w", file.path, err)
		}
		a.reconcileCursor = directHourCursor{file.hour, file.rowID}
	}
	if len(files) < reconcileDirectBatch {
		a.reconcileCursor = directHourCursor{}
		return len(a.reconcileMissing) == 0, nil
	}
	return false, nil
}

func (a *Archive) removeMissingDirectFiles(ctx context.Context, root *os.Root, files []missingDirectFile) (int, error) {
	var locked [len(a.publishLocks)]bool
	var missing []missingDirectFile
	processed := 0
	for i, file := range files {
		if err := ctx.Err(); err != nil {
			return 0, err
		}
		if a.ingestBusy != nil && a.ingestBusy() {
			break
		}
		bucket := a.publishLockIndex(file.hour)
		if !locked[bucket] {
			if !a.publishLocks[bucket].TryLock() {
				break
			}
			locked[bucket] = true
			defer a.publishLocks[bucket].Unlock()
		}
		_, err := root.Lstat(file.path)
		if errors.Is(err, os.ErrNotExist) {
			missing = append(missing, file)
		} else if err != nil {
			return 0, fmt.Errorf("recheck SAC %s: %w", file.path, err)
		}
		processed = i + 1
	}
	if len(missing) == 0 {
		return processed, nil
	}
	writeCtx, cancel := context.WithTimeout(ctx, 150*time.Millisecond)
	defer cancel()
	tx, err := a.db.BeginTx(writeCtx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	stmt, err := tx.PrepareContext(writeCtx, `DELETE FROM files WHERE project=?1 AND source='mqtt-direct' AND relative=?2
		AND NOT EXISTS(SELECT 1 FROM sac_archive_moves m WHERE m.file_id=files.id)
		AND EXISTS(SELECT 1 FROM wave_direct_hours WHERE project=?1 AND relative=?3 AND hour=?4
		AND finalized=1 AND rename_to='' AND COALESCE(NULLIF(archive_relative,''),relative)=?2)`)
	if err != nil {
		return 0, err
	}
	defer stmt.Close()
	for _, file := range missing {
		if _, err := stmt.ExecContext(writeCtx, a.project, file.path, file.base, file.hour); err != nil {
			return 0, err
		}
	}
	return processed, tx.Commit()
}
