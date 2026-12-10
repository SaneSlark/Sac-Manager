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

func persistDirectRaw(ctx context.Context, tx *sql.Tx, project string, data *segment) error {
	data.deferredOverflow = 0
	if len(data.Deferred) > 0 {
		var used int
		if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM (
			SELECT 1 FROM wave_raw_pending WHERE project=? LIMIT ?)`, project, maxDeferredRawRows).Scan(&used); err != nil {
			return err
		}
		for _, raw := range data.Deferred {
			if used >= maxDeferredRawRows {
				var alreadySaved bool
				if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM wave_raw_pending WHERE project=? AND digest=?)`, project, raw.digest).Scan(&alreadySaved); err != nil {
					return err
				}
				if !alreadySaved {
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
		data.add(station, item.received, frames)
		data.AppliedRaw = append(data.AppliedRaw, digest)
	}
	if err := rows.Err(); err != nil {
		return cursor, err
	}
	if err := rows.Close(); err != nil {
		return cursor, err
	}
	if len(data.AppliedRaw) > 0 {
		if err := c.archive.applyDirect(ctx, root, data); err != nil {
			return last, err
		}
		c.written.Add(uint64(len(data.AppliedRaw)))
	}
	return last, nil
}
