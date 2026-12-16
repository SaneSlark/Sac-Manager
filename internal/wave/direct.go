package wave

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"os"
	"path"
	"sort"
	"time"

	"golang.org/x/sync/errgroup"
	"modernc.org/sqlite"
	sqlite3 "modernc.org/sqlite/lib"
	"sacmanager/internal/protocol"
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
	if data.reports != nil {
		var err error
		keys, err = a.filterJOPENS(ctx, data, keys)
		if err != nil || len(keys) == 0 {
			return err
		}
	}
	paths, err := a.writeDirectSegment(ctx, root, data, keys)
	if err != nil {
		return err
	}
	data.completeRawReplay(paths)
	// The waveform is already on disk. Retry only the SQLite transaction so a
	// busy database does not repeat the SAC writes or double-count the frames.
	return retryDirectSQLite(ctx, "commit SAC metadata", func() error {
		return a.commitDirectMetadata(ctx, data, keys, paths)
	})
}

func retryDirectSQLite(ctx context.Context, operation string, run func() error) error {
	const attempts = 3
	for attempt := 1; ; attempt++ {
		if err := ctx.Err(); err != nil {
			return err
		}
		err := run()
		var sqliteErr *sqlite.Error
		if err == nil {
			return nil
		}
		if attempt == attempts || !errors.As(err, &sqliteErr) {
			return fmt.Errorf("%s: %w", operation, err)
		}
		switch sqliteErr.Code() & 0xff {
		case sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED:
			log.Printf("%s: %v; retrying (%d/%d)", operation, err, attempt, attempts-1)
		default:
			return fmt.Errorf("%s: %w", operation, err)
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(time.Duration(attempt) * 100 * time.Millisecond):
		}
	}
}

func (a *Archive) commitDirectMetadata(ctx context.Context, data *segment, keys []Key, paths map[string]string) error {
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `INSERT OR IGNORE INTO projects(id,name) VALUES(?,?)`, a.project, a.project); err != nil {
		return err
	}
	if err := a.writeStations(ctx, tx, data); err != nil {
		return err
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
	archiveCleanup, err := tx.PrepareContext(ctx, `INSERT OR REPLACE INTO sac_archive_cleanup(target_id,target_root,target_relative,hour,size,digest,created_at)
		SELECT target_id,target_root,target_relative,hour,size,digest,? FROM sac_archive_moves WHERE file_id=?`)
	if err != nil {
		return err
	}
	defer archiveCleanup.Close()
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
		base := directBase(key)
		relative := paths[base]
		if relative == "" {
			// The SAC write was skipped after retries: never index a file that
			// does not exist, or finalization would chase it forever.
			continue
		}
		if _, err := hours.ExecContext(ctx, a.project, key.Hour, key.Node, key.Channel, key.Rate, station.Network, station.Group,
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
			if _, err := archiveCleanup.ExecContext(ctx, now, fileID); err != nil {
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
	attempts := 3
	if len(data.rawReplay) != 0 || data.retryingWrites {
		// Recovery can try again later without keeping live traffic waiting.
		attempts = 1
	}
	data.failedWrites = nil
	type trace struct {
		key     Key
		batches []liveBatch
	}
	traces := make(map[string]*trace)
	var names []string
	for _, key := range keys {
		name := directBase(key)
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
		entry.batches = append(entry.batches, liveBatch{report: data.reports[key], key: key, station: group.Station, reference: group.Encoded})
	}
	recordFailed := func(names []string) {
		if data.failedWrites == nil {
			data.failedWrites = make(map[string]map[string]struct{})
		}
		for _, name := range names {
			node := stationNode(traces[name].key.Node)
			if data.failedWrites[node] == nil {
				data.failedWrites[node] = make(map[string]struct{})
			}
			data.failedWrites[node][name] = struct{}{}
		}
	}
	var knownNames map[string]directNameState
	if err := retryDirectSQLite(ctx, "read SAC paths", func() error {
		var err error
		knownNames, err = a.directNames(ctx, names)
		return err
	}); err != nil {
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
		rejected, err := a.reserveLivePaths(ctx, root, hour, hourKeys)
		if err != nil {
			if ctx.Err() != nil {
				return nil, err
			}
			a.writeFailures.Add(uint64(last - first))
			log.Printf("reserve SAC paths for hour %d failed, %d files skipped: %v", hour, last-first, err)
			recordFailed(names[first:last])
			first = last
			continue
		}
		if err := root.MkdirAll(path.Dir(names[first]), 0750); err != nil {
			if ctx.Err() != nil {
				return nil, err
			}
			a.writeFailures.Add(uint64(last - first))
			log.Printf("create SAC hour directory %s failed, %d files skipped: %v", path.Dir(names[first]), last-first, err)
			recordFailed(names[first:last])
			first = last
			continue
		}
		group, writeCtx := errgroup.WithContext(ctx)
		group.SetLimit(writeWorkers)
		resolved := make([]string, last-first)
		for i, name := range names[first:last] {
			if err := rejected[traces[name].key]; err != nil {
				a.writeFailures.Add(1)
				log.Printf("reserve SAC path %s failed, skipped: %v", name, err)
				continue
			}
			group.Go(func() error {
				if err := writeCtx.Err(); err != nil {
					return err
				}
				entry := traces[name]
				base := archiveName(entry.key)
				var lastErr error
				for attempt := 0; attempt < attempts; attempt++ {
					relative, err := locateDirectName(root, base, knownNames[name])
					if err == nil && knownNames[name].archived != "" {
						err = a.restoreMovedTrace(writeCtx, root, a.directPathID(name), relative)
					}
					if err == nil {
						err = a.writeLiveTrace(root, relative, entry.batches)
					}
					if err == nil {
						resolved[i] = relative
						return nil
					}
					lastErr = err
					if writeCtx.Err() != nil {
						return writeCtx.Err()
					}
					if attempt+1 == attempts {
						break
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
			if resolved[i] == "" {
				recordFailed([]string{name})
			}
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

const maxDeferredRawRows = 8192
const rawReplayBatch = 8

type rawReplay struct {
	digest   string
	station  Station
	received time.Time
	frames   []Frame
	paths    []string
}

func (s *segment) addRawReplay(digest string, station Station, received time.Time, frames []Frame) {
	replay := rawReplay{digest: digest, station: station, received: received, frames: frames}
	for _, frame := range frames {
		for _, part := range split(frame) {
			s.addPart(station, part)
			replay.paths = append(replay.paths, archiveName(part.Key))
		}
	}
	s.rawReplay = append(s.rawReplay, replay)
}

func (s *segment) completeRawReplay(writtenPaths map[string]string) {
	for _, replay := range s.rawReplay {
		complete := len(replay.paths) > 0
		for _, name := range replay.paths {
			if writtenPaths[name] == "" {
				complete = false
				break
			}
		}
		if complete {
			s.noteReception(replay.station, replay.received, replay.frames)
			s.AppliedRaw = append(s.AppliedRaw, replay.digest)
		}
	}
}

func persistDirectRaw(ctx context.Context, tx *sql.Tx, project string, data *segment) error {
	data.deferredOverflow = 0
	if len(data.Deferred) > 0 {
		var used int
		if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM (
			SELECT 1 FROM wave_raw_pending WHERE project=? AND payload_file='' AND raw_count=0 LIMIT ?)`, project, maxDeferredRawRows).Scan(&used); err != nil {
			return err
		}
		for i := range data.Deferred {
			raw := &data.Deferred[i]
			raw.overflow = false
			if used >= maxDeferredRawRows {
				var alreadySaved bool
				if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM wave_raw_pending WHERE project=? AND digest=?)`, project, raw.digest).Scan(&alreadySaved); err != nil {
					return err
				}
				if !alreadySaved {
					raw.overflow = true
					data.deferredOverflow += raw.receipts
				}
				continue
			}
			result, err := tx.ExecContext(ctx, `INSERT INTO wave_raw_pending(project,digest,topic,payload,received,payload_file)
				VALUES(?,?,?,?,?,'') ON CONFLICT(project,digest) DO NOTHING`, project, raw.digest, raw.topic, raw.payload, raw.received.Unix())
			if err != nil {
				return err
			}
			added, err := result.RowsAffected()
			if err != nil {
				return err
			}
			used += int(added)
		}
	}
	for _, digest := range data.AppliedRaw {
		if _, err := tx.ExecContext(ctx, `DELETE FROM wave_raw_pending WHERE project=? AND digest=? AND payload_file=''`, project, digest); err != nil {
			return err
		}
	}
	return nil
}

// This replays the inline records produced by the direct collector.
func (c *Collector) replayDeferredRaw(ctx context.Context, root *os.Root, cursor int64) (int64, error) {
	rows, err := c.archive.reader.QueryContext(ctx, `SELECT rowid,digest,topic,payload,received
		FROM wave_raw_pending WHERE project=? AND payload_file='' AND rowid>? AND typeof(payload)='blob' AND length(payload)=?
		AND length(CAST(topic AS BLOB))<=? AND typeof(received)='integer'
		ORDER BY rowid LIMIT ?`, c.archive.project, cursor, rawPacketBytes, protocol.MaxMQTTTopicBytes, rawReplayBatch)
	if err != nil {
		return cursor, err
	}
	defer rows.Close()
	data := newSegment()
	var last int64
	for rows.Next() {
		var item message
		var digest string
		var received int64
		if err := rows.Scan(&last, &digest, &item.topic, &item.payload, &received); err != nil {
			return cursor, err
		}
		item.received = time.Unix(received, 0)
		station, frames, err := c.decodeMessage(item, false)
		if err != nil || len(frames) == 0 {
			continue
		}
		data.addRawReplay(digest, station, item.received, frames)
	}
	if err := rows.Err(); err != nil {
		return cursor, err
	}
	if err := rows.Close(); err != nil {
		return cursor, err
	}
	if len(data.rawReplay) > 0 {
		if err := c.applyDirect(ctx, root, data); err != nil {
			return last, err
		}
		c.recordWritten(uint64(len(data.AppliedRaw)))
	}
	return last, nil
}
