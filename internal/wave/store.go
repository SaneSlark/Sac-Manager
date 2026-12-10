package wave

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"io"
	"os"
	"time"
)

const ingestStatsSchema = `CREATE TABLE IF NOT EXISTS wave_ingest_stats(minute INTEGER PRIMARY KEY,submitted INTEGER NOT NULL DEFAULT 0,
 decoded INTEGER NOT NULL DEFAULT 0,written INTEGER NOT NULL DEFAULT 0,invalid INTEGER NOT NULL DEFAULT 0,
 stale INTEGER NOT NULL DEFAULT 0,dropped INTEGER NOT NULL DEFAULT 0,acks_dropped INTEGER NOT NULL DEFAULT 0,
 layout_deferred INTEGER NOT NULL DEFAULT 0,layout_overflow INTEGER NOT NULL DEFAULT 0,
 queue_bytes INTEGER NOT NULL DEFAULT 0,push_max_ms INTEGER NOT NULL DEFAULT 0,push_wait_ms INTEGER NOT NULL DEFAULT 0);`

const schema = `
CREATE TABLE IF NOT EXISTS wave_stations(project TEXT,node TEXT,network TEXT,station_group TEXT,last_seen INTEGER,last_sample INTEGER DEFAULT 0,
 frames INTEGER DEFAULT 0, PRIMARY KEY(project,node));
CREATE TABLE IF NOT EXISTS wave_hours(project TEXT,hour INTEGER,node TEXT,channel TEXT,rate INTEGER,network TEXT,station_group TEXT,
 pending_since INTEGER DEFAULT 0,arrived INTEGER DEFAULT 0, retry_after INTEGER DEFAULT 0,
 relative TEXT DEFAULT '',sha TEXT DEFAULT '',mask BLOB,total INTEGER,missing INTEGER,unlocked INTEGER DEFAULT 0,
 duplicates INTEGER DEFAULT 0,conflicts INTEGER DEFAULT 0,correction_ns INTEGER DEFAULT 0, published INTEGER DEFAULT 0,error TEXT DEFAULT '',
 applied_batch INTEGER NOT NULL DEFAULT 0, retain_history INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(project,hour,node,channel,rate));
CREATE INDEX IF NOT EXISTS wave_hours_due ON wave_hours(project,pending_since,hour,arrived);
CREATE INDEX IF NOT EXISTS wave_hours_filter ON wave_hours(project,hour DESC,node);
CREATE INDEX IF NOT EXISTS wave_hours_station_rate ON wave_hours(project,node,hour DESC,rate);
CREATE INDEX IF NOT EXISTS wave_hours_file ON wave_hours(project,relative);
CREATE TABLE IF NOT EXISTS wave_batches(id INTEGER PRIMARY KEY AUTOINCREMENT,project TEXT,hour INTEGER,node TEXT,channel TEXT,rate INTEGER,payload BLOB);
CREATE INDEX IF NOT EXISTS wave_batches_trace ON wave_batches(project,hour,node,channel,rate,id);
CREATE INDEX IF NOT EXISTS wave_batches_live ON wave_batches(project,hour,id);
CREATE TABLE IF NOT EXISTS wave_segments(id TEXT PRIMARY KEY,committed_at INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS wave_raw_pending(project TEXT NOT NULL,digest TEXT NOT NULL,topic TEXT NOT NULL,payload BLOB NOT NULL,received INTEGER NOT NULL,raw_offset INTEGER NOT NULL DEFAULT 0,raw_count INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(project,digest));
CREATE TABLE IF NOT EXISTS wave_cleanup(relative TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS wave_payload_files(relative TEXT PRIMARY KEY);
` + ingestStatsSchema + `
CREATE TABLE IF NOT EXISTS wave_ingest_station_stats(minute INTEGER NOT NULL,station TEXT NOT NULL,
 stale INTEGER NOT NULL DEFAULT 0,invalid INTEGER NOT NULL DEFAULT 0,detail TEXT NOT NULL DEFAULT '',PRIMARY KEY(minute,station));
CREATE TABLE IF NOT EXISTS wave_live_paths(relative TEXT COLLATE NOCASE PRIMARY KEY,file_id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS wave_direct_hours(project TEXT NOT NULL,hour INTEGER NOT NULL,node TEXT NOT NULL,channel TEXT NOT NULL,rate INTEGER NOT NULL,
 network TEXT NOT NULL,station_group TEXT NOT NULL,relative TEXT NOT NULL,finalized INTEGER NOT NULL DEFAULT 0,
 archive_relative TEXT NOT NULL DEFAULT '',rename_to TEXT NOT NULL DEFAULT '',finalize_retry INTEGER NOT NULL DEFAULT 0,
 archived_storage INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(project,relative));
CREATE INDEX IF NOT EXISTS wave_direct_hours_due ON wave_direct_hours(project,finalized,hour);
CREATE TABLE IF NOT EXISTS sac_archive_moves(
 file_id TEXT PRIMARY KEY, project TEXT NOT NULL, base_relative TEXT NOT NULL, local_relative TEXT NOT NULL,
 hour INTEGER NOT NULL, target_id TEXT NOT NULL, target_root TEXT NOT NULL, target_relative TEXT NOT NULL,
 size INTEGER NOT NULL, source_mtime INTEGER NOT NULL, digest TEXT NOT NULL, local_removed INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS sac_archive_moves_target ON sac_archive_moves(target_id,local_removed);
CREATE TABLE IF NOT EXISTS sac_archive_roots(root TEXT PRIMARY KEY, marker TEXT NOT NULL);`

// migrateIngestStats drops the retired queue/spool tables and rebuilds the
// health table when it still carries the old ingest columns.
func migrateIngestStats(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, table := range []string{"wave_spool", "wave_live_cursor"} {
		if _, err := tx.Exec("DROP TABLE IF EXISTS " + table); err != nil {
			return err
		}
	}
	var legacy bool
	if err := tx.QueryRow(`SELECT EXISTS(SELECT 1 FROM pragma_table_info('wave_ingest_stats') WHERE name='spool_bytes')`).Scan(&legacy); err != nil {
		return err
	}
	var hasDetail bool
	if err := tx.QueryRow(`SELECT EXISTS(SELECT 1 FROM pragma_table_info('wave_ingest_station_stats') WHERE name='detail')`).Scan(&hasDetail); err != nil {
		return err
	}
	if !hasDetail {
		if _, err := tx.Exec(`ALTER TABLE wave_ingest_station_stats ADD COLUMN detail TEXT NOT NULL DEFAULT ''`); err != nil {
			return err
		}
	}
	if legacy {
		if _, err := tx.Exec(`ALTER TABLE wave_ingest_stats RENAME TO wave_ingest_stats_legacy`); err != nil {
			return err
		}
		if _, err := tx.Exec(ingestStatsSchema); err != nil {
			return err
		}
		if _, err := tx.Exec(`INSERT INTO wave_ingest_stats(minute,submitted,decoded,written,invalid,stale,dropped,
			acks_dropped,layout_deferred,layout_overflow,queue_bytes,push_max_ms,push_wait_ms)
			SELECT minute,submitted,decoded,written,invalid,stale,dropped,acks_dropped,layout_deferred,layout_overflow,
			spool_bytes,append_max_ms,0 FROM wave_ingest_stats_legacy`); err != nil {
			return err
		}
		if _, err := tx.Exec(`DROP TABLE wave_ingest_stats_legacy`); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func migrateDirectNames(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, column := range []string{"archive_relative", "rename_to", "finalize_retry", "archived_storage"} {
		var exists bool
		if err := tx.QueryRow(`SELECT EXISTS(SELECT 1 FROM pragma_table_info('wave_direct_hours') WHERE name=?)`, column).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			definition := ` TEXT NOT NULL DEFAULT ''`
			if column == "finalize_retry" || column == "archived_storage" {
				definition = ` INTEGER NOT NULL DEFAULT 0`
			}
			if _, err := tx.Exec(`ALTER TABLE wave_direct_hours ADD COLUMN ` + column + definition); err != nil {
				return err
			}
		}
	}
	if _, err := tx.Exec(`CREATE INDEX IF NOT EXISTS wave_direct_hours_names_due ON wave_direct_hours(project,hour)
		WHERE finalized=0 OR archive_relative=''`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE INDEX IF NOT EXISTS wave_direct_hours_storage_due ON wave_direct_hours(project,hour)
		WHERE finalized=1 AND rename_to='' AND archived_storage=0`); err != nil {
		return err
	}
	return tx.Commit()
}

func migrateHistory(db *sql.DB) error {
	for _, table := range []string{"wave_batches", "wave_raw_pending"} {
		var count int
		if err := db.QueryRow("SELECT COUNT(*) FROM pragma_table_info(?) WHERE name='payload_file'", table).Scan(&count); err != nil {
			return err
		}
		if count == 0 {
			if _, err := db.Exec("ALTER TABLE " + table + " ADD COLUMN payload_file TEXT NOT NULL DEFAULT ''"); err != nil {
				return err
			}
		}
		if _, err := db.Exec("CREATE INDEX IF NOT EXISTS " + table + "_payload_file ON " + table + "(payload_file) WHERE payload_file<>''"); err != nil {
			return err
		}
		if table == "wave_raw_pending" {
			for _, column := range []string{"raw_offset", "raw_count"} {
				if err := db.QueryRow("SELECT COUNT(*) FROM pragma_table_info(?) WHERE name=?", table, column).Scan(&count); err != nil {
					return err
				}
				if count == 0 {
					if _, err := db.Exec("ALTER TABLE " + table + " ADD COLUMN " + column + " INTEGER NOT NULL DEFAULT 0"); err != nil {
						return err
					}
				}
			}
		}
	}

	var timestampColumns int
	if err := db.QueryRow(`SELECT COUNT(*) FROM pragma_table_info('wave_segments') WHERE name='committed_at'`).Scan(&timestampColumns); err != nil {
		return err
	}
	if timestampColumns == 0 {
		if _, err := db.Exec(`ALTER TABLE wave_segments ADD COLUMN committed_at INTEGER NOT NULL DEFAULT 0`); err != nil {
			return err
		}
	}
	if _, err := db.Exec(`CREATE INDEX IF NOT EXISTS wave_segments_age ON wave_segments(committed_at)`); err != nil {
		return err
	}
	rows, err := db.Query(`SELECT name FROM pragma_table_info('wave_hours') WHERE name IN ('applied_batch','retain_history')`)
	if err != nil {
		return err
	}
	columns := map[string]bool{}
	for rows.Next() {
		var name string
		if err = rows.Scan(&name); err != nil {
			rows.Close()
			return err
		}
		columns[name] = true
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return err
	}
	if columns["applied_batch"] && columns["retain_history"] {
		return nil
	}
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if !columns["applied_batch"] {
		if _, err = tx.Exec(`ALTER TABLE wave_hours ADD COLUMN applied_batch INTEGER NOT NULL DEFAULT 0`); err != nil {
			return err
		}
	}
	if !columns["retain_history"] {
		if _, err = tx.Exec(`ALTER TABLE wave_hours ADD COLUMN retain_history INTEGER NOT NULL DEFAULT 0`); err != nil {
			return err
		}
		// An hour that was already exported by the old version may have lost
		// its earlier raw batches. Its verified SAC is still the merge base.
		if _, err = tx.Exec(`UPDATE wave_hours SET retain_history=1 WHERE relative=''`); err != nil {
			return err
		}
	}
	return tx.Commit()
}

type batch struct {
	Station    Station
	Encoded    []byte
	Correction int64
}
type reception struct {
	Station      Station
	Seen, Sample int64
	Frames       int
}
type segment struct {
	Groups           map[Key]*batch
	Nodes            map[string]reception
	Valid, Invalid   uint64
	bytes            int
	Deferred         []deferredRaw
	rawDigests       map[string]int
	AppliedRaw       []string
	deferredReceipts int
	deferredOverflow int
}

type deferredRaw struct {
	row                          int64
	digest, pendingDigest, topic string
	payload                      []byte
	received                     time.Time
	receipts                     int
}

func (s *segment) deferRaw(item message, station Station, received time.Time) {
	// The prefixed and unprefixed feeds can carry the same packet.
	key := sha256.Sum256(append([]byte(station.identity()+"\x00"), item.payload...))
	digest := hex.EncodeToString(key[:])
	if s.rawDigests == nil {
		s.rawDigests = make(map[string]int)
	}
	if index, exists := s.rawDigests[digest]; exists {
		s.Deferred[index].receipts++
		return
	}
	s.rawDigests[digest] = len(s.Deferred)
	s.Deferred = append(s.Deferred, deferredRaw{digest: digest, topic: item.topic, payload: item.payload, received: received, receipts: 1})
	s.bytes += len(item.payload)
}

func newSegment() *segment {
	return &segment{Groups: make(map[Key]*batch), Nodes: make(map[string]reception)}
}

func (s *segment) add(station Station, received time.Time, frames []Frame) {
	identity := station.identity()
	value := s.Nodes[identity]
	if received.Unix() >= value.Seen {
		value.Station = station
		value.Seen = received.Unix()
	}
	for _, frame := range frames {
		value.Sample = max(value.Sample, frame.Start.Unix())
		value.Frames++
		s.Valid++
		for _, p := range split(frame) {
			s.addPart(station, p)
		}
	}
	s.Nodes[identity] = value
}

func (s *segment) addPart(station Station, p Part) {
	s.bytes += 9 + 4*len(p.Samples)
	group := s.Groups[p.Key]
	if group == nil {
		group = &batch{Station: station}
		s.Groups[p.Key] = group
	}
	group.Correction = max(group.Correction, p.Correction)
	header := byte(0)
	if p.Locked {
		header = 1
	}
	group.Encoded = little.AppendUint32(group.Encoded, uint32(p.Index))
	group.Encoded = little.AppendUint32(group.Encoded, uint32(len(p.Samples)))
	group.Encoded = append(group.Encoded, header)
	for _, value := range p.Samples {
		group.Encoded = little.AppendUint32(group.Encoded, uint32(value))
	}
}

func (a *Archive) stage(ctx context.Context, id string, data *segment, now int64) (bool, error) {
	var committed bool
	if err := a.db.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM wave_segments WHERE id=?)`, id).Scan(&committed); err != nil {
		return false, err
	}
	if committed {
		return false, nil
	}
	packed, err := a.packStage(id, data)
	if err != nil {
		return false, err
	}
	keepPayload := false
	if packed != nil {
		defer func() {
			if keepPayload {
				return
			}
			root, err := os.OpenRoot(a.storage)
			if err == nil {
				_ = root.Remove(packed.relative)
				_ = root.Close()
			}
		}()
	}

	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	result, err := tx.Exec(`INSERT OR IGNORE INTO wave_segments(id,committed_at) VALUES(?,?)`, id, now)
	if err != nil {
		return false, err
	}
	inserted, err := result.RowsAffected()
	if err != nil || inserted == 0 {
		return false, err
	}
	if packed != nil {
		if _, err = tx.Exec(`INSERT OR IGNORE INTO wave_payload_files VALUES(?)`, packed.relative); err != nil {
			return false, err
		}
	}
	if _, err = tx.Exec(`INSERT OR IGNORE INTO projects(id,name) VALUES(?,?)`, a.project, a.project); err != nil {
		return false, err
	}
	stations, err := tx.Prepare(`INSERT INTO wave_stations VALUES(?,?,?,?,?,?,?) ON CONFLICT(project,node) DO UPDATE SET
	  network=CASE WHEN excluded.last_seen>=last_seen THEN excluded.network ELSE network END,
	  station_group=CASE WHEN excluded.last_seen>=last_seen THEN excluded.station_group ELSE station_group END,
	  last_seen=max(last_seen,excluded.last_seen),last_sample=max(last_sample,excluded.last_sample),frames=frames+excluded.frames`)
	if err != nil {
		return false, err
	}
	defer stations.Close()
	legacyStation, err := tx.Prepare(`SELECT node FROM wave_stations WHERE project=? AND node=? AND network=? AND station_group=?`)
	if err != nil {
		return false, err
	}
	defer legacyStation.Close()
	for identity, seen := range data.Nodes {
		station := seen.Station
		node, err := matchingLegacyNode(legacyStation, identity, a.project, station.Node, station.Network, station.Group)
		if err != nil {
			return false, err
		}
		if _, err = stations.Exec(a.project, node, station.Network, station.Group, seen.Seen, seen.Sample, seen.Frames); err != nil {
			return false, err
		}
	}
	hour, err := tx.Prepare(`INSERT INTO wave_hours(project,hour,node,channel,rate,network,station_group,pending_since,arrived,total,missing,correction_ns,retain_history)
	  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1) ON CONFLICT(project,hour,node,channel,rate) DO UPDATE SET
	  pending_since=CASE WHEN pending_since=0 THEN excluded.pending_since ELSE pending_since END,
	  arrived=excluded.arrived,correction_ns=max(correction_ns,excluded.correction_ns)`)
	if err != nil {
		return false, err
	}
	defer hour.Close()
	legacyHour, err := tx.Prepare(`SELECT node FROM wave_hours WHERE project=? AND hour=? AND node=? AND channel=? AND rate=? AND network=? AND station_group=?`)
	if err != nil {
		return false, err
	}
	defer legacyHour.Close()
	batch, err := tx.Prepare(`INSERT INTO wave_batches(project,hour,node,channel,rate,payload,payload_file) VALUES(?,?,?,?,?,?,?)`)
	if err != nil {
		return false, err
	}
	defer batch.Close()
	for k, v := range data.Groups {
		n := 3600 * k.Rate
		station := v.Station
		node, err := matchingLegacyNode(legacyHour, k.Node, a.project, k.Hour, station.Node, k.Channel, k.Rate, station.Network, station.Group)
		if err != nil {
			return false, err
		}
		if _, err = hour.Exec(a.project, k.Hour, node, k.Channel, k.Rate, station.Network, station.Group, now, now, n, n, v.Correction); err != nil {
			return false, err
		}
		payload, name := v.Encoded, ""
		if packed != nil {
			payload, name = packed.groups[k], packed.relative
		}
		if _, err = batch.Exec(a.project, k.Hour, node, k.Channel, k.Rate, payload, name); err != nil {
			return false, err
		}
	}
	if packed != nil && len(data.Deferred) > 0 {
		if _, err = tx.Exec(`INSERT OR IGNORE INTO wave_raw_pending(project,digest,topic,payload,received,payload_file,raw_offset,raw_count) VALUES(?,?,'',X'',?,?,?,?)`,
			a.project, "segment:"+id, now, packed.relative, packed.deferredOffset, packed.deferredCount); err != nil {
			return false, err
		}
	} else {
		for _, raw := range data.Deferred {
			if _, err = tx.Exec(`INSERT OR IGNORE INTO wave_raw_pending(project,digest,topic,payload,received,payload_file) VALUES(?,?,?,?,?,'')`,
				a.project, raw.digest, raw.topic, raw.payload, raw.received.Unix()); err != nil {
				return false, err
			}
		}
	}
	for _, digest := range data.AppliedRaw {
		if _, err = tx.Exec(`DELETE FROM wave_raw_pending WHERE project=? AND digest=?`, a.project, digest); err != nil {
			return false, err
		}
	}
	keepPayload = true
	if err := tx.Commit(); err != nil {
		return false, err
	}
	return true, nil
}

func (a *Archive) deferredAfter(ctx context.Context, lastRow int64) ([]deferredRaw, error) {
	rows, err := a.db.QueryContext(ctx, `SELECT rowid,digest,topic,payload,received,payload_file,raw_offset,raw_count FROM wave_raw_pending WHERE project=? AND rowid>? ORDER BY rowid LIMIT 1`, a.project, lastRow)
	if err != nil {
		return nil, err
	}
	type pendingRaw struct {
		row, offset, count  int64
		digest, topic, file string
		payload             []byte
		received            int64
	}
	var pending []pendingRaw
	for rows.Next() {
		var raw pendingRaw
		if err = rows.Scan(&raw.row, &raw.digest, &raw.topic, &raw.payload, &raw.received, &raw.file, &raw.offset, &raw.count); err != nil {
			rows.Close()
			return nil, err
		}
		pending = append(pending, raw)
	}
	err = errors.Join(rows.Err(), rows.Close())
	if err != nil {
		return nil, err
	}
	var records []deferredRaw
	for _, row := range pending {
		if row.count > 0 {
			batch, readErr := a.readDeferredRecords(row.file, row.offset, row.count)
			if readErr != nil {
				return nil, readErr
			}
			for i := range batch {
				batch[i].row = row.row
				batch[i].pendingDigest = row.digest
			}
			records = append(records, batch...)
			continue
		}
		payload, readErr := a.readPayload(row.file, row.payload)
		if readErr != nil {
			return nil, readErr
		}
		records = append(records, deferredRaw{
			row: row.row, digest: row.digest, pendingDigest: row.digest, topic: row.topic,
			payload: payload, received: time.Unix(row.received, 0),
		})
	}
	return records, nil
}

// Existing hours keep their original keys so their BLOBs can be repaired in place.
func matchingLegacyNode(stmt *sql.Stmt, identity string, args ...any) (string, error) {
	var node string
	err := stmt.QueryRow(args...).Scan(&node)
	if err == sql.ErrNoRows {
		return identity, nil
	}
	return node, err
}

func (a *Archive) pruneSegments(ctx context.Context, now time.Time) error {
	// An ingest retry reuses its ID immediately. Bound persisted retry markers.
	_, err := a.db.ExecContext(ctx, `DELETE FROM wave_segments WHERE id IN (SELECT id FROM wave_segments WHERE committed_at<? ORDER BY committed_at LIMIT 10000)`, now.Add(-24*time.Hour).Unix())
	return err
}

func applyBatch(samples []float32, mask []byte, q *quality, payload []byte) (bool, error) {
	changed := false
	for len(payload) > 0 {
		if len(payload) < 9 {
			return changed, io.ErrUnexpectedEOF
		}
		index, count := int(little.Uint32(payload[:4])), int(little.Uint32(payload[4:8]))
		locked := payload[8] != 0
		payload = payload[9:]
		if count < 1 || index > len(samples) || count > len(samples)-index || count > len(payload)/4 {
			return changed, io.ErrUnexpectedEOF
		}
		changed = merge(samples, mask, q, index, locked, payload[:4*count]) || changed
		payload = payload[4*count:]
	}
	return changed, nil
}
