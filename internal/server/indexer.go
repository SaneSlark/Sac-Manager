package server

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"io"
	"io/fs"
	"log"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"

	"sacmanager/internal/protocol"
	"sacmanager/internal/sac"
)

type watchedFile struct {
	size, modified int64
	station        string
	indexed        bool
}

const externalImportDir = "_import"

type fileWatch struct {
	relative       string
	size, modified int64
	station        string
	indexed        int
}

type fileWatchBatch struct {
	db      *sql.DB
	records []fileWatch
}

func (b *fileWatchBatch) add(ctx context.Context, relative string, size, modified int64, station string, indexed bool) error {
	indexedValue := 0
	if indexed {
		indexedValue = 1
	}
	b.records = append(b.records, fileWatch{
		relative: relative,
		size:     size,
		modified: modified,
		station:  station,
		indexed:  indexedValue,
	})
	if len(b.records) < 64 {
		return nil
	}
	return b.flush(ctx)
}

func (b *fileWatchBatch) flush(ctx context.Context) error {
	if len(b.records) == 0 {
		return nil
	}
	tx, err := b.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	stmt, err := tx.PrepareContext(ctx, `INSERT INTO sac_file_watch(relative,size,modified_ns,station,indexed) VALUES(?,?,?,?,?)
		ON CONFLICT(relative) DO UPDATE SET size=excluded.size,modified_ns=excluded.modified_ns,station=excluded.station,indexed=excluded.indexed`)
	if err != nil {
		return err
	}
	defer stmt.Close()
	for _, record := range b.records {
		if _, err := stmt.ExecContext(ctx, record.relative, record.size, record.modified, record.station, record.indexed); err != nil {
			return err
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	b.records = b.records[:0]
	return nil
}

func (s *Server) runFileIndexer(ctx context.Context) {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for {
		if err := s.indexStorage(ctx); err != nil && ctx.Err() == nil {
			log.Printf("SAC file index scan failed: %v", err)
		}
		select {
		case <-ticker.C:
		case <-ctx.Done():
			return
		}
	}
}

func (s *Server) indexStorage(ctx context.Context) error {
	root, err := os.OpenRoot(s.cfg.Storage)
	if err != nil {
		return err
	}
	defer root.Close()
	info, err := root.Lstat(externalImportDir)
	if errors.Is(err, os.ErrNotExist) {
		// The whole import directory may have been removed after it was
		// indexed; reconcile the old entries instead of leaving broken rows.
		return s.removeMissingExternalFiles(ctx, root)
	}
	if err != nil {
		return err
	}
	if !info.IsDir() {
		return errors.New("external SAC import path must be a directory: " + externalImportDir)
	}
	watchBatch := &fileWatchBatch{db: s.db}
	walkErr := walkImport(ctx, root, externalImportDir, func(relative string, entry fs.DirEntry) error {
		if entry.Type()&os.ModeSymlink != 0 || !strings.EqualFold(filepath.Ext(entry.Name()), ".sac") {
			return nil
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		if !info.Mode().IsRegular() {
			return nil
		}
		return s.indexSACFile(ctx, root, relative, info, watchBatch)
	})
	if err := errors.Join(walkErr, watchBatch.flush(ctx)); err != nil {
		return err
	}
	return s.removeMissingExternalFiles(ctx, root)
}

const importBatchSize = 128

func walkImport(ctx context.Context, root *os.Root, relative string, visit func(string, fs.DirEntry) error) error {
	dir, err := root.Open(relative)
	if err != nil {
		return err
	}
	defer dir.Close()
	for {
		if err := ctx.Err(); err != nil {
			return err
		}
		entries, readErr := dir.ReadDir(importBatchSize)
		for _, entry := range entries {
			if err := ctx.Err(); err != nil {
				return err
			}
			child := path.Join(relative, entry.Name())
			if entry.IsDir() {
				err = walkImport(ctx, root, child, visit)
			} else {
				err = visit(child, entry)
			}
			if err != nil {
				return err
			}
		}
		if errors.Is(readErr, io.EOF) {
			return nil
		}
		if readErr != nil {
			return readErr
		}
	}
}

func (s *Server) removeMissingExternalFiles(ctx context.Context, root *os.Root) error {
	after := externalImportDir + "/"
	for {
		rows, err := s.readDB().QueryContext(ctx, `SELECT relative FROM sac_file_watch WHERE relative>?1 AND relative<?2
			UNION SELECT relative FROM files WHERE source='sac-file' AND relative>?1 AND relative<?2
			ORDER BY relative LIMIT ?3`, after, externalImportDir+"0", importBatchSize)
		if err != nil {
			return err
		}
		candidates := make([]string, 0, importBatchSize)
		for rows.Next() {
			var relative string
			if err := rows.Scan(&relative); err != nil {
				rows.Close()
				return err
			}
			candidates = append(candidates, relative)
		}
		if err := errors.Join(rows.Err(), rows.Close()); err != nil {
			return err
		}
		if err := s.reconcileExternalBatch(ctx, root, candidates); err != nil {
			return err
		}
		if len(candidates) < importBatchSize {
			return nil
		}
		after = candidates[len(candidates)-1]
	}
}

func (s *Server) reconcileExternalBatch(ctx context.Context, root *os.Root, candidates []string) error {
	var missing []string
	for _, relative := range candidates {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if _, err := root.Stat(relative); errors.Is(err, os.ErrNotExist) {
			missing = append(missing, relative)
		} else if err != nil {
			return err
		}
	}
	if len(missing) == 0 {
		return nil
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, relative := range missing {
		if _, err = tx.ExecContext(ctx, `DELETE FROM files WHERE source='sac-file' AND relative=?`, relative); err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx, `DELETE FROM sac_file_watch WHERE relative=?`, relative); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *Server) indexSACFile(ctx context.Context, root *os.Root, relative string, info fs.FileInfo, watchBatch *fileWatchBatch) error {
	var publishing bool
	if err := s.readDB().QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM wave_cleanup WHERE relative=?)`, relative).Scan(&publishing); err != nil || publishing {
		return err
	}
	size, modified := info.Size(), info.ModTime().UnixNano()
	var previous watchedFile
	err := s.readDB().QueryRowContext(ctx, `SELECT size,modified_ns,station,indexed FROM sac_file_watch WHERE relative=?`, relative).
		Scan(&previous.size, &previous.modified, &previous.station, &previous.indexed)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	if errors.Is(err, sql.ErrNoRows) {
		var station string
		err = s.readDB().QueryRowContext(ctx, `SELECT station FROM files WHERE relative=? AND source='mqtt-direct' LIMIT 1`, relative).Scan(&station)
		if err == nil {
			return watchBatch.add(ctx, relative, size, modified, station, true)
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		return watchBatch.add(ctx, relative, size, modified, "", false)
	}
	if previous.size != size || previous.modified != modified {
		var station string
		err := s.readDB().QueryRowContext(ctx, `SELECT station FROM files WHERE relative=? AND source='mqtt-direct' LIMIT 1`, relative).Scan(&station)
		if err == nil {
			return watchBatch.add(ctx, relative, size, modified, station, true)
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		if _, err := s.db.ExecContext(ctx, `DELETE FROM files WHERE relative=? AND source='sac-file'`, relative); err != nil {
			return err
		}
		return watchBatch.add(ctx, relative, size, modified, "", false)
	}
	var indexedStation string
	if err := s.readDB().QueryRowContext(ctx, `SELECT station FROM files WHERE relative=? AND source='mqtt-direct' LIMIT 1`, relative).Scan(&indexedStation); err == nil {
		if previous.indexed {
			return nil
		}
		return watchBatch.add(ctx, relative, size, modified, indexedStation, true)
	} else if !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	if previous.indexed {
		if previous.station == "" {
			return nil
		}
		var needsProject bool
		if err := s.readDB().QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM project_stations p WHERE p.station=?
		 AND NOT EXISTS (SELECT 1 FROM project_numbers n WHERE n.project=p.project AND n.deleted=1) AND NOT EXISTS
		 (SELECT 1 FROM files f WHERE f.project=p.project AND f.source='sac-file' AND f.relative=?))`, previous.station, relative).Scan(&needsProject); err != nil {
			return err
		}
		if !needsProject {
			return nil
		}
	}

	header := sac.Header{Station: previous.station}
	if header.Station == "" {
		header, err = readSACHeader(root, relative, size)
		if err != nil {
			if saveErr := watchBatch.add(ctx, relative, size, modified, "", true); saveErr != nil {
				return errors.Join(err, saveErr)
			}
			log.Printf("SAC file ignored (%s): %v", relative, err)
			return nil
		}
	}
	projects, err := s.stationProjects(ctx, header.Station)
	if err != nil {
		return err
	}
	if len(projects) == 0 {
		if previous.station == header.Station {
			return nil
		}
		return watchBatch.add(ctx, relative, size, modified, header.Station, false)
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	header, digest, err := hashSACFile(ctx, root, relative, size, modified)
	if err != nil {
		return err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, project := range projects {
		id := protocol.FileID(project, "sac-file", relative, "")
		if _, err := tx.ExecContext(ctx, `INSERT INTO files(id,project,source,name,relative,station,channel,start,delta,points,size,sha,received)
			SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(
				SELECT 1 FROM project_numbers WHERE project=? AND deleted=1)
			ON CONFLICT(id) DO UPDATE SET
			name=excluded.name,relative=excluded.relative,station=excluded.station,channel=excluded.channel,start=excluded.start,
			delta=excluded.delta,points=excluded.points,size=excluded.size,sha=excluded.sha,received=excluded.received`,
			id, project, "sac-file", filepath.Base(relative), relative, header.Station, header.Channel,
			header.Start.UTC().Format(time.RFC3339Nano), header.Delta, header.Points, size, digest, time.Now().Unix(), project); err != nil {
			return err
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	return watchBatch.add(ctx, relative, size, modified, header.Station, true)
}

func (s *Server) stationProjects(ctx context.Context, station string) ([]string, error) {
	rows, err := s.readDB().QueryContext(ctx, `SELECT p.project FROM project_stations p
		LEFT JOIN project_numbers n ON n.project=p.project
		WHERE p.station=? AND COALESCE(n.deleted,0)=0 ORDER BY p.project`, station)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var projects []string
	for rows.Next() {
		var project string
		if err := rows.Scan(&project); err != nil {
			return nil, err
		}
		projects = append(projects, project)
	}
	return projects, rows.Err()
}

func readSACHeader(root *os.Root, relative string, size int64) (sac.Header, error) {
	file, err := root.Open(relative)
	if err != nil {
		return sac.Header{}, err
	}
	defer file.Close()
	return sac.ReadPrefix(file, size)
}

func hashSACFile(ctx context.Context, root *os.Root, relative string, size, modified int64) (sac.Header, string, error) {
	file, err := root.Open(relative)
	if err != nil {
		return sac.Header{}, "", err
	}
	defer file.Close()
	before, err := file.Stat()
	if err != nil {
		return sac.Header{}, "", err
	}
	if before.Size() != size || before.ModTime().UnixNano() != modified {
		return sac.Header{}, "", errors.New("SAC file changed during indexing")
	}
	header, err := sac.ReadPrefix(file, size)
	if err != nil {
		return sac.Header{}, "", err
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		return sac.Header{}, "", err
	}
	digest := sha256.New()
	if _, err := io.Copy(digest, contextReader{ctx: ctx, reader: file}); err != nil {
		return sac.Header{}, "", err
	}
	after, err := file.Stat()
	if err != nil {
		return sac.Header{}, "", err
	}
	if after.Size() != size || after.ModTime().UnixNano() != modified {
		return sac.Header{}, "", errors.New("SAC file changed during indexing")
	}
	return header, hex.EncodeToString(digest.Sum(nil)), nil
}

type contextReader struct {
	ctx    context.Context
	reader io.Reader
}

func (r contextReader) Read(buffer []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.reader.Read(buffer)
}
