package wave

import (
	"context"
	"database/sql"
	"os"
	"time"

	"sacmanager/internal/protocol"
)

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
			SELECT 1 FROM wave_raw_pending WHERE project=? LIMIT ?)`, project, maxDeferredRawRows).Scan(&used); err != nil {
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
