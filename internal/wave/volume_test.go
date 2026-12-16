package wave

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sacmanager/internal/state"
)

func TestArchiveVolumeMigration(t *testing.T) {
	ctx := t.Context()
	local := t.TempDir()
	db, err := state.Open(filepath.Join(local, "test.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	c, err := NewCollector(db, "field", local, "collector", "", nil, time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	parent := t.TempDir()
	target := filepath.Join(parent, "SAC", "data")
	if c.PrepareArchive(ctx, target) == nil {
		t.Fatal("unverified missing path accepted")
	}
	if err := os.MkdirAll(target, 0750); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec("INSERT INTO sac_archive_roots VALUES(?,?)", target, "known"); err != nil {
		t.Fatal(err)
	}
	var mismatch *VolumeMismatch
	if err := c.PrepareArchive(ctx, target); !errors.As(err, &mismatch) {
		t.Fatal("lost legacy marker accepted", err)
	}
	marker := filepath.Join(target, legacyMarker)
	if err := os.WriteFile(marker, []byte("wrong"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := c.PrepareArchive(ctx, target); !errors.As(err, &mismatch) {
		t.Fatal("other legacy marker accepted", err)
	}
	if err := os.WriteFile(marker, []byte("known"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := c.PrepareArchive(ctx, target); err != nil {
		t.Fatal(err)
	}
	expected, err := recordedVolume(ctx, db, target)
	if err != nil || expected == "" {
		t.Fatal(err)
	}
	if _, err := os.Stat(marker); !os.IsNotExist(err) {
		t.Fatal("legacy marker remained")
	}
	if err := os.Remove(target); err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(filepath.Dir(target)); err != nil {
		t.Fatal(err)
	}
	if err := c.PrepareArchive(ctx, target); err != nil {
		t.Fatal("failed to recreate on original device", err)
	}
	if entries, err := os.ReadDir(target); err != nil || len(entries) != 0 {
		t.Fatal(entries, err)
	}
	if _, err := db.Exec("UPDATE sac_archive_volumes SET identity='other'"); err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(target); err != nil {
		t.Fatal(err)
	}
	if err := c.PrepareArchive(ctx, target); err == nil {
		t.Fatal("recreated on wrong device")
	}
	if _, err := os.Stat(target); !os.IsNotExist(err) {
		t.Fatal(err)
	}
	if err := os.Mkdir(target, 0750); err != nil {
		t.Fatal(err)
	}
	if err := c.PrepareArchive(ctx, target); !errors.As(err, &mismatch) {
		t.Fatal(err)
	}
	if err := ConfirmArchiveVolume(ctx, db, target, "wrong"); err == nil {
		t.Fatal("stale token accepted")
	}
	if err := ConfirmArchiveVolume(ctx, db, target, mismatch.Token); err != nil {
		t.Fatal(err)
	}
	if id, err := recordedVolume(ctx, db, target); err != nil || id != expected {
		t.Fatal(id, err)
	}
	retired := t.TempDir()
	if err := os.WriteFile(filepath.Join(retired, "test.sac"), []byte("sample"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := OpenArchiveFile(ctx, db, retired, "test.sac"); err == nil {
		t.Fatal("unregistered read accepted")
	}
	if _, err := db.Exec("INSERT INTO sac_archive_roots VALUES(?,?)", retired, "known"); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(retired, legacyMarker), []byte("known"), 0600); err != nil {
		t.Fatal(err)
	}
	file, err := OpenArchiveFile(ctx, db, retired, "test.sac")
	if err != nil {
		t.Fatal(err)
	}
	file.Close()
	if _, err := recordedVolume(ctx, db, retired); err != nil {
		t.Fatal(err)
	}
}

func TestLinuxArchiveMountIdentity(t *testing.T) {
	const mounts = `1 0 8:2 / / rw - ext4 /dev/sda2 rw
2 1 0:23 / /data\040nas rw shared:1 - nfs4 server:/waves rw
3 1 0:24 / /data\040nas rw - cifs //nas/share rw
4 1 8:2 /archive /storage rw - ext4 /dev/sda2 rw
5 1 8:2 /different /storage rw - ext4 /dev/sda2 rw`
	identity := func(id, dir, dev string) string {
		m, err := findMount(mounts, id)
		if err != nil {
			t.Fatal(err)
		}
		value, err := m.identity(dir, "", dev)
		if err != nil {
			t.Fatal(err)
		}
		return value
	}
	nfs := identity("2", "/data nas/SAC", "")
	if nfs == identity("3", "/data nas/SAC", "") || nfs == identity("1", "/data nas/SAC", "uuid:local") {
		t.Fatal("lost mount accepted")
	}
	if identity("4", "/storage", "uuid:one") == identity("5", "/storage", "uuid:one") || identity("4", "/storage", "uuid:one") == identity("4", "/storage", "uuid:two") {
		t.Fatal("wrong bind mount accepted")
	}
	if _, err := findMount(mounts, "6"); err == nil {
		t.Fatal("unknown mount accepted")
	}
}
