package server

import (
	"context"
	"database/sql"
	"errors"
	"path/filepath"
	"testing"

	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func TestFileCatalogRebuildsAfterRestoringSQLiteBackup(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := wave.NewArchive(db, "survey", dir); err != nil {
		t.Fatal(err)
	}
	if err := initFileCatalogQueue(db); err != nil {
		t.Fatal(err)
	}
	catalog, err := openFileCatalog(filepath.Join(dir, "manager.db.bolt"))
	if err != nil {
		t.Fatal(err)
	}
	defer catalog.close()
	if err := catalog.seed(db); err != nil {
		t.Fatal(err)
	}
	s := &Server{db: db, catalog: catalog}
	ctx := context.Background()
	insert := func(id string) {
		t.Helper()
		if _, err := db.Exec(`INSERT INTO files VALUES(?,'survey','sac-file',?,?,'ST001','EHZ','2026-11-11T00:00:00Z',1,3600,14400,'digest',1)`,
			id, id+".sac", id+".sac"); err != nil {
			t.Fatal(err)
		}
	}
	insert("before")
	if err := s.syncFileCatalog(ctx); err != nil {
		t.Fatal(err)
	}
	if err := catalog.seed(db); err != nil {
		t.Fatal(err)
	}
	var pending int
	if err := db.QueryRow(`SELECT COUNT(*) FROM file_catalog_changes`).Scan(&pending); err != nil || pending != 0 {
		t.Fatalf("matching catalog was reseeded: pending=%d error=%v", pending, err)
	}
	backup := filepath.Join(dir, "backup.db")
	if _, err := db.Exec(`VACUUM INTO ?`, backup); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`DELETE FROM files WHERE id='before'`); err != nil {
		t.Fatal(err)
	}
	insert("after")
	if err := s.syncFileCatalog(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := catalog.get("after"); err != nil {
		t.Fatal(err)
	}

	restored, err := state.Open(backup, schema)
	if err != nil {
		t.Fatal(err)
	}
	defer restored.Close()
	if err := catalog.seed(restored); err != nil {
		t.Fatal(err)
	}
	s.db = restored
	if err := s.syncFileCatalog(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := catalog.get("after"); !errors.Is(err, sql.ErrNoRows) {
		t.Fatalf("post-backup file stayed in the catalog: %v", err)
	}
	if file, err := catalog.get("before"); err != nil || file.Name != "before.sac" {
		t.Fatalf("backup file was not restored: file=%+v error=%v", file, err)
	}
}
