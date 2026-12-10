package server

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/config"
	"sacmanager/internal/sac"
	"sacmanager/internal/state"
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
