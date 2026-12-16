package wave

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"time"
)

const ingestStatsSchema = `CREATE TABLE IF NOT EXISTS wave_ingest_stats(minute INTEGER PRIMARY KEY,submitted INTEGER NOT NULL DEFAULT 0,
 decoded INTEGER NOT NULL DEFAULT 0,written INTEGER NOT NULL DEFAULT 0,invalid INTEGER NOT NULL DEFAULT 0,
 stale INTEGER NOT NULL DEFAULT 0,dropped INTEGER NOT NULL DEFAULT 0,acks_dropped INTEGER NOT NULL DEFAULT 0,
 layout_deferred INTEGER NOT NULL DEFAULT 0,layout_overflow INTEGER NOT NULL DEFAULT 0,
 queue_bytes INTEGER NOT NULL DEFAULT 0,push_max_ms INTEGER NOT NULL DEFAULT 0,push_wait_ms INTEGER NOT NULL DEFAULT 0);`

const schema = `
CREATE TABLE IF NOT EXISTS wave_station_times(project TEXT,node TEXT,seen_ns INTEGER NOT NULL,sample_ns INTEGER NOT NULL,
 PRIMARY KEY(project,node));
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
CREATE TABLE IF NOT EXISTS wave_raw_pending(project TEXT NOT NULL,digest TEXT NOT NULL,topic TEXT NOT NULL,payload BLOB NOT NULL,received INTEGER NOT NULL,raw_offset INTEGER NOT NULL DEFAULT 0,raw_count INTEGER NOT NULL DEFAULT 0,payload_file TEXT NOT NULL DEFAULT '',PRIMARY KEY(project,digest));
CREATE INDEX IF NOT EXISTS wave_raw_pending_payload_file ON wave_raw_pending(payload_file) WHERE payload_file<>'';
CREATE TABLE IF NOT EXISTS wave_cleanup(relative TEXT PRIMARY KEY);
` + ingestStatsSchema + `
CREATE TABLE IF NOT EXISTS wave_frame_cache_stats(minute INTEGER PRIMARY KEY,bytes INTEGER NOT NULL,
 capacity_bytes INTEGER NOT NULL,packets INTEGER NOT NULL,span_seconds INTEGER NOT NULL,
 evicted INTEGER NOT NULL,replayed_windows INTEGER NOT NULL,checked_windows INTEGER NOT NULL,gaps INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS wave_ingest_station_stats(minute INTEGER NOT NULL,station TEXT NOT NULL,
 stale INTEGER NOT NULL DEFAULT 0,invalid INTEGER NOT NULL DEFAULT 0,detail TEXT NOT NULL DEFAULT '',empty_payload INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(minute,station));
CREATE TABLE IF NOT EXISTS wave_live_paths(relative TEXT COLLATE NOCASE PRIMARY KEY,file_id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS wave_direct_hours(project TEXT NOT NULL,hour INTEGER NOT NULL,node TEXT NOT NULL,channel TEXT NOT NULL,rate INTEGER NOT NULL,
 network TEXT NOT NULL,station_group TEXT NOT NULL,relative TEXT NOT NULL,finalized INTEGER NOT NULL DEFAULT 0,
 archive_relative TEXT NOT NULL DEFAULT '',rename_to TEXT NOT NULL DEFAULT '',finalize_retry INTEGER NOT NULL DEFAULT 0,
 archived_storage INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(project,relative));
CREATE INDEX IF NOT EXISTS wave_direct_hours_due ON wave_direct_hours(project,finalized,hour);
CREATE INDEX IF NOT EXISTS wave_direct_hours_storage_due ON wave_direct_hours(project,hour) WHERE finalized=1 AND rename_to='' AND archived_storage=0;
CREATE TABLE IF NOT EXISTS sac_archive_moves(
 file_id TEXT PRIMARY KEY, project TEXT NOT NULL, base_relative TEXT NOT NULL, local_relative TEXT NOT NULL,
 hour INTEGER NOT NULL, target_id TEXT NOT NULL, target_root TEXT NOT NULL, target_relative TEXT NOT NULL,
 size INTEGER NOT NULL, source_mtime INTEGER NOT NULL, digest TEXT NOT NULL, local_removed INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS sac_archive_moves_target ON sac_archive_moves(target_id,local_removed);
CREATE TABLE IF NOT EXISTS sac_archive_cleanup(
 target_id TEXT NOT NULL, target_root TEXT NOT NULL, target_relative TEXT NOT NULL,
 hour INTEGER NOT NULL, size INTEGER NOT NULL, digest TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(target_root,target_relative));
CREATE INDEX IF NOT EXISTS sac_archive_cleanup_target ON sac_archive_cleanup(target_root);
CREATE TABLE IF NOT EXISTS sac_archive_roots(root TEXT PRIMARY KEY, marker TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sac_archive_volumes(root TEXT PRIMARY KEY, identity TEXT NOT NULL);`

type batch struct {
	Station    Station
	Encoded    []byte
	Correction int64
}
type reception struct {
	Station          Station
	SeenNS, SampleNS int64
	Frames           int
}
type segment struct {
	reports          map[Key]*WriteReport
	Groups           map[Key]*batch
	Nodes            map[string]reception
	bytes            int
	Deferred         []deferredRaw
	rawDigests       map[string]int
	AppliedRaw       []string
	rawReplay        []rawReplay
	failedWrites     map[string]map[string]struct{}
	retryingWrites   bool
	deferredReceipts int
	deferredOverflow int
}

type deferredRaw struct {
	digest, topic string
	payload       []byte
	received      time.Time
	receipts      int
	overflow      bool
}

func rawDigest(station Station, payload []byte) string {
	// The prefixed and unprefixed feeds can carry the same packet.
	key := sha256.Sum256(append([]byte(station.identity()+"\x00"), payload...))
	return hex.EncodeToString(key[:])
}
func (s *segment) deferRaw(item message, station Station, received time.Time) string {
	digest := rawDigest(station, item.payload)
	if s.rawDigests == nil {
		s.rawDigests = make(map[string]int)
	}
	if index, exists := s.rawDigests[digest]; exists {
		s.Deferred[index].receipts++
		return digest
	}
	s.rawDigests[digest] = len(s.Deferred)
	s.Deferred = append(s.Deferred, deferredRaw{digest: digest, topic: item.topic, payload: item.payload, received: received, receipts: 1})
	s.bytes += len(item.payload)
	return digest
}

func newSegment() *segment {
	return &segment{Groups: make(map[Key]*batch), Nodes: make(map[string]reception)}
}

func (s *segment) add(station Station, received time.Time, frames []Frame) {
	s.noteReception(station, received, frames)
	for _, frame := range frames {
		for _, p := range split(frame) {
			s.addPart(station, p)
		}
	}
}

func (s *segment) noteReception(station Station, received time.Time, frames []Frame) {
	identity := station.identity()
	value := s.Nodes[identity]
	if received.UnixNano() >= value.SeenNS {
		value.Station = station
		value.SeenNS = received.UnixNano()
	}
	for _, frame := range frames {
		last := frame.Start
		if len(frame.Samples) > 1 {
			last = last.Add(SampleOffset(len(frame.Samples)-1, frame.Rate))
		}
		value.SampleNS = max(value.SampleNS, last.UnixNano())
		value.Frames++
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

// Keep legacy seconds for existing readers. Exact timestamps share the same transaction.
func (a *Archive) writeStations(ctx context.Context, tx *sql.Tx, data *segment) error {
	stations, err := tx.PrepareContext(ctx, `INSERT INTO wave_stations VALUES(?,?,?,?,?,?,?) ON CONFLICT(project,node) DO UPDATE SET
		network=CASE WHEN excluded.last_seen>=last_seen THEN excluded.network ELSE network END,
		station_group=CASE WHEN excluded.last_seen>=last_seen THEN excluded.station_group ELSE station_group END,
		last_seen=max(last_seen,excluded.last_seen),last_sample=max(last_sample,excluded.last_sample),frames=frames+excluded.frames`)
	if err != nil {
		return err
	}
	defer stations.Close()
	precise, err := tx.PrepareContext(ctx, `INSERT INTO wave_station_times VALUES(?,?,?,?) ON CONFLICT(project,node) DO UPDATE SET
    seen_ns=max(seen_ns,excluded.seen_ns),sample_ns=max(sample_ns,excluded.sample_ns)`)
	if err != nil {
		return err
	}
	defer precise.Close()
	for identity, seen := range data.Nodes {
		if _, err := precise.ExecContext(ctx, a.project, identity, seen.SeenNS, seen.SampleNS); err != nil {
			return err
		}
		station := seen.Station
		if _, err := stations.ExecContext(ctx, a.project, identity, station.Network, station.Group, seen.SeenNS/int64(time.Second), seen.SampleNS/int64(time.Second), seen.Frames); err != nil {
			return err
		}
	}

	return nil
}
