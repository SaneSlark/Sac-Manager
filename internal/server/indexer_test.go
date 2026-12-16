package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/config"
	"sacmanager/internal/sac"
	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func TestFileIndexerIndexesAfterStationIsRegisteredAndUpdatesChanges(t *testing.T) {
	dir := t.TempDir()
	storage := filepath.Join(dir, "storage")
	filePath := filepath.Join(storage, externalImportDir, "2026-01-01", "00", "trace.sac")
	if err := os.MkdirAll(filepath.Dir(filePath), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := writeIndexerTestSAC(filePath, 1); err != nil {
		t.Fatal(err)
	}
	if err := writeIndexerTestSAC(filepath.Join(storage, "outside-import.sac"), 7); err != nil {
		t.Fatal(err)
	}
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(`INSERT INTO projects(id,name) VALUES('field','Field')`); err != nil {
		t.Fatal(err)
	}
	indexer := &Server{cfg: config.Server{Storage: storage}, db: db}

	if err := indexer.indexStorage(context.Background()); err != nil {
		t.Fatal(err)
	}
	if err := indexer.indexStorage(context.Background()); err != nil {
		t.Fatal(err)
	}
	var indexed int
	if err := db.QueryRow(`SELECT COUNT(*) FROM files WHERE source='sac-file'`).Scan(&indexed); err != nil {
		t.Fatal(err)
	}
	if indexed != 0 {
		t.Fatalf("unregistered station file was indexed: %d", indexed)
	}
	if _, err := db.Exec(`INSERT INTO project_stations(project,station,name) VALUES('field','ST001','North Ridge')`); err != nil {
		t.Fatal(err)
	}
	if err := indexer.indexStorage(context.Background()); err != nil {
		t.Fatal(err)
	}
	var digest string
	if err := db.QueryRow(`SELECT sha FROM files WHERE source='sac-file'`).Scan(&digest); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRow(`SELECT COUNT(*) FROM sac_file_watch WHERE relative='outside-import.sac'`).Scan(&indexed); err != nil || indexed != 0 {
		t.Fatalf("file outside import was scanned: count=%d, err=%v", indexed, err)
	}

	info, err := os.Stat(filePath)
	if err != nil {
		t.Fatal(err)
	}
	if err := writeIndexerTestSAC(filePath, 2); err != nil {
		t.Fatal(err)
	}
	modified := info.ModTime().Add(5 * time.Second)
	if err := os.Chtimes(filePath, modified, modified); err != nil {
		t.Fatal(err)
	}
	if err := indexer.indexStorage(context.Background()); err != nil {
		t.Fatal(err)
	}
	if err := indexer.indexStorage(context.Background()); err != nil {
		t.Fatal(err)
	}
	var updatedDigest string
	if err := db.QueryRow(`SELECT sha FROM files WHERE source='sac-file'`).Scan(&updatedDigest); err != nil {
		t.Fatal(err)
	}
	if digest == updatedDigest {
		t.Fatal("modified SAC file was not reindexed")
	}

	if _, err := db.Exec(`UPDATE files SET received=1 WHERE source='sac-file'`); err != nil {
		t.Fatal(err)
	}
	if err := indexer.indexStorage(context.Background()); err != nil {
		t.Fatal(err)
	}
	var received int64
	if err := db.QueryRow(`SELECT received FROM files WHERE source='sac-file'`).Scan(&received); err != nil {
		t.Fatal(err)
	}
	if received != 1 {
		t.Fatalf("unchanged SAC file was reindexed; received=%d", received)
	}
}

func writeIndexerTestSAC(path string, value float32) error {
	file, err := os.Create(path)
	if err != nil {
		return err
	}
	samples := make([]float32, 3600)
	for index := range samples {
		samples[index] = value
	}
	err = sac.WriteGrid(file, sac.Grid{
		Station: "ST001",
		Channel: "EHZ",
		Hour:    time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC),
		Rate:    1,
		Samples: samples,
	})
	return errors.Join(err, file.Close())
}

func TestFileIndexerReconcilesRemovedFilesAndAddedProjects(t *testing.T) {
	for _, scenario := range []string{"file removed", "second project added", "import directory removed"} {
		t.Run(scenario, func(t *testing.T) {
			dir := t.TempDir()
			storage := filepath.Join(dir, "storage")
			if err := os.MkdirAll(filepath.Join(storage, externalImportDir), 0700); err != nil {
				t.Fatal(err)
			}
			path := filepath.Join(storage, externalImportDir, "trace.sac")
			if err := writeIndexerTestSAC(path, 1); err != nil {
				t.Fatal(err)
			}
			db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
			if err != nil {
				t.Fatal(err)
			}
			defer db.Close()
			if _, err = db.Exec("INSERT INTO projects VALUES('field','Field'),('other','Other'); INSERT INTO project_stations VALUES('field','ST001','First')"); err != nil {
				t.Fatal(err)
			}
			s := &Server{cfg: config.Server{Storage: storage}, db: db}
			ctx := context.Background()
			for i := 0; i < 3; i++ {
				if err = s.indexStorage(ctx); err != nil {
					t.Fatal(err)
				}
			}
			want := 0
			switch scenario {
			case "file removed":
				if err = os.Remove(path); err != nil {
					t.Fatal(err)
				}
			case "import directory removed":
				if err = os.RemoveAll(filepath.Join(storage, externalImportDir)); err != nil {
					t.Fatal(err)
				}
			default:
				if _, err = db.Exec("INSERT INTO project_stations VALUES('other','ST001','Second')"); err != nil {
					t.Fatal(err)
				}
				want = 2
			}
			for i := 0; i < 3; i++ {
				if err = s.indexStorage(ctx); err != nil {
					t.Fatal(err)
				}
			}
			var actual int
			if err = db.QueryRow("SELECT COUNT(*) FROM files WHERE source='sac-file'").Scan(&actual); err != nil {
				t.Fatal(err)
			}
			if actual != want {
				t.Fatalf("files index count=%d, want %d", actual, want)
			}
		})
	}
}

func TestRemovedDirectSACDisappearsFromWebCatalogAndTotals(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	if err := initFileCatalogQueue(db); err != nil {
		t.Fatal(err)
	}
	catalog, err := openFileCatalog(filepath.Join(dir, "files.bolt"))
	if err != nil {
		t.Fatal(err)
	}
	defer catalog.close()
	collector, err := wave.NewCollector(db, "field", dir, "collector", "", nil, 24*time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	s := &Server{cfg: config.Server{Direct: &config.Direct{Project: "field"}}, db: db, catalog: catalog}
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	hour := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	const base = "closed/trace.sac"
	const archived = "closed/trace_0.sac"
	if err := os.Mkdir(filepath.Join(dir, "closed"), 0700); err != nil {
		t.Fatal(err)
	}
	filePath := filepath.Join(dir, filepath.FromSlash(archived))
	if err := os.WriteFile(filePath, []byte("test fixture"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized,archive_relative)
		VALUES('field',?,'AA/0:1','EHZ',1,'AA','0',?,1,?)`, hour.Unix(), base, archived); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO files(id,project,source,name,relative,station,channel,start,delta,points,size,sha,received)
		VALUES('file','field','mqtt-direct','trace_0.sac',?,'1','EHZ',?,1,3600,12,'',?)`, archived, hour.Format(time.RFC3339), hour.Unix()); err != nil {
		t.Fatal(err)
	}
	if err := s.syncFileCatalog(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := catalog.get("file"); err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(filePath); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() { done <- collector.Run(ctx) }()
	defer func() {
		cancel()
		if err := <-done; err != nil {
			t.Error(err)
		}
	}()
	for {
		if err := s.syncFileCatalog(ctx); err != nil {
			t.Fatal(err)
		}
		if _, err := catalog.get("file"); errors.Is(err, sql.ErrNoRows) {
			break
		} else if err != nil {
			t.Fatal(err)
		}
		select {
		case <-ctx.Done():
			t.Fatal("removed SAC remained in the Web catalog")
		case <-time.After(50 * time.Millisecond):
		}
	}
	metrics, err := s.readOverview(ctx)
	if err != nil || metrics.files != 0 {
		t.Fatalf("deleted SAC remained in overview: %#v, error=%v", metrics, err)
	}
}

func TestFileIndexerScansAndReconcilesMultipleBatches(t *testing.T) {
	dir := t.TempDir()
	storage := filepath.Join(dir, "storage")
	imports := filepath.Join(storage, externalImportDir)
	if err := os.MkdirAll(imports, 0700); err != nil {
		t.Fatal(err)
	}
	for i := range importBatchSize + 3 {
		if err := os.WriteFile(filepath.Join(imports, fmt.Sprintf("keep-%04d.sac", i)), nil, 0600); err != nil {
			t.Fatal(err)
		}
	}
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(`WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<?)
		INSERT INTO sac_file_watch(relative,size,modified_ns) SELECT printf('_import/gone-%04d.sac',i),0,0 FROM seq`, importBatchSize+3); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO files(id,source,relative) VALUES('gone','sac-file','_import/gone-z.sac')`); err != nil {
		t.Fatal(err)
	}
	s := &Server{cfg: config.Server{Storage: storage}, db: db}
	if err := s.indexStorage(context.Background()); err != nil {
		t.Fatal(err)
	}
	for query, want := range map[string]int{
		`SELECT COUNT(*) FROM files`:                                               0,
		`SELECT COUNT(*) FROM sac_file_watch`:                                      importBatchSize + 3,
		`SELECT COUNT(*) FROM sac_file_watch WHERE relative LIKE '_import/gone-%'`: 0,
	} {
		var count int
		if err := db.QueryRow(query).Scan(&count); err != nil || count != want {
			t.Fatalf("%s: count=%d, want %d, error=%v", query, count, want, err)
		}
	}
}
