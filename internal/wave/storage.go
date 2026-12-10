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
	"os"
	"path"
	"time"
)

// Keep the complete last hour that can still receive samples, plus time
// for work already queued at the edge of the late-data window.
func ArchiveCutoff(now time.Time, maxPast time.Duration) int64 {
	return now.Add(-maxPast).Add(-2 * time.Hour).UTC().Truncate(time.Hour).Unix()
}

const archiveBatchSize = 24

type archiveTransfer struct {
	id, base, relative   string
	hour, size, received int64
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

// ArchiveTo copies only closed hours beyond the late-data window. Each target
// runs independently and never holds a write transaction while using the NAS.
func (c *Collector) ArchiveTo(ctx context.Context, serverID, targetID, targetPath string, slot, count int, usable uint64) (int, error) {
	if c.BacklogBytes() >= backlogBusyBytes {
		return 0, nil
	}
	a := c.archive
	local, err := os.OpenRoot(a.storage)
	if err != nil {
		return 0, err
	}
	defer local.Close()
	target, err := os.OpenRoot(targetPath)
	if err != nil {
		return 0, err
	}
	defer target.Close()
	localInfo, err := local.Stat(".")
	if err != nil {
		return 0, err
	}
	targetInfo, err := target.Stat(".")
	if err != nil {
		return 0, err
	}
	if os.SameFile(localInfo, targetInfo) {
		return 0, errors.New("归档位置与本地缓冲指向同一目录")
	}
	if err := a.checkArchiveRoot(ctx, target, targetPath); err != nil {
		return 0, err
	}
	cleanupErr := a.retryArchiveCleanup(ctx, local, target, targetID, targetPath)
	rows, err := a.reader.QueryContext(ctx, `SELECT f.id,d.relative,f.relative,d.hour,f.size,f.received`+
		archiveCandidates+` AND d.rowid % ?3=?4 ORDER BY d.hour,d.rowid LIMIT ?5`,
		a.project, ArchiveCutoff(time.Now(), c.maxPast), count, slot, archiveBatchSize)
	if err != nil {
		return 0, err
	}
	var files []archiveTransfer
	for rows.Next() {
		var file archiveTransfer
		if err := rows.Scan(&file.id, &file.base, &file.relative, &file.hour, &file.size, &file.received); err != nil {
			rows.Close()
			return 0, err
		}
		files = append(files, file)
	}
	if err := errors.Join(rows.Err(), rows.Close()); err != nil {
		return 0, err
	}
	moved := 0
	for _, file := range files {
		if c.BacklogBytes() >= backlogBusyBytes {
			return moved, cleanupErr
		}
		if file.size <= 0 || uint64(file.size) > usable {
			return moved, errors.Join(cleanupErr, errors.New("归档位置可写空间不足"))
		}
		ok, err := a.archiveTrace(ctx, local, target, serverID, targetID, targetPath, file)
		if ok {
			moved++
			usable -= uint64(file.size)
		}
		if err != nil {
			if !ok {
				return moved, errors.Join(cleanupErr, err)
			}
			cleanupErr = errors.Join(cleanupErr, err)
		}
	}
	return moved, cleanupErr
}

func (a *Archive) checkArchiveRoot(ctx context.Context, target *os.Root, targetPath string) error {
	const markerPath = ".sac-archive-volume"
	var expected string
	err := a.reader.QueryRowContext(ctx, `SELECT marker FROM sac_archive_roots WHERE root=?`, targetPath).Scan(&expected)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	marker, readErr := target.ReadFile(markerPath)
	if err == nil {
		if readErr != nil || string(marker) != expected {
			return errors.New("归档位置标识不匹配，请检查原存储是否已挂载")
		}
		return nil
	}
	if errors.Is(readErr, os.ErrNotExist) {
		marker = []byte(rand.Text())
		file, err := target.OpenFile(markerPath, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0640)
		if err != nil {
			return err
		}
		_, err = file.Write(marker)
		if err == nil {
			err = file.Sync()
		}
		if err = errors.Join(err, file.Close()); err != nil {
			return err
		}
		if err := syncStorageDir(target, "."); err != nil {
			return err
		}
	} else if readErr != nil {
		return readErr
	}
	if len(marker) != len(rand.Text()) {
		return errors.New("归档位置标识无效")
	}
	_, err = a.db.ExecContext(ctx, `INSERT INTO sac_archive_roots(root,marker) VALUES(?,?)`, targetPath, string(marker))
	return err
}

func (a *Archive) archiveTrace(ctx context.Context, local, target *os.Root, serverID, targetID, targetPath string, file archiveTransfer) (bool, error) {
	source, err := local.Open(file.relative)
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	info, err := source.Stat()
	if err != nil {
		source.Close()
		return false, err
	}
	if !info.Mode().IsRegular() || info.Size() != file.size {
		source.Close()
		return false, nil
	}
	dir := path.Join("sac-archive", serverID, a.project, path.Dir(file.relative))
	dest, digest, err := publishSACCopy(ctx, source, target, dir, file.id, file.size, "", func(digest string) string {
		return file.id + "-" + digest + ".sac"
	})
	source.Close()
	if err != nil {
		return false, err
	}
	lock := a.publishLock(file.hour)
	lock.Lock()
	defer lock.Unlock()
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
	if err := tx.Commit(); err != nil {
		return false, err
	}
	return true, a.removeArchiveSource(ctx, local, file.id, file.relative, file.size, info.ModTime().UnixNano())
}

func (a *Archive) removeArchiveSource(ctx context.Context, local *os.Root, id, relative string, size, modified int64) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	info, err := local.Lstat(relative)
	switch {
	case errors.Is(err, os.ErrNotExist):
	case err != nil:
		return err
	case info.Mode().IsRegular() && info.Size() == size && info.ModTime().UnixNano() == modified:
		if err = local.Remove(relative); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
	default:
		// The local file changed after the move was recorded. Retain it.
		return nil
	}
	_, err = a.db.ExecContext(ctx, `UPDATE sac_archive_moves SET local_removed=1 WHERE file_id=?`, id)
	return err
}

func (a *Archive) retryArchiveCleanup(ctx context.Context, local, target *os.Root, id, root string) error {
	rows, err := a.reader.QueryContext(ctx, `SELECT file_id,local_relative,hour,size,target_relative,digest,source_mtime
		FROM sac_archive_moves WHERE target_id=? AND target_root=? AND local_removed=0 LIMIT ?`, id, root, archiveBatchSize)
	if err != nil {
		return err
	}
	var files []retainedArchive
	for rows.Next() {
		var file retainedArchive
		if err := rows.Scan(&file.id, &file.relative, &file.hour, &file.size, &file.remote, &file.digest, &file.modified); err != nil {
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
		if err := verifySACCopy(ctx, target, file.remote, file.size, file.digest); err != nil {
			cleanupErr = errors.Join(cleanupErr, err)
			continue
		}
		lock := a.publishLock(file.hour)
		lock.Lock()
		var unchanged bool
		err := a.reader.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM sac_archive_moves
			WHERE file_id=? AND target_relative=? AND local_removed=0)`, file.id, file.remote).Scan(&unchanged)
		if err == nil && unchanged {
			err = a.removeArchiveSource(ctx, local, file.id, file.relative, file.size, file.modified)
		}
		lock.Unlock()
		if err != nil {
			cleanupErr = errors.Join(cleanupErr, err)
		}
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
	target, err := os.OpenRoot(file.target)
	if err != nil {
		return err
	}
	defer target.Close()
	source, err := target.Open(file.remote)
	if err != nil {
		return err
	}
	defer source.Close()
	_, _, err = publishSACCopy(ctx, source, local, path.Dir(relative), id, file.size, file.digest, func(string) string {
		return path.Base(relative)
	})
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

func publishSACCopy(ctx context.Context, source io.Reader, target *os.Root, dir, id string, size int64, expected string, filename func(string) string) (string, string, error) {
	if err := ctx.Err(); err != nil {
		return "", "", err
	}
	if err := target.MkdirAll(dir, 0750); err != nil {
		return "", "", err
	}
	temp := path.Join(dir, ".sac-copy-"+id+".tmp")
	if err := target.Remove(temp); err != nil && !errors.Is(err, os.ErrNotExist) {
		return "", "", err
	}
	out, err := target.OpenFile(temp, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0640)
	if err != nil {
		return "", "", err
	}
	defer target.Remove(temp)
	hash := sha256.New()
	n, err := io.Copy(io.MultiWriter(out, hash), cancellableSACReader{ctx, source})
	digest := hex.EncodeToString(hash.Sum(nil))
	if err == nil && (n != size || (expected != "" && digest != expected)) {
		err = errors.New("SAC 文件大小或校验值不一致")
	}
	if err == nil {
		err = out.Sync()
	}
	if err := errors.Join(err, out.Close()); err != nil {
		return "", "", err
	}
	dest := path.Join(dir, filename(digest))
	if _, err := target.Lstat(dest); err == nil {
		if err := verifySACCopy(ctx, target, dest, size, digest); err != nil {
			return "", "", err
		}
		return dest, digest, syncStorageDir(target, dir)
	} else if !errors.Is(err, os.ErrNotExist) {
		return "", "", err
	}
	if err := verifySACCopy(ctx, target, temp, size, digest); err != nil {
		return "", "", err
	}
	if err := ctx.Err(); err != nil {
		return "", "", err
	}
	if err := target.Rename(temp, dest); err != nil {
		return "", "", err
	}
	return dest, digest, syncStorageDir(target, dir)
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
