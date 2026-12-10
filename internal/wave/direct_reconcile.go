package wave

import (
	"context"
	"errors"
	"fmt"
	"os"
	"time"
)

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
