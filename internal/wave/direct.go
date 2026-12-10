package wave

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"os"
	"path"
	"sort"
	"time"

	"golang.org/x/sync/errgroup"
	"sacmanager/internal/protocol"
	"sacmanager/internal/sac"
)

func (a *Archive) directPathID(relative string) string {
	return protocol.FileID(a.project, "mqtt-direct", relative, "")
}

func (a *Archive) applyDirect(ctx context.Context, root *os.Root, data *segment) error {
	if data == nil {
		return nil
	}
	keys := orderedDirectKeys(data.Groups)
	// Protect the waveform and its metadata together from a concurrent
	// finalization. Take each hour bucket once, in a fixed order.
	var buckets [len(a.publishLocks)]bool
	for _, key := range keys {
		buckets[a.publishLockIndex(key.Hour)] = true
	}
	for i, needed := range buckets {
		if needed {
			a.publishLocks[i].Lock()
			defer a.publishLocks[i].Unlock()
		}
	}
	paths, err := a.writeDirectSegment(ctx, root, data, keys)
	if err != nil {
		return err
	}

	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `INSERT OR IGNORE INTO projects(id,name) VALUES(?,?)`, a.project, a.project); err != nil {
		return err
	}
	stations, err := tx.PrepareContext(ctx, `INSERT INTO wave_stations VALUES(?,?,?,?,?,?,?) ON CONFLICT(project,node) DO UPDATE SET
		network=CASE WHEN excluded.last_seen>=last_seen THEN excluded.network ELSE network END,
		station_group=CASE WHEN excluded.last_seen>=last_seen THEN excluded.station_group ELSE station_group END,
		last_seen=max(last_seen,excluded.last_seen),last_sample=max(last_sample,excluded.last_sample),frames=frames+excluded.frames`)
	if err != nil {
		return err
	}
	defer stations.Close()
	legacyStation, err := tx.PrepareContext(ctx, `SELECT node FROM wave_stations WHERE project=? AND node=? AND network=? AND station_group=?`)
	if err != nil {
		return err
	}
	defer legacyStation.Close()
	nodes := make(map[string]string, len(data.Nodes))
	for identity, seen := range data.Nodes {
		station := seen.Station
		node, err := matchingLegacyNode(legacyStation, identity, a.project, station.Node, station.Network, station.Group)
		if err != nil {
			return err
		}
		nodes[identity] = node
		if _, err := stations.ExecContext(ctx, a.project, node, station.Network, station.Group, seen.Seen, seen.Sample, seen.Frames); err != nil {
			return err
		}
	}

	hours, err := tx.PrepareContext(ctx, `INSERT INTO wave_hours(project,hour,node,channel,rate,network,station_group,pending_since,arrived,relative,total,correction_ns,retain_history)
		VALUES(?,?,?,?,?,?,?,0,?,?,?,?,0) ON CONFLICT(project,hour,node,channel,rate) DO UPDATE SET
		network=excluded.network,station_group=excluded.station_group,pending_since=0,arrived=max(arrived,excluded.arrived),
		relative=excluded.relative,total=excluded.total,missing=NULL,correction_ns=max(correction_ns,excluded.correction_ns)`)
	if err != nil {
		return err
	}
	defer hours.Close()
	directHours, err := tx.PrepareContext(ctx, `INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative)
		VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(project,relative) DO UPDATE SET finalized=0,finalize_retry=0,archived_storage=0`)
	if err != nil {
		return err
	}
	defer directHours.Close()
	markChanged, err := tx.PrepareContext(ctx, `UPDATE files SET sha='',received=? WHERE id=?`)
	if err != nil {
		return err
	}
	defer markChanged.Close()
	clearArchive, err := tx.PrepareContext(ctx, `DELETE FROM sac_archive_moves WHERE file_id=?`)
	if err != nil {
		return err
	}
	defer clearArchive.Close()
	now := time.Now().Unix()
	seenPaths := make(map[string]bool)
	for _, key := range keys {
		values := data.Groups[key]
		if values == nil {
			continue
		}
		station := values.Station
		node, ok := nodes[key.Node]
		if !ok {
			node, err = matchingLegacyNode(legacyStation, key.Node, a.project, station.Node, station.Network, station.Group)
			if err != nil {
				return err
			}
		}
		base := archiveName(key)
		relative := paths[base]
		if relative == "" {
			// The SAC write was skipped after retries: never index a file that
			// does not exist, or finalization would chase it forever.
			continue
		}
		if _, err := hours.ExecContext(ctx, a.project, key.Hour, node, key.Channel, key.Rate, station.Network, station.Group,
			now, relative, key.Rate*3600, values.Correction); err != nil {
			return err
		}
		if !seenPaths[base] {
			seenPaths[base] = true
			if _, err := directHours.ExecContext(ctx, a.project, key.Hour, key.Node, key.Channel, key.Rate, station.Network, station.Group, base); err != nil {
				return err
			}
			fileID := a.directPathID(base)
			if _, err := markChanged.ExecContext(ctx, now, fileID); err != nil {
				return err
			}
			if _, err := clearArchive.ExecContext(ctx, fileID); err != nil {
				return err
			}
		}
	}
	if err := persistDirectRaw(ctx, tx, a.project, data); err != nil {
		return err
	}
	return tx.Commit()
}

func (a *Archive) writeDirectSegment(ctx context.Context, root *os.Root, data *segment, keys []Key) (map[string]string, error) {
	const writeWorkers = 4
	type trace struct {
		key     Key
		batches []liveBatch
	}
	traces := make(map[string]*trace)
	var names []string
	for _, key := range keys {
		name := archiveName(key)
		group := data.Groups[key]
		if group == nil {
			continue
		}
		entry := traces[name]
		if entry == nil {
			entry = &trace{key: key}
			traces[name] = entry
			names = append(names, name)
		}
		entry.batches = append(entry.batches, liveBatch{key: key, station: group.Station, reference: group.Encoded})
	}
	knownNames, err := a.directNames(ctx, names)
	if err != nil {
		return nil, err
	}
	paths := make(map[string]string, len(names))
	var hourKeys []Key
	for first := 0; first < len(names); {
		hour := traces[names[first]].key.Hour
		last := first
		hourKeys = hourKeys[:0]
		for last < len(names) && traces[names[last]].key.Hour == hour {
			hourKeys = append(hourKeys, traces[names[last]].key)
			last++
		}
		if err := a.reserveLivePaths(ctx, root, hour, hourKeys); err != nil {
			if ctx.Err() != nil {
				return nil, err
			}
			// A stale file at the target name, or a locked directory, must not
			// take the whole collector down: skip this hour's batch and report.
			a.writeFailures.Add(uint64(last - first))
			log.Printf("reserve SAC paths for hour %d failed, %d files skipped: %v", hour, last-first, err)
			first = last
			continue
		}
		if err := root.MkdirAll(path.Dir(names[first]), 0750); err != nil {
			if ctx.Err() != nil {
				return nil, err
			}
			a.writeFailures.Add(uint64(last - first))
			log.Printf("create SAC hour directory %s failed, %d files skipped: %v", path.Dir(names[first]), last-first, err)
			first = last
			continue
		}
		group, writeCtx := errgroup.WithContext(ctx)
		group.SetLimit(writeWorkers)
		resolved := make([]string, last-first)
		for i, name := range names[first:last] {
			group.Go(func() error {
				if err := writeCtx.Err(); err != nil {
					return err
				}
				entry := traces[name]
				var lastErr error
				for attempt := 0; attempt < 3; attempt++ {
					relative, err := locateDirectName(root, name, knownNames[name])
					if err == nil && knownNames[name].archived != "" {
						err = a.restoreMovedTrace(writeCtx, root, a.directPathID(name), relative)
					}
					if err == nil {
						err = a.writeLiveTrace(root, relative, entry.batches, nil)
					}
					if err == nil {
						resolved[i] = relative
						return nil
					}
					lastErr = err
					if writeCtx.Err() != nil {
						return writeCtx.Err()
					}
					select {
					case <-writeCtx.Done():
						return writeCtx.Err()
					case <-time.After(time.Duration(attempt+1) * 200 * time.Millisecond):
					}
				}
				// One unreadable or locked file must not stop the collector:
				// keep the other stations writing and report the loss.
				a.writeFailures.Add(1)
				log.Printf("write SAC %s failed, skipped: %v", name, lastErr)
				return nil
			})
		}
		if err := group.Wait(); err != nil {
			return nil, err
		}
		for i, name := range names[first:last] {
			paths[name] = resolved[i]
		}
		first = last
	}
	return paths, nil
}

func orderedDirectKeys(groups map[Key]*batch) []Key {
	keys := make([]Key, 0, len(groups))
	for key := range groups {
		keys = append(keys, key)
	}
	sort.Slice(keys, func(i, j int) bool {
		left, right := keys[i], keys[j]
		if left.Hour != right.Hour {
			return left.Hour < right.Hour
		}
		if left.Node != right.Node {
			return left.Node < right.Node
		}
		if left.Channel != right.Channel {
			return left.Channel < right.Channel
		}
		return left.Rate < right.Rate
	})
	return keys
}

type directHour struct {
	hour                   int64
	node, channel, network string
	group, relative        string
	rate                   int
	names                  directNameState
	finalized              bool
}

type directHourCursor struct {
	hour, rowID int64
}

func (a *Archive) finalizeClosed(ctx context.Context, now time.Time, allowLegacyNames bool) error {
	boundary := now.Add(-archiveGrace).UTC().Truncate(time.Hour).Unix()
	if a.finalizeBoundary != boundary {
		a.finalizeBoundary = boundary
		a.finalizeCursor = directHourCursor{}
	}
	didWork, err := a.finalizeDirectBatch(ctx, now, boundary, false, &a.finalizeCursor)
	if err != nil || didWork || !allowLegacyNames {
		return err
	}
	_, err = a.finalizeDirectBatch(ctx, now, boundary, true, &a.nameCursor)
	return err
}

// The collector is the sole caller. Keep each pass short enough for live input
// and defer failures so a damaged file cannot delay the next hour.
func (a *Archive) finalizeDirectBatch(ctx context.Context, now time.Time, boundary int64, namesOnly bool, cursor *directHourCursor) (bool, error) {
	const batchSize = 32
	stopAfter := time.Now().Add(100 * time.Millisecond)
	if cursor.rowID == 0 {
		cursor.hour = boundary
	}
	rows, err := a.reader.QueryContext(ctx, `SELECT rowid,hour,node,channel,rate,network,station_group,relative
		FROM wave_direct_hours WHERE project=?1 AND finalized=?2 AND hour<?3 AND finalize_retry<=?4
		AND (?2=0 OR archive_relative='') AND (hour<?5 OR (hour=?5 AND rowid>?6))
		ORDER BY hour DESC,rowid LIMIT ?7`, a.project, namesOnly, boundary, now.Unix(), cursor.hour, cursor.rowID, batchSize)
	if err != nil {
		return false, err
	}
	type candidate struct {
		rowID int64
		item  directHour
	}
	var pending []candidate
	for rows.Next() {
		var entry candidate
		item := &entry.item
		if err := rows.Scan(&entry.rowID, &item.hour, &item.node, &item.channel, &item.rate, &item.network, &item.group, &item.relative); err != nil {
			rows.Close()
			return false, err
		}
		pending = append(pending, entry)
	}
	if err := errors.Join(rows.Err(), rows.Close()); err != nil {
		return false, err
	}
	var failures error
	for i, entry := range pending {
		if err := ctx.Err(); err != nil {
			return true, errors.Join(failures, err)
		}
		if i > 0 && time.Now().After(stopAfter) {
			return true, failures
		}
		if a.ingestBusy != nil && a.ingestBusy() {
			return true, failures
		}
		if err := a.tryFinalizeDirectHour(ctx, entry.item, now, namesOnly); err != nil {
			failures = errors.Join(failures, fmt.Errorf("finalize %s: %w", entry.item.relative, err))
		}
		*cursor = directHourCursor{entry.item.hour, entry.rowID}
	}
	if len(pending) < batchSize {
		*cursor = directHourCursor{}
	}
	return len(pending) > 0, failures
}

func (a *Archive) tryFinalizeDirectHour(ctx context.Context, item directHour, now time.Time, namesOnly bool) error {
	lock := a.publishLock(item.hour)
	if !lock.TryLock() {
		return nil
	}
	defer lock.Unlock()
	if a.ingestBusy != nil && a.ingestBusy() {
		return nil
	}
	// A late packet may have updated this trace after the scheduler read it.
	err := a.reader.QueryRowContext(ctx, `SELECT archive_relative,rename_to,finalized FROM wave_direct_hours
		WHERE project=? AND relative=?`, a.project, item.relative).Scan(&item.names.archived, &item.names.renameTo, &item.finalized)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if item.finalized != namesOnly || (namesOnly && item.names.archived != "") {
		return nil
	}
	if err := a.finalizeDirectHour(ctx, item, now); err != nil {
		if errors.Is(err, errFinalizeYield) {
			return nil
		}
		retry := time.Minute
		if errors.Is(err, os.ErrNotExist) {
			// The hour never produced a file (dead station or lost hour). New
			// data resets finalize_retry, so back off instead of retrying every
			// second and flooding the log.
			retry = 24 * time.Hour
			if !namesOnly {
				retry = time.Hour
			}
		}
		_, saveErr := a.db.ExecContext(ctx, `UPDATE wave_direct_hours SET finalize_retry=? WHERE project=? AND relative=?`,
			now.Add(retry).Unix(), a.project, item.relative)
		return errors.Join(err, saveErr)
	}
	return nil
}

func (a *Archive) finalizeDirectHour(ctx context.Context, item directHour, now time.Time) error {
	if item.rate <= 0 {
		return fmt.Errorf("invalid SAC sample rate %d", item.rate)
	}

	root, err := os.OpenRoot(a.storage)
	if err != nil {
		return err
	}
	defer root.Close()
	relative, err := resolveDirectName(root, item.relative, item.names)
	if err != nil {
		return err
	}
	grid := sac.Grid{
		Station: stationNode(item.node), Channel: item.channel, Network: item.network, Group: item.group,
		Rate: item.rate, Hour: time.Unix(item.hour, 0).UTC(),
	}
	expected := item.rate * 3600
	fileID := a.directPathID(item.relative)
	facts := directFileFacts{received: now.Unix(), missing: -1}
	if item.finalized {
		// Existing finalizations already counted the samples.
		err := a.reader.QueryRowContext(ctx, `SELECT f.size,f.sha,f.received,COALESCE((
			SELECT MAX(h.missing) FROM wave_hours h WHERE h.project=f.project AND h.relative=f.relative
		),-1) FROM files f WHERE f.id=? AND f.points=?`, fileID, expected).
			Scan(&facts.size, &facts.sha, &facts.received, &facts.missing)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return err
		}
	}
	facts, err = completeDirectFile(ctx, root, relative, grid, facts, a.ingestBusy)
	if err != nil {
		return err
	}
	target := directNameWithMissing(item.relative, facts.missing)
	if relative != target {
		if _, err := root.Lstat(target); !errors.Is(err, os.ErrNotExist) {
			if err != nil {
				return err
			}
			return fmt.Errorf("SAC rename target is already occupied: %s", target)
		}
		if err := a.planDirectRename(ctx, item.relative, relative, item.names.renameTo, target); err != nil {
			return err
		}
		if _, err := resolveDirectName(root, item.relative, directNameState{relative, target}); err != nil {
			return err
		}
	}

	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `DELETE FROM files WHERE project=? AND relative IN (?,?) AND source='mqtt-direct' AND id<>?`,
		a.project, item.relative, relative, fileID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO files(id,project,source,name,relative,station,channel,start,delta,points,size,sha,received)
		VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
		name=excluded.name,relative=excluded.relative,station=excluded.station,channel=excluded.channel,start=excluded.start,
		delta=excluded.delta,points=excluded.points,size=excluded.size,sha=excluded.sha,received=excluded.received`,
		fileID, a.project, "mqtt-direct", path.Base(target), target, grid.Station, grid.Channel,
		grid.Hour.Format(time.RFC3339Nano), 1/float64(grid.Rate), expected, facts.size, facts.sha, facts.received); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE wave_direct_hours SET finalized=1,archive_relative=?,rename_to='',finalize_retry=0
		WHERE project=? AND relative=?`, target, a.project, item.relative); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE wave_hours SET relative=?,published=CASE WHEN published=0 THEN ? ELSE published END,
		pending_since=0,total=?,missing=? WHERE project=? AND hour=? AND channel=? AND rate=?
		AND substr(node,instr(node,':')+1)=?`, target, now.Unix(), expected, facts.missing,
		a.project, item.hour, item.channel, item.rate, grid.Station); err != nil {
		return err
	}
	return tx.Commit()
}

type directFileFacts struct {
	size     int64
	sha      string
	received int64
	missing  int
}

var errFinalizeYield = errors.New("archive finalization is yielding to live input")

func completeDirectFile(ctx context.Context, root *os.Root, relative string, grid sac.Grid, facts directFileFacts, ingestBusy func() bool) (directFileFacts, error) {
	file, err := root.OpenFile(relative, os.O_RDWR, 0640)
	if err != nil {
		return facts, err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return facts, err
	}
	header, err := sac.ReadPrefix(file, info.Size())
	if err != nil {
		return facts, err
	}
	expected := grid.Rate * 3600
	if header.Station != grid.Station || header.Channel != grid.Channel || !header.Start.Equal(grid.Hour) ||
		math.Abs(header.Delta-1/float64(grid.Rate)) > 1e-7 || header.Points > expected {
		return facts, fmt.Errorf("%s: %w", relative, errLiveHeader)
	}
	if header.Points == expected && facts.missing >= 0 && facts.missing <= expected && info.Size() == facts.size {
		return facts, nil
	}
	missing, err := countMissingSamples(ctx, file, header.Points, ingestBusy)
	if err != nil {
		return facts, err
	}
	for start := header.Points; start < expected; {
		if err := ctx.Err(); err != nil {
			return facts, err
		}
		if ingestBusy != nil && ingestBusy() {
			return facts, errFinalizeYield
		}
		end := min(expected, start+32*1024)
		if err := fillMissing(file, start, end); err != nil {
			return facts, err
		}
		start = end
	}
	if header.Points < expected {
		if err := updateLiveHeader(file, grid, expected); err != nil {
			return facts, err
		}
	}
	if err := file.Sync(); err != nil {
		return facts, err
	}
	if err := syncStorageDir(root, path.Dir(relative)); err != nil {
		return facts, err
	}
	info, err = file.Stat()
	if err != nil {
		return facts, err
	}
	facts.missing, facts.sha, facts.size = missing+expected-header.Points, "", info.Size()
	return facts, nil
}

func countMissingSamples(ctx context.Context, samples io.Reader, points int, ingestBusy func() bool) (int, error) {
	var missing int
	var buffer [128 * 1024]byte
	for remaining := points; remaining > 0; {
		if err := ctx.Err(); err != nil {
			return 0, err
		}
		if ingestBusy != nil && ingestBusy() {
			return 0, errFinalizeYield
		}
		count := min(remaining, len(buffer)/4)
		if _, err := io.ReadFull(samples, buffer[:4*count]); err != nil {
			return 0, err
		}
		for offset := 0; offset < count; offset++ {
			value := math.Float32frombits(little.Uint32(buffer[offset*4:]))
			if math.IsNaN(float64(value)) {
				missing++
			}
		}
		remaining -= count
	}
	return missing, nil
}
