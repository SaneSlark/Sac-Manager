package server

import (
	"bytes"
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	bolt "go.etcd.io/bbolt"
)

var (
	fileCatalogBucket        = []byte("files")
	fileCatalogTimeBucket    = []byte("time")
	fileCatalogProjectBucket = []byte("project-time")
	fileCatalogMetaBucket    = []byte("meta")
	fileCatalogGenerationKey = []byte("generation")
)

const catalogTimeLayout = "20060102150405.000000000"

type catalogFile struct {
	ID             string  `json:"id"`
	Project        string  `json:"project"`
	ProjectDeleted bool    `json:"project_deleted,omitempty"`
	Name           string  `json:"name"`
	Relative       string  `json:"-"`
	Station        string  `json:"station"`
	StationName    string  `json:"station_name"`
	Channel        string  `json:"channel"`
	Start          string  `json:"start"`
	Delta          float64 `json:"delta"`
	Points         int64   `json:"points"`
	Size           int64   `json:"size"`
	SHA            string  `json:"sha"`
	Received       int64   `json:"received"`
	Missing        int64   `json:"missing"`
}

type storedCatalogFile struct {
	File     catalogFile `json:"file"`
	Relative string      `json:"relative"`
}

type fileCatalog struct {
	db *bolt.DB
}

const fileCatalogQueueSchema = `
CREATE TABLE IF NOT EXISTS file_catalog_state(
	id INTEGER PRIMARY KEY CHECK(id=1),
	generation TEXT NOT NULL
);
INSERT OR IGNORE INTO file_catalog_state VALUES(1,'');
CREATE TABLE IF NOT EXISTS file_catalog_changes(
	sequence INTEGER PRIMARY KEY AUTOINCREMENT,
	file_id TEXT NOT NULL,
	deleted INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS file_catalog_changes_order ON file_catalog_changes(sequence);
CREATE TRIGGER IF NOT EXISTS files_catalog_insert AFTER INSERT ON files BEGIN
	INSERT INTO file_catalog_changes(file_id,deleted) VALUES(NEW.id,0);
END;
CREATE TRIGGER IF NOT EXISTS files_catalog_update AFTER UPDATE OF id,project,name,station,channel,start,delta,points,size,sha,received ON files BEGIN
	INSERT INTO file_catalog_changes(file_id,deleted) VALUES(NEW.id,0);
END;
CREATE TRIGGER IF NOT EXISTS files_catalog_path_update AFTER UPDATE OF relative ON files WHEN OLD.relative IS NOT NEW.relative BEGIN
	INSERT INTO file_catalog_changes(file_id,deleted) VALUES(NEW.id,0);
END;
CREATE TRIGGER IF NOT EXISTS files_catalog_delete AFTER DELETE ON files BEGIN
	INSERT INTO file_catalog_changes(file_id,deleted) VALUES(OLD.id,1);
END;
CREATE TRIGGER IF NOT EXISTS project_stations_catalog_insert AFTER INSERT ON project_stations BEGIN
	INSERT INTO file_catalog_changes(file_id,deleted)
	SELECT id,0 FROM files WHERE project=NEW.project AND station=NEW.station;
END;
CREATE TRIGGER IF NOT EXISTS project_stations_catalog_update AFTER UPDATE ON project_stations BEGIN
	INSERT INTO file_catalog_changes(file_id,deleted)
	SELECT id,0 FROM files WHERE project=OLD.project AND station=OLD.station;
	INSERT INTO file_catalog_changes(file_id,deleted)
	SELECT id,0 FROM files WHERE project=NEW.project AND station=NEW.station;
END;
CREATE TRIGGER IF NOT EXISTS project_stations_catalog_delete AFTER DELETE ON project_stations BEGIN
	INSERT INTO file_catalog_changes(file_id,deleted)
	SELECT id,0 FROM files WHERE project=OLD.project AND station=OLD.station;
END;`

func initFileCatalogQueue(db *sql.DB) error {
	_, err := db.Exec(fileCatalogQueueSchema)
	return err
}

func openFileCatalog(filename string) (*fileCatalog, error) {
	if err := os.MkdirAll(filepath.Dir(filename), 0750); err != nil {
		return nil, err
	}
	db, err := bolt.Open(filename, 0600, &bolt.Options{Timeout: time.Second})
	if err != nil {
		return nil, err
	}
	if err := db.Update(func(tx *bolt.Tx) error {
		for _, name := range [][]byte{fileCatalogBucket, fileCatalogTimeBucket, fileCatalogProjectBucket, fileCatalogMetaBucket} {
			if _, err := tx.CreateBucketIfNotExists(name); err != nil {
				return err
			}
		}
		return nil
	}); err != nil {
		db.Close()
		return nil, err
	}
	return &fileCatalog{db: db}, nil
}

func (c *fileCatalog) close() error {
	return c.db.Close()
}

func (c *fileCatalog) seed(db *sql.DB) error {
	var generation string
	if err := db.QueryRow(`SELECT generation FROM file_catalog_state WHERE id=1`).Scan(&generation); err != nil {
		return err
	}
	matching := false
	if err := c.db.View(func(tx *bolt.Tx) error {
		matching = generation != "" && bytes.Equal(tx.Bucket(fileCatalogMetaBucket).Get(fileCatalogGenerationKey), []byte(generation))
		return nil
	}); err != nil || matching {
		return err
	}
	// The catalog is derived. Rebuild its queue from the current SQLite snapshot.
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	generation = rand.Text()
	if _, err := tx.Exec(`DELETE FROM file_catalog_changes; INSERT INTO file_catalog_changes(file_id,deleted) SELECT id,0 FROM files`); err != nil {
		return err
	}
	if _, err := tx.Exec(`UPDATE file_catalog_state SET generation=? WHERE id=1`, generation); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	return c.db.Update(func(tx *bolt.Tx) error {
		for _, name := range [][]byte{fileCatalogBucket, fileCatalogTimeBucket, fileCatalogProjectBucket} {
			if err := tx.DeleteBucket(name); err != nil {
				return err
			}
			if _, err := tx.CreateBucket(name); err != nil {
				return err
			}
		}
		return tx.Bucket(fileCatalogMetaBucket).Put(fileCatalogGenerationKey, []byte(generation))
	})
}

func catalogTimeKey(start, id string) ([]byte, error) {
	instant, err := time.Parse(time.RFC3339Nano, start)
	if err != nil {
		return nil, fmt.Errorf("invalid SAC start time %q: %w", start, err)
	}
	return []byte(instant.UTC().Format(catalogTimeLayout) + "\x00" + id), nil
}

func catalogProjectTimeKey(project, start, id string) ([]byte, error) {
	key, err := catalogTimeKey(start, id)
	if err != nil {
		return nil, err
	}
	return append(append([]byte(project), 0), key...), nil
}

func (c *fileCatalog) apply(upserts []catalogFile, deletes []string, generation string) error {
	return c.db.Update(func(tx *bolt.Tx) error {
		files := tx.Bucket(fileCatalogBucket)
		times := tx.Bucket(fileCatalogTimeBucket)
		projects := tx.Bucket(fileCatalogProjectBucket)
		for _, id := range deletes {
			raw := files.Get([]byte(id))
			if raw == nil {
				continue
			}
			var old storedCatalogFile
			if err := json.Unmarshal(raw, &old); err != nil {
				return err
			}
			timeKey, err := catalogTimeKey(old.File.Start, old.File.ID)
			if err != nil {
				return err
			}
			projectKey, err := catalogProjectTimeKey(old.File.Project, old.File.Start, old.File.ID)
			if err != nil {
				return err
			}
			if err := times.Delete(timeKey); err != nil {
				return err
			}
			if err := projects.Delete(projectKey); err != nil {
				return err
			}
			if err := files.Delete([]byte(id)); err != nil {
				return err
			}
		}
		for _, file := range upserts {
			if raw := files.Get([]byte(file.ID)); raw != nil {
				var old storedCatalogFile
				if err := json.Unmarshal(raw, &old); err != nil {
					return err
				}
				oldTime, err := catalogTimeKey(old.File.Start, old.File.ID)
				if err != nil {
					return err
				}
				oldProjectTime, err := catalogProjectTimeKey(old.File.Project, old.File.Start, old.File.ID)
				if err != nil {
					return err
				}
				if err := times.Delete(oldTime); err != nil {
					return err
				}
				if err := projects.Delete(oldProjectTime); err != nil {
					return err
				}
			}
			raw, err := json.Marshal(storedCatalogFile{File: file, Relative: file.Relative})
			if err != nil {
				return err
			}
			timeKey, err := catalogTimeKey(file.Start, file.ID)
			if err != nil {
				return err
			}
			projectKey, err := catalogProjectTimeKey(file.Project, file.Start, file.ID)
			if err != nil {
				return err
			}
			if err := files.Put([]byte(file.ID), raw); err != nil {
				return err
			}
			if err := times.Put(timeKey, []byte(file.ID)); err != nil {
				return err
			}
			if err := projects.Put(projectKey, []byte(file.ID)); err != nil {
				return err
			}
		}
		return tx.Bucket(fileCatalogMetaBucket).Put(fileCatalogGenerationKey, []byte(generation))
	})
}

func (c *fileCatalog) get(id string) (catalogFile, error) {
	var file catalogFile
	err := c.db.View(func(tx *bolt.Tx) error {
		raw := tx.Bucket(fileCatalogBucket).Get([]byte(id))
		if raw == nil {
			return sql.ErrNoRows
		}
		var stored storedCatalogFile
		if err := json.Unmarshal(raw, &stored); err != nil {
			return err
		}
		file = stored.File
		file.Relative = stored.Relative
		return nil
	})
	return file, err
}

func (c *fileCatalog) list(ctx context.Context, from, to time.Time, hour int, project, keyword string, after time.Time, afterID string, offset, limit int, countTotal bool, order *fileOrdering) ([]catalogFile, int, error) {
	var items []catalogFile
	total := 0
	type timeRange struct{ start, end time.Time }
	ranges := []timeRange{{from, to}}
	if hour >= 0 {
		ranges = nil
		for day := to.AddDate(0, 0, -1); !day.Before(from); day = day.AddDate(0, 0, -1) {
			start := day.Add(time.Duration(hour) * time.Hour)
			ranges = append(ranges, timeRange{start, start.Add(time.Hour)})
		}
	}
	keyword = strings.ToLower(keyword)
	err := c.db.View(func(tx *bolt.Tx) error {
		index := tx.Bucket(fileCatalogTimeBucket)
		prefix := ""
		if project != "" {
			index = tx.Bucket(fileCatalogProjectBucket)
			prefix = project + "\x00"
		}
		files := tx.Bucket(fileCatalogBucket)
		var ranked rankedFiles
		if order != nil {
			ranked.fileOrdering = *order
		}
		readFile := func(id []byte) (catalogFile, error) {
			raw := files.Get(id)
			if raw == nil {
				return catalogFile{}, fmt.Errorf("SAC catalog index references missing file %q", id)
			}
			var stored storedCatalogFile
			if err := json.Unmarshal(raw, &stored); err != nil {
				return catalogFile{}, err
			}
			stored.File.Relative = stored.Relative
			return stored.File, nil
		}
		cursor := index.Cursor()
		afterKey := ""
		if !after.IsZero() {
			afterKey = prefix + after.UTC().Format(catalogTimeLayout) + "\x00" + afterID
		}
		for _, window := range ranges {
			if err := ctx.Err(); err != nil {
				return err
			}
			startKey := prefix + window.start.UTC().Format(catalogTimeLayout) + "\x00"
			endKey := prefix + window.end.UTC().Format(catalogTimeLayout) + "\x00"
			if !countTotal && afterKey != "" {
				if after.Before(window.start) {
					continue
				}
				if after.Before(window.end) {
					endKey = afterKey
				}
			}
			key, value := cursor.Seek([]byte(endKey))
			if key == nil {
				key, value = cursor.Last()
			} else {
				key, value = cursor.Prev()
			}
			for ; key != nil && string(key) >= startKey; key, value = cursor.Prev() {
				if err := ctx.Err(); err != nil {
					return err
				}
				includeInPage := total >= offset && len(items) < limit && (afterKey == "" || string(key) < afterKey)
				// The index already scopes the date, hour, and project.
				if order == nil && !includeInPage && keyword == "" {
					total++
					continue
				}
				if len(value) == 0 {
					return errors.New("SAC catalog contains an empty file ID")
				}
				if order != nil && keyword == "" {
					field := order.base
					pinned := order.pinned[string(value)]
					if pinned {
						field = order.selected
					}
					if field.Key == "start" {
						total++
						// The index already visits unselected files newest first.
						if pinned || !field.Descending || ranked.Len() < offset+limit {
							ranked.add(order.rank(key, value, nil), offset+limit)
						}
						continue
					}
				}
				file, err := readFile(value)
				if err != nil {
					return err
				}
				if keyword == "" || strings.Contains(strings.ToLower(file.Name), keyword) || strings.Contains(strings.ToLower(file.Station), keyword) {
					total++
					if order != nil {
						ranked.add(order.rank(key, value, &file), offset+limit)
						continue
					}
					if !includeInPage {
						continue
					}
					items = append(items, file)
					if !countTotal && len(items) >= limit {
						return nil
					}
				}
			}
		}
		for _, row := range ranked.page(offset) {
			file, err := readFile(row.id)
			if err != nil {
				return err
			}
			items = append(items, file)
		}
		return nil
	})
	return items, total, err
}

func missingPoints(name string) int64 {
	base := strings.TrimSuffix(filepath.Base(name), filepath.Ext(name))
	parts := strings.Split(base, "_")
	if len(parts) < 6 || !strings.HasSuffix(parts[len(parts)-3], "Hz") {
		return -1
	}
	missing, err := strconv.ParseInt(parts[len(parts)-1], 10, 64)
	if err != nil || missing < 0 {
		return -1
	}
	return missing
}

func (s *Server) runFileCatalog(ctx context.Context) {
	timer := time.NewTimer(0)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
			busy, err := s.applyCatalogBatch(ctx)
			if err != nil && ctx.Err() == nil {
				log.Printf("SAC metadata catalog update failed: %v", err)
			}
			if busy && err == nil {
				timer.Reset(250 * time.Millisecond)
			} else {
				timer.Reset(5 * time.Second)
			}
		}
	}
}

func (s *Server) syncFileCatalog(ctx context.Context) error {
	_, err := s.applyCatalogBatch(ctx)
	return err
}

func (s *Server) applyCatalogBatch(ctx context.Context) (bool, error) {
	rows, err := s.readDB().QueryContext(ctx, `SELECT sequence,file_id FROM file_catalog_changes ORDER BY sequence LIMIT 256`)
	if err != nil {
		return false, err
	}
	ids := make(map[string]struct{}, 256)
	var lastSequence int64
	for rows.Next() {
		var id string
		if err := rows.Scan(&lastSequence, &id); err != nil {
			rows.Close()
			return false, err
		}
		ids[id] = struct{}{}
	}
	if err := errors.Join(rows.Err(), rows.Close()); err != nil {
		return false, err
	}
	if len(ids) == 0 {
		return false, nil
	}

	var upserts []catalogFile
	var deletes []string
	// Queue rows can outlive a later update or recreation of the same file ID.
	for id := range ids {
		var file catalogFile
		var missing sql.NullInt64
		err := s.readDB().QueryRowContext(ctx, `SELECT f.id,f.project,f.name,f.relative,f.station,COALESCE(p.name,''),f.channel,f.start,f.delta,f.points,f.size,f.sha,f.received,
			(SELECT w.missing FROM wave_hours w WHERE w.project=f.project AND w.relative=f.relative AND f.source='mqtt-direct' LIMIT 1)
			FROM files f LEFT JOIN project_stations p ON p.project=f.project AND p.station=f.station WHERE f.id=?`, id).
			Scan(&file.ID, &file.Project, &file.Name, &file.Relative, &file.Station, &file.StationName, &file.Channel, &file.Start, &file.Delta, &file.Points, &file.Size, &file.SHA, &file.Received, &missing)
		if errors.Is(err, sql.ErrNoRows) {
			deletes = append(deletes, id)
		} else if err != nil {
			return false, err
		} else {
			if missing.Valid {
				file.Missing = missing.Int64
			} else {
				file.Missing = missingPoints(file.Name)
			}
			upserts = append(upserts, file)
		}
	}
	// Checkpoint each applied batch in both stores. A crash between commits
	// leaves a mismatch, so startup rebuilds using the authoritative SQLite rows.
	generation := rand.Text()
	if err := s.catalog.apply(upserts, deletes, generation); err != nil {
		return false, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `DELETE FROM file_catalog_changes WHERE sequence<=?`, lastSequence); err != nil {
		return false, err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE file_catalog_state SET generation=? WHERE id=1`, generation); err != nil {
		return false, err
	}
	return true, tx.Commit()
}
