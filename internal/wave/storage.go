package wave

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"path"
	"path/filepath"
	"sync"
	"time"

	"sacmanager/internal/sac"
)

// Keep the complete last hour that can still receive samples, plus time
// for work already queued at the edge of the late-data window.
func ArchiveCutoff(now time.Time, maxPast time.Duration) int64 {
	return now.Add(-maxPast).Add(-2 * time.Hour).UTC().Truncate(time.Hour).Unix()
}

// SetArchiveWindow runs before the archive workers start.
func (c *Collector) SetArchiveWindow(d time.Duration) {
	if d > 0 {
		c.archiveWindow = d
	}
}

const archiveBatchSize = 24

var errArchiveCandidate = errors.New("暂时无法归档 SAC 文件")
var ErrArchiveSpace = errors.New("归档位置可写空间不足")

// One worker owns the remote namespace for each target path. Local writers
// only invalidate moves and enqueue obsolete copies; they never publish to NAS.
type archiveScan struct {
	mu                        sync.Mutex
	cursor                    directHourCursor
	localAfter, obsoleteAfter int64
	filesDone                 bool
}

func (a *Archive) scanFor(root string) *archiveScan {
	value, _ := a.storageScans.LoadOrStore(root, &archiveScan{})
	return value.(*archiveScan)
}

// Each queue advances independently, even past errors. A negative cursor
// means this queue is exhausted until all three scans finish their round.
func (s *archiveScan) more() bool {
	if !s.filesDone || s.localAfter >= 0 || s.obsoleteAfter >= 0 {
		return true
	}
	s.cursor = directHourCursor{}
	s.filesDone = false
	s.localAfter, s.obsoleteAfter = 0, 0
	return false
}

// ResetArchiveScans drops cursors after the old archive workers have stopped.
func (c *Collector) ResetArchiveScans() {
	c.archive.storageScans.Clear()
}

type archiveTransfer struct {
	id, base, relative          string
	rowID, hour, size, received int64
}

type retainedArchive struct {
	archiveTransfer
	target, remote, digest string
	modified               int64
}

const archiveCandidates = `
	FROM wave_direct_hours d JOIN files f
		ON f.project=d.project AND f.relative=d.archive_relative AND f.source='mqtt-direct'
	WHERE d.project=?1 AND d.finalized=1 AND d.rename_to='' AND d.archived_storage=0 AND d.hour<=?2 AND f.size>0`

type ArchiveBacklog struct {
	Files int64 `json:"pending_files"`
	Bytes int64 `json:"pending_bytes"`
}

func ArchiveBacklogs(ctx context.Context, db *sql.DB, project string, cutoff int64, count int) ([]ArchiveBacklog, error) {
	result := make([]ArchiveBacklog, count)
	if count == 0 {
		return result, nil
	}
	rows, err := db.QueryContext(ctx, `SELECT d.rowid % ?3 AS slot, COUNT(*), COALESCE(SUM(f.size),0)`+
		archiveCandidates+` GROUP BY slot`, project, cutoff, count)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var slot int
		var pending ArchiveBacklog
		if err := rows.Scan(&slot, &pending.Files, &pending.Bytes); err != nil {
			return nil, err
		}
		result[slot] = pending
	}
	return result, rows.Err()
}

// ArchiveTo copies one page of closed hours beyond the late-data window. A
// complete, full page means the caller can continue from the saved cursor.
func (c *Collector) ArchiveTo(ctx context.Context, targetID, targetPath string, slot, count int, usable uint64) (moved int, more bool, err error) {
	if c.BacklogBytes() >= backlogBusyBytes {
		return 0, false, nil
	}
	a := c.archive
	scan := a.scanFor(targetPath)
	scan.mu.Lock()
	defer scan.mu.Unlock()
	local, err := os.OpenRoot(a.storage)
	if err != nil {
		return 0, false, err
	}
	defer local.Close()
	if err := ensureDirectory(ctx, a.reader, targetPath); err != nil {
		return 0, false, err
	}
	target, err := os.OpenRoot(targetPath)
	if err != nil {
		return 0, false, err
	}
	defer target.Close()
	localInfo, err := local.Stat(".")
	if err != nil {
		return 0, false, err
	}
	targetInfo, err := target.Stat(".")
	if err != nil {
		return 0, false, err
	}
	if os.SameFile(localInfo, targetInfo) {
		return 0, false, errors.New("归档位置与本地缓冲指向同一目录")
	}
	if err := a.checkArchiveRoot(ctx, target, targetPath); err != nil {
		return 0, false, err
	}
	var cleanupErr error
	if scan.localAfter >= 0 {
		cleanupErr = a.retryArchiveCleanup(ctx, local, target, targetID, targetPath)
	}
	if scan.obsoleteAfter >= 0 {
		cleanupErr = errors.Join(cleanupErr, a.retryObsoleteArchiveCleanup(ctx, target, targetPath))
	}
	if scan.filesDone {
		return 0, scan.more(), cleanupErr
	}
	cursor := scan.cursor
	if cursor.rowID == 0 {
		cursor.hour = math.MinInt64
	}
	rows, err := a.reader.QueryContext(ctx, `SELECT f.id,d.relative,f.relative,d.rowid,d.hour,f.size,f.received`+
		archiveCandidates+` AND d.rowid % ?3=?4 AND (d.hour,d.rowid)>(?5,?6) ORDER BY d.hour,d.rowid LIMIT ?7`,
		a.project, ArchiveCutoff(time.Now(), c.currentPolicy().archiveWindow), count, slot, cursor.hour, cursor.rowID, archiveBatchSize)
	if err != nil {
		return 0, false, err
	}
	var files []archiveTransfer
	for rows.Next() {
		var file archiveTransfer
		if err := rows.Scan(&file.id, &file.base, &file.relative, &file.rowID, &file.hour, &file.size, &file.received); err != nil {
			rows.Close()
			return 0, false, err
		}
		files = append(files, file)
	}
	if err := errors.Join(rows.Err(), rows.Close()); err != nil {
		return 0, false, err
	}
	for _, file := range files {
		if err := ctx.Err(); err != nil {
			return moved, false, errors.Join(cleanupErr, err)
		}
		if c.BacklogBytes() >= backlogBusyBytes {
			return moved, false, cleanupErr
		}
		ok, err := a.archiveTrace(ctx, local, target, targetID, targetPath, file, usable)
		if ok {
			moved++
			usable -= uint64(file.size)
		}
		if err != nil {
			if !ok && !errors.Is(err, errArchiveCandidate) {
				return moved, false, errors.Join(cleanupErr, err)
			}
			cleanupErr = errors.Join(cleanupErr, err)
		}
		// Retry skipped files after scanning the rest of this target's queue.
		scan.cursor = directHourCursor{file.hour, file.rowID}
	}
	scan.filesDone = len(files) < archiveBatchSize
	return moved, scan.more(), cleanupErr
}

func (a *Archive) archiveTrace(ctx context.Context, local, target *os.Root, targetID, targetPath string, file archiveTransfer, usable uint64) (bool, error) {
	info, err := local.Lstat(file.relative)
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("%w %s: %w", errArchiveCandidate, file.relative, err)
	}
	if !info.Mode().IsRegular() || info.Size() != file.size {
		return false, fmt.Errorf("%w %s: 需要普通文件，预期 %d 字节，实际 %d 字节", errArchiveCandidate, file.relative, file.size, info.Size())
	}
	if uint64(file.size) > usable {
		return false, fmt.Errorf("%w %s: %w", errArchiveCandidate, file.relative, ErrArchiveSpace)
	}
	source, err := local.Open(file.relative)
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("%w %s: %w", errArchiveCandidate, file.relative, err)
	}
	opened, err := source.Stat()
	if err != nil {
		source.Close()
		return false, fmt.Errorf("%w %s: %w", errArchiveCandidate, file.relative, err)
	}
	if !os.SameFile(info, opened) || opened.Size() != file.size || !opened.ModTime().Equal(info.ModTime()) {
		source.Close()
		return false, nil
	}
	dest := filepath.ToSlash(file.relative)
	// Remote cleanup runs under the target scan mutex, never a writer lock.
	err = a.clearObsoleteCopy(ctx, target, targetPath, dest)
	if err != nil {
		source.Close()
		return false, err
	}
	var input io.ReadSeeker = source
	if a.transfer != nil {
		input = pacedSource{source, ctx, a.transfer}
	}
	digest, created, err := publishSACCopy(ctx, input, target, dest, file.size, "")
	source.Close()
	if err != nil {
		return false, err
	}
	if err := verifyVolume(ctx, a.reader, target, targetPath); err != nil {
		return false, err
	}
	lock := a.publishLock(file.hour)
	lock.Lock()
	committed, moveErr := a.recordArchiveMove(ctx, local, targetID, targetPath, file, dest, digest, info)
	// Keep late writers out until they can either see the retained local
	// file or restore the committed remote copy, never an intermediate state.
	if committed {
		defer lock.Unlock()
		return true, a.removeArchiveSource(ctx, local, file, info.ModTime().UnixNano())
	}
	lock.Unlock()
	if created != nil {
		discardErr := a.discardUnrecordedCopy(ctx, target, targetPath, dest, file.size, digest, created)
		return false, errors.Join(moveErr, discardErr)
	}
	return false, moveErr
}

// recordArchiveMove serializes with late writes for the same hour. Caller holds
// the publish lock. A false result with nil error means the local file changed
// or the index no longer permits this move.
func (a *Archive) recordArchiveMove(ctx context.Context, local *os.Root, targetID, targetPath string, file archiveTransfer, dest, digest string, info os.FileInfo) (bool, error) {
	current, err := local.Lstat(file.relative)
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if !os.SameFile(info, current) || current.Size() != file.size || !current.ModTime().Equal(info.ModTime()) {
		return false, nil
	}
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	result, err := tx.ExecContext(ctx, `INSERT INTO sac_archive_moves(file_id,project,base_relative,local_relative,
		hour,target_id,target_root,target_relative,size,source_mtime,digest)
		SELECT f.id,f.project,d.relative,f.relative,d.hour,?1,?2,?3,f.size,?4,?5
		FROM files f JOIN wave_direct_hours d ON d.project=f.project AND d.relative=?6
		WHERE f.id=?7 AND f.relative=?8 AND f.size=?9 AND f.received=?10 AND
			d.archive_relative=f.relative AND d.finalized=1 AND d.rename_to='' AND d.archived_storage=0
		ON CONFLICT(file_id) DO NOTHING`,
		targetID, targetPath, dest, info.ModTime().UnixNano(), digest, file.base, file.id, file.relative, file.size, file.received)
	if err != nil {
		return false, err
	}
	n, err := result.RowsAffected()
	if err != nil || n == 0 {
		return false, err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE wave_direct_hours SET archived_storage=1 WHERE project=? AND relative=?`, a.project, file.base); err != nil {
		return false, err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM sac_archive_cleanup WHERE target_root=? AND target_relative=?`, targetPath, dest); err != nil {
		return false, err
	}
	if err := tx.Commit(); err != nil {
		return false, err
	}
	return true, nil
}

// clearObsoleteCopy removes a stale archived file that was superseded by a
// late rewrite before a new copy is published under the same path.
func (a *Archive) clearObsoleteCopy(ctx context.Context, target *os.Root, targetPath, dest string) error {
	var size int64
	var digest string
	var active bool
	err := a.reader.QueryRowContext(ctx, `SELECT size,digest,
        EXISTS(SELECT 1 FROM sac_archive_moves WHERE target_root=?1 AND target_relative=?2)
        FROM sac_archive_cleanup WHERE target_root=?1 AND target_relative=?2`, targetPath, dest).Scan(&size, &digest, &active)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if !active {
		if err := verifyVolume(ctx, a.reader, target, targetPath); err != nil {
			return err
		}
		switch err := verifySACCopy(ctx, target, dest, size, digest); {
		case err == nil:
			if err := ctx.Err(); err != nil {
				return err
			}
			if err := target.Remove(dest); err != nil && !errors.Is(err, os.ErrNotExist) {
				return err
			}
			if err := syncStorageDir(target, path.Dir(dest)); err != nil {
				return err
			}
		case errors.Is(err, os.ErrNotExist):
		default:
			return fmt.Errorf("%w %s: 旧归档副本校验失败: %v", errArchiveCandidate, dest, err)
		}
	}
	_, err = a.db.ExecContext(ctx, `DELETE FROM sac_archive_cleanup WHERE target_root=? AND target_relative=? AND digest=?`, targetPath, dest, digest)
	return err
}

// discardUnrecordedCopy removes a verified copy when the move could not be
// recorded. An active move always wins, so a committed move is never deleted.
func (a *Archive) discardUnrecordedCopy(ctx context.Context, target *os.Root, targetPath, dest string, size int64, digest string, created os.FileInfo) error {
	var active bool
	if err := a.reader.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM sac_archive_moves WHERE target_root=? AND target_relative=?)`, targetPath, dest).Scan(&active); err != nil {
		return err
	}
	if active {
		return nil
	}
	if err := verifySACCopy(ctx, target, dest, size, digest); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return err
	}
	current, err := target.Lstat(dest)
	if errors.Is(err, os.ErrNotExist) || (err == nil && !os.SameFile(created, current)) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := target.Remove(dest); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	if err := syncStorageDir(target, path.Dir(dest)); err != nil {
		return err
	}
	_, err = a.db.ExecContext(ctx, `DELETE FROM sac_archive_cleanup WHERE target_root=? AND target_relative=? AND digest=?`, targetPath, dest, digest)
	return err
}

// retryObsoleteArchiveCleanup removes old remote copies that were replaced by
// late rewrites. A copy reused by a newer move is left alone.
func (a *Archive) retryObsoleteArchiveCleanup(ctx context.Context, target *os.Root, targetPath string) error {
	scan := a.scanFor(targetPath)
	after := scan.obsoleteAfter
	scan.obsoleteAfter = -1
	rows, err := a.reader.QueryContext(ctx, `SELECT rowid,target_relative FROM sac_archive_cleanup
        WHERE target_root=? AND rowid>? ORDER BY rowid LIMIT ?`, targetPath, after, archiveBatchSize)
	if err != nil {
		return err
	}
	type obsolete struct {
		rowID    int64
		relative string
	}
	var files []obsolete
	for rows.Next() {
		var file obsolete
		if err := rows.Scan(&file.rowID, &file.relative); err != nil {
			rows.Close()
			return err
		}
		files = append(files, file)
	}
	if err := errors.Join(rows.Err(), rows.Close()); err != nil {
		return err
	}
	var cleanupErr error
	for _, file := range files {
		if err := ctx.Err(); err != nil {
			return errors.Join(cleanupErr, err)
		}
		if err := a.clearObsoleteCopy(ctx, target, targetPath, file.relative); err != nil {
			cleanupErr = errors.Join(cleanupErr, err)
		}
	}
	if len(files) == archiveBatchSize {
		scan.obsoleteAfter = files[len(files)-1].rowID
	}
	return cleanupErr
}

func (a *Archive) removeArchiveSource(ctx context.Context, local *os.Root, file archiveTransfer, modified int64) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	info, err := local.Lstat(file.relative)
	switch {
	case errors.Is(err, os.ErrNotExist):
	case err != nil:
		return err
	case info.Mode().IsRegular() && info.Size() == file.size && info.ModTime().UnixNano() == modified:
		if err = local.Remove(file.relative); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
	default:
		// The local file changed after the move was recorded. Retain it.
		return nil
	}
	a.pruneLocalDirs(local, file)
	_, err = a.db.ExecContext(ctx, `UPDATE sac_archive_moves SET local_removed=1 WHERE file_id=?`, file.id)
	return err
}

// Caller holds the hour's publication lock. Cleanup is best effort and
// non-recursive: other stations, temporary files or sibling hours may remain.
func (a *Archive) pruneLocalDirs(local *os.Root, file archiveTransfer) {
	hour := time.Unix(file.hour, 0).In(sac.China).Format(hourDirLayout)
	if path.Dir(file.relative) != hour {
		return
	}
	day := path.Dir(hour)
	if info, err := local.Lstat(day); err != nil || !info.IsDir() {
		return
	}
	if info, err := local.Lstat(hour); err == nil {
		if !info.IsDir() || local.Remove(hour) != nil {
			return
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return
	}
	a.localDirsMu.Lock()
	defer a.localDirsMu.Unlock()
	_ = local.Remove(day)
}

func (a *Archive) retryArchiveCleanup(ctx context.Context, local, target *os.Root, id, root string) error {
	scan := a.scanFor(root)
	after := scan.localAfter
	scan.localAfter = -1
	rows, err := a.reader.QueryContext(ctx, `SELECT rowid,file_id,local_relative,hour,size,target_relative,digest,source_mtime
		FROM sac_archive_moves WHERE target_id=? AND target_root=? AND local_removed=0 AND rowid>? ORDER BY rowid LIMIT ?`, id, root, after, archiveBatchSize)
	if err != nil {
		return err
	}
	var files []retainedArchive
	for rows.Next() {
		var file retainedArchive
		if err := rows.Scan(&file.rowID, &file.id, &file.relative, &file.hour, &file.size, &file.remote, &file.digest, &file.modified); err != nil {
			rows.Close()
			return err
		}
		files = append(files, file)
	}
	if err := errors.Join(rows.Err(), rows.Close()); err != nil {
		return err
	}
	var cleanupErr error
	for _, file := range files {
		if err := ctx.Err(); err != nil {
			return errors.Join(cleanupErr, err)
		}
		if err := verifySACCopy(ctx, target, file.remote, file.size, file.digest); err != nil {
			cleanupErr = errors.Join(cleanupErr, err)
			continue
		}
		if err := verifyVolume(ctx, a.reader, target, root); err != nil {
			return err
		}
		lock := a.publishLock(file.hour)
		lock.Lock()
		var unchanged bool
		err := a.reader.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM sac_archive_moves
			WHERE rowid=? AND file_id=? AND target_root=? AND target_relative=? AND digest=? AND local_removed=0)`, file.rowID, file.id, root, file.remote, file.digest).Scan(&unchanged)
		if err == nil && unchanged {
			err = a.removeArchiveSource(ctx, local, file.archiveTransfer, file.modified)
		}
		lock.Unlock()
		if err != nil {
			cleanupErr = errors.Join(cleanupErr, err)
		}
	}
	if len(files) == archiveBatchSize {
		scan.localAfter = files[len(files)-1].rowID
	}
	return cleanupErr
}

func (a *Archive) restoreMovedTrace(ctx context.Context, local *os.Root, id, relative string) error {
	if _, err := local.Lstat(relative); !errors.Is(err, os.ErrNotExist) {
		return err
	}
	var file retainedArchive
	err := a.reader.QueryRowContext(ctx, `SELECT target_root,target_relative,digest,size FROM sac_archive_moves WHERE file_id=?`, id).
		Scan(&file.target, &file.remote, &file.digest, &file.size)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	source, err := OpenArchiveFile(ctx, a.db, file.target, file.remote)
	if err != nil {
		return err
	}
	defer source.Close()
	_, _, err = publishSACCopy(ctx, source, local, relative, file.size, file.digest)
	return err
}

type cancellableSACReader struct {
	ctx context.Context
	io.Reader
}

func (r cancellableSACReader) Read(data []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.Reader.Read(data)
}

func publishSACCopy(ctx context.Context, source io.ReadSeeker, target *os.Root, dest string, size int64, expected string) (string, os.FileInfo, error) {
	if err := ctx.Err(); err != nil {
		return "", nil, err
	}
	dir := path.Dir(dest)
	if err := target.MkdirAll(dir, 0750); err != nil {
		return "", nil, err
	}
	temp := path.Join(dir, ".sac-copy-"+rand.Text()+".tmp")
	digest, created, err := writeSACCopy(ctx, source, target, temp, size, expected)
	if err != nil {
		return "", nil, err
	}
	defer target.Remove(temp)
	if err := ctx.Err(); err != nil {
		return "", nil, err
	}
	// Linking the verified copy publishes it without replacing another archive.
	err = target.Link(temp, dest)
	if err != nil && !errors.Is(err, os.ErrExist) {
		// Some network filesystems cannot create hard links. Drop the temporary
		// copy first to keep peak space at one file, then create the name exclusively.
		if err := target.Remove(temp); err != nil {
			return "", nil, err
		}
		if _, err := source.Seek(0, io.SeekStart); err != nil {
			return "", nil, err
		}
		_, created, err = writeSACCopy(ctx, source, target, dest, size, digest)
	}
	if errors.Is(err, os.ErrExist) {
		created = nil // Identical destination belongs to its original creator.
		if err := verifySACCopy(ctx, target, dest, size, digest); err != nil {
			if ctx.Err() != nil {
				return "", nil, ctx.Err()
			}
			return "", nil, fmt.Errorf("%w，目标已有同名文件 %s: %w", errArchiveCandidate, dest, err)
		}
	} else if err != nil {
		return "", nil, err
	}
	return digest, created, syncStorageDir(target, dir)
}

func writeSACCopy(ctx context.Context, source io.Reader, target *os.Root, name string, size int64, expected string) (string, os.FileInfo, error) {
	out, err := target.OpenFile(name, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0640)
	if err != nil {
		return "", nil, err
	}
	hash := sha256.New()
	n, err := io.Copy(io.MultiWriter(out, hash), cancellableSACReader{ctx, source})
	digest := hex.EncodeToString(hash.Sum(nil))
	if err == nil && (n != size || (expected != "" && digest != expected)) {
		err = errors.New("SAC 文件大小或校验值不一致")
	}
	if err == nil {
		err = out.Sync()
	}
	var created os.FileInfo
	if err == nil {
		created, err = out.Stat()
	}
	if err = errors.Join(err, out.Close()); err == nil {
		err = verifySACCopy(ctx, target, name, size, digest)
	}
	if err != nil {
		return "", nil, errors.Join(err, target.Remove(name))
	}
	return digest, created, nil
}

func verifySACCopy(ctx context.Context, root *os.Root, relative string, size int64, digest string) error {
	file, err := root.Open(relative)
	if err != nil {
		return err
	}
	defer file.Close()
	hash := sha256.New()
	n, err := io.Copy(hash, cancellableSACReader{ctx, file})
	if err != nil {
		return err
	}
	if n != size || hex.EncodeToString(hash.Sum(nil)) != digest {
		return fmt.Errorf("SAC 文件校验失败：%s", relative)
	}
	return nil
}

func (c *Collector) ReconcileArchive(ctx context.Context, id, path string) error {
	a := c.archive
	if err := ensureDirectory(ctx, a.reader, path); err != nil {
		return err
	}
	root, err := os.OpenRoot(path)
	if err != nil {
		return err
	}
	defer root.Close()
	verify := func() error { return verifyVolume(ctx, a.reader, root, path) }
	if err := verify(); err != nil {
		return err
	}
	local, err := os.OpenRoot(a.storage)
	if err != nil {
		return err
	}
	defer local.Close()
	const page = 256
	var cursor int64
	for {
		rows, err := a.reader.QueryContext(ctx, `SELECT rowid,file_id,base_relative,local_relative,target_relative,hour,digest
  FROM sac_archive_moves WHERE target_id=? AND target_root=? AND project=? AND local_removed=1 AND rowid>? ORDER BY rowid LIMIT ?`, id, path, a.project, cursor, page)
		if err != nil {
			return err
		}
		var files []retainedArchive
		for rows.Next() {
			var f retainedArchive
			if err := rows.Scan(&cursor, &f.id, &f.base, &f.relative, &f.remote, &f.hour, &f.digest); err != nil {
				rows.Close()
				return err
			}
			files = append(files, f)
		}
		if err := errors.Join(rows.Err(), rows.Close()); err != nil {
			return err
		}
		var missing []retainedArchive
		for _, f := range files {
			if err := ctx.Err(); err != nil {
				return err
			}
			if _, err := root.Lstat(f.remote); errors.Is(err, os.ErrNotExist) {
				missing = append(missing, f)
			} else if err != nil {
				return err
			}
		}
		if len(missing) > 0 {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(time.Second):
			}
			if err := verify(); err != nil {
				return err
			}
			if err := a.forgetMissing(ctx, root, local, path, missing); err != nil {
				return err
			}
		}
		if len(files) < page {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(100 * time.Millisecond):
		}
	}
}

func (a *Archive) forgetMissing(ctx context.Context, root, local *os.Root, path string, files []retainedArchive) error {
	// Keep filesystem calls outside SQLite transactions and publication locks.
	// A concurrent late write invalidates the move in the same DB transaction.
	var confirmed []retainedArchive
	for _, f := range files {
		if err := ctx.Err(); err != nil {
			return err
		}
		if _, err := root.Lstat(f.remote); !errors.Is(err, os.ErrNotExist) {
			continue
		}
		if _, err := local.Lstat(f.relative); !errors.Is(err, os.ErrNotExist) {
			continue
		}
		confirmed = append(confirmed, f)
	}
	if len(confirmed) == 0 {
		return nil
	}
	if err := verifyVolume(ctx, a.reader, root, path); err != nil {
		return err
	}
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, f := range confirmed {
		res, err := tx.ExecContext(ctx, `DELETE FROM sac_archive_moves WHERE file_id=? AND target_root=? AND target_relative=? AND digest=? AND local_removed=1`, f.id, path, f.remote, f.digest)
		if err != nil {
			return err
		}
		n, err := res.RowsAffected()
		if err != nil {
			return err
		}
		if n == 0 {
			continue
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM files WHERE id=? AND project=? AND relative=? AND source='mqtt-direct'`, f.id, a.project, f.relative); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `UPDATE wave_direct_hours SET archived_storage=0 WHERE project=? AND relative=? AND archive_relative=? AND finalized=1`, a.project, f.base, f.relative); err != nil {
			return err
		}
	}
	return tx.Commit()
}
