package wave

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"path"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
)

func TestSACCopyConcurrentWritersPreserveExistingFile(t *testing.T) {
	ctx := context.Background()
	root, err := os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	const name = "2026-12-12/10/example.sac"
	type result struct {
		payload string
		err     error
	}
	start := make(chan struct{})
	results := make(chan result, 2)
	for _, payload := range []string{"first", "other"} {
		go func() {
			<-start
			_, err := publishSACCopy(ctx, bytes.NewReader([]byte(payload)), root, name, int64(len(payload)), "")
			results <- result{payload: payload, err: err}
		}()
	}
	close(start)
	var winner string
	for range 2 {
		result := <-results
		if result.err == nil {
			if winner != "" {
				t.Fatal("both writers published different data under the same name")
			}
			winner = result.payload
		} else if !errors.Is(result.err, errArchiveCandidate) {
			t.Fatal(result.err)
		}
	}
	payload, err := root.ReadFile(name)
	if err != nil || winner == "" || string(payload) != winner {
		t.Fatalf("stored %q, winner %q, error=%v", payload, winner, err)
	}
	if _, err := publishSACCopy(ctx, bytes.NewReader(payload), root, name, int64(len(payload)), ""); err != nil {
		t.Fatalf("retry with identical data failed: %v", err)
	}
}

func TestArchiveContinuesAfterCandidateCannotBeCopied(t *testing.T) {
	for _, reason := range []string{"damaged destination", "insufficient budget for oldest file"} {
		t.Run(reason, func(t *testing.T) {
			ctx := context.Background()
			buffer, destination := t.TempDir(), t.TempDir()
			db, err := state.Open(filepath.Join(buffer, "manager.db"), archiveTestSchema)
			if err != nil {
				t.Fatal(err)
			}
			defer db.Close()
			collector, err := NewCollector(db, "field", buffer, "collector", "", nil, time.Hour, time.Minute, 1<<20)
			if err != nil {
				t.Fatal(err)
			}
			root, err := os.OpenRoot(buffer)
			if err != nil {
				t.Fatal(err)
			}
			defer root.Close()
			now := time.Now()
			hour := now.Add(-6 * time.Hour).UTC().Truncate(time.Hour).Unix()
			oldest := Key{hour, "191B000A", "EHZ", 2}
			newer := Key{hour + 3600, "191B000B", "EHZ", 1}
			data := newSegment()
			for _, key := range []Key{oldest, newer} {
				data.addPart(Station{"0", "0", key.Node}, Part{Key: key, Samples: []int32{17}})
			}
			a := collector.archive
			if err := a.applyDirect(ctx, root, data); err != nil {
				t.Fatal(err)
			}
			// A slow write can use up the time budget before the second file.
			for range 2 {
				if err := a.finalizeClosed(ctx, now); err != nil {
					t.Fatal(err)
				}
			}
			oldName := directNameWithMissing(archiveName(oldest), 7199)
			newName := directNameWithMissing(archiveName(newer), 3599)
			newInfo, err := root.Stat(newName)
			if err != nil {
				t.Fatal(err)
			}
			budget, wantError := uint64(newInfo.Size()), "可写空间不足"
			var damaged string
			var damagedFirstByte byte
			if reason == "damaged destination" {
				budget, wantError = 1<<20, "校验失败"
				payload, err := root.ReadFile(oldName)
				if err != nil {
					t.Fatal(err)
				}
				damaged = filepath.Join(destination, filepath.FromSlash(oldName))
				dir := filepath.Dir(damaged)
				if err := os.MkdirAll(dir, 0750); err != nil {
					t.Fatal(err)
				}
				payload[0] ^= 1
				damagedFirstByte = payload[0]
				if err := os.WriteFile(damaged, payload, 0600); err != nil {
					t.Fatal(err)
				}
			}
			moved, _, err := collector.ArchiveTo(ctx, "target", destination, 0, 1, budget)
			if moved != 1 || !errors.Is(err, errArchiveCandidate) || !strings.Contains(err.Error(), wantError) {
				t.Fatalf("moved=%d error=%v", moved, err)
			}
			if _, err := root.Stat(newName); !errors.Is(err, os.ErrNotExist) {
				t.Fatalf("newer file was not moved: %v", err)
			}
			if _, err := root.Stat(oldName); err != nil {
				t.Fatalf("blocked file was not retained: %v", err)
			}
			if damaged != "" {
				contents, err := os.ReadFile(damaged)
				if err != nil || len(contents) == 0 || contents[0] != damagedFirstByte {
					t.Fatalf("existing archive was changed: %v", err)
				}
				if err := os.Remove(damaged); err != nil {
					t.Fatal(err)
				}
			}
			if moved, _, err := collector.ArchiveTo(ctx, "target", destination, 0, 1, 1<<20); moved != 1 || err != nil {
				t.Fatalf("retry moved=%d error=%v", moved, err)
			}
		})
	}
}

func TestArchiveSkipsFullBatchOfTruncatedFilesAndRetriesAfterRepair(t *testing.T) {
	ctx := context.Background()
	buffer, destination := t.TempDir(), t.TempDir()
	db, err := state.Open(filepath.Join(buffer, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", buffer, "collector", "", nil, time.Hour, time.Minute, 1<<20)
	if err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(buffer)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	a := collector.archive
	now := time.Now()
	hour := now.Add(-6 * time.Hour).UTC().Truncate(time.Hour)
	station := Station{"0", "0", "191B000A"}
	key := Key{hour.Unix(), station.Node, "EHZ", 1}
	data := newSegment()
	data.addPart(station, Part{Key: key, Samples: []int32{17}})
	if err := a.applyDirect(ctx, root, data); err != nil {
		t.Fatal(err)
	}
	if err := a.finalizeClosed(ctx, now); err != nil {
		t.Fatal(err)
	}
	validName := directNameWithMissing(archiveName(key), 3599)
	payload, err := root.ReadFile(validName)
	if err != nil {
		t.Fatal(err)
	}
	for i := range archiveBatchSize {
		name := fmt.Sprintf("truncated-%02d.sac", i)
		if err := root.WriteFile(name, payload[:1], 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized,archive_relative)
			VALUES('field',?,'old','EHZ',1,'0','0',?,1,?)`, hour.Add(-time.Hour).Unix(), name, name); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(`INSERT INTO files(id,project,source,relative,size,received) VALUES(?,'field','mqtt-direct',?,?,0)`, name, name, len(payload)); err != nil {
			t.Fatal(err)
		}
	}
	move := func() (int, bool, error) {
		return collector.ArchiveTo(ctx, "target", destination, 0, 1, uint64(len(payload)))
	}
	if moved, more, err := move(); moved != 0 || !more || !errors.Is(err, errArchiveCandidate) {
		t.Fatalf("truncated batch moved=%d more=%t error=%v", moved, more, err)
	}
	if moved, more, err := move(); moved != 1 || more || err != nil {
		t.Fatalf("following batch moved=%d more=%t error=%v", moved, more, err)
	}
	if _, err := root.Stat(validName); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("valid file was not moved: %v", err)
	}
	const repaired = "truncated-00.sac"
	if err := root.WriteFile(repaired, payload, 0600); err != nil {
		t.Fatal(err)
	}
	if moved, _, err := move(); moved != 1 || !errors.Is(err, errArchiveCandidate) {
		t.Fatalf("repaired batch moved=%d error=%v", moved, err)
	}
	if _, err := root.Stat(repaired); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("repaired file was not moved: %v", err)
	}
}

func TestMovedSACRehydratesForLateSamples(t *testing.T) {
	ctx := context.Background()
	buffer, destination := t.TempDir(), t.TempDir()
	db, err := state.Open(filepath.Join(buffer, "manager.db"), archiveTestSchema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	collector, err := NewCollector(db, "field", buffer, "collector", "", nil, time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	defer collector.Close()
	archive := collector.archive
	root, err := os.OpenRoot(buffer)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	now := time.Now()
	start := now.Add(-6 * time.Hour).UTC().Truncate(time.Hour)
	station := Station{"0", "0", "191B000A"}
	key := Key{start.Unix(), station.Node, "EHZ", 1}
	segment := newSegment()
	segment.addPart(station, Part{Key: key, Index: 0, Samples: []int32{17}})
	if err := archive.applyDirect(ctx, root, segment); err != nil {
		t.Fatal(err)
	}
	if err := archive.finalizeClosed(ctx, now); err != nil {
		t.Fatal(err)
	}
	if moved, _, err := collector.ArchiveTo(ctx, "target", destination, 0, 1, 1<<20); moved != 1 || err != nil {
		t.Fatalf("moved %d: %v", moved, err)
	}
	name := directNameWithMissing(archiveName(key), 3599)
	id := archive.directPathID(archiveName(key))
	var recorded, digest string
	if err := db.QueryRow(`SELECT target_relative,digest FROM sac_archive_moves WHERE file_id=?`, id).Scan(&recorded, &digest); err != nil {
		t.Fatal(err)
	}
	if recorded != name {
		t.Fatalf("recorded archive path %q, want %q", recorded, name)
	}
	// An older archive entry must still be resolved using its recorded path.
	legacy := path.Join("sac-archive", "test", "field", path.Dir(name), id+"-"+digest+".sac")
	if err := os.MkdirAll(filepath.Join(destination, filepath.FromSlash(path.Dir(legacy))), 0750); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(filepath.Join(destination, filepath.FromSlash(recorded)), filepath.Join(destination, filepath.FromSlash(legacy))); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`UPDATE sac_archive_moves SET target_relative=? WHERE file_id=?`, legacy, id); err != nil {
		t.Fatal(err)
	}
	if _, err := root.Stat(name); !os.IsNotExist(err) {
		t.Fatalf("local archive remained: %v", err)
	}
	if _, err := archive.reconcileDirectFiles(ctx, root, now); err != nil {
		t.Fatal(err)
	}
	var indexed int
	if err := db.QueryRow("SELECT COUNT(*) FROM files WHERE id=?", id).Scan(&indexed); err != nil || indexed != 1 {
		t.Fatalf("reconciliation removed an archived file: count=%d err=%v", indexed, err)
	}
	late := newSegment()
	late.addPart(station, Part{Key: key, Index: 1, Samples: []int32{23}})
	if err := archive.applyDirect(ctx, root, late); err != nil {
		t.Fatal(err)
	}
	file, err := root.Open(name)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		t.Fatal(err)
	}
	_, samples, err := sac.ReadGrid(file, info.Size(), 3600)
	if err != nil || samples[0] != 17 || samples[1] != 23 {
		t.Fatalf("failed to preserve original and late samples: %v", err)
	}
	var archived int
	if err := db.QueryRow("SELECT COUNT(*) FROM sac_archive_moves").Scan(&archived); err != nil || archived != 0 {
		t.Fatalf("old archive pointer not cleared: count=%d err=%v", archived, err)
	}
}
