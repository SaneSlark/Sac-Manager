package wave

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"sacmanager/internal/state"
)

func TestReconcileRemovedClosedSACFiles(t *testing.T) {
	dir := t.TempDir()
	storage := filepath.Join(dir, "storage")
	if err := os.Mkdir(storage, 0700); err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(storage)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	db, err := state.Open(filepath.Join(dir, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	archive, err := NewArchive(db, "field", storage)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 9, 1, 30, 0, 0, time.UTC)
	current := now.Truncate(time.Hour).Unix()
	previous := current - 3600
	seed := func(id, project, relative string, hour int64, finalized bool, renameTo string) {
		t.Helper()
		base := strings.TrimSuffix(relative, "_0.sac") + ".sac"
		if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized,archive_relative,rename_to)
			VALUES(?,?,'AA/0:1','EHZ',1000,'AA','0',?,?,?,?)`, project, hour, base, finalized, relative, renameTo); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO files(id,project,source,relative) VALUES(?,?,'mqtt-direct',?)`, id, project, relative); err != nil {
			t.Fatal(err)
		}
	}
	seed("deleted", "field", "2026-12-09/08/deleted_0.sac", previous, true, "")
	seed("live", "field", "2026-12-09/09/live_0.sac", current, false, "")
	seed("renaming", "field", "2026-12-09/08/renaming_0.sac", previous, true, "2026-12-09/08/renaming_1.sac")
	seed("late", "field", "2026-12-09/08/late_0.sac", previous, true, "")
	seed("restored", "field", "2026-12-09/08/restored_0.sac", previous, true, "")
	seed("other", "another", "2026-12-09/08/deleted_0.sac", previous, true, "")
	ctx := context.Background()
	if _, err := archive.reconcileDirectFiles(ctx, root, now); err != nil {
		t.Fatal(err)
	}
	if len(archive.reconcileMissing) != 3 {
		t.Fatalf("want three missing candidates on the first check, got %d", len(archive.reconcileMissing))
	}
	if _, err := db.Exec(`UPDATE wave_direct_hours SET finalized=0 WHERE relative='2026-12-09/08/late.sac'`); err != nil {
		t.Fatal(err)
	}
	if err := root.MkdirAll("2026-12-09/08", 0700); err != nil {
		t.Fatal(err)
	}
	if err := root.WriteFile("2026-12-09/08/restored_0.sac", []byte("restored"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := archive.reconcileDirectFiles(ctx, root, now.Add(2*time.Second)); err != nil {
		t.Fatal(err)
	}
	var indexed, hours int
	if err := db.QueryRow(`SELECT (SELECT COUNT(*) FROM files),(SELECT COUNT(*) FROM wave_direct_hours)`).Scan(&indexed, &hours); err != nil || indexed != 5 || hours != 6 {
		t.Fatalf("files=%d hours=%d error=%v", indexed, hours, err)
	}
	var deleted int
	if err := db.QueryRow(`SELECT COUNT(*) FROM files WHERE id='deleted'`).Scan(&deleted); err != nil || deleted != 0 {
		t.Fatalf("deleted trace still listed: %d, error=%v", deleted, err)
	}
}
