package wave

import (
	"bufio"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"hash/crc32"
	"io"
	"log"
	"os"
	"path"
	"strings"
	"time"
)

// Older releases kept a batch of RAW packets in one immutable staging file.
// Expand one batch per transaction before starting collectors. Other legacy
// tables can reference the same file, so never remove it here.
func (a *Archive) migrateLegacyRaw() error {
	var cursor int64
	for {
		var name, digest string
		var offset, count int64
		err := a.db.QueryRow(`SELECT rowid,digest,payload_file,raw_offset,raw_count
			FROM wave_raw_pending WHERE project=? AND payload_file<>'' AND rowid>?
			ORDER BY rowid LIMIT 1`, a.project, cursor).Scan(&cursor, &digest, &name, &offset, &count)
		if errors.Is(err, sql.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		records, err := a.readLegacyRaw(name, offset, count)
		if err != nil {
			log.Printf("legacy RAW migration deferred for %q (%d records), keeping original for next startup: %v", name, count, err)
			continue
		}
		if err := a.importLegacyRaw(digest, name, records); err != nil {
			return fmt.Errorf("migrate RAW %q: %w", name, err)
		}
	}
}

func (a *Archive) importLegacyRaw(digest, name string, records []deferredRaw) error {
	tx, err := a.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	// raw_count=1 distinguishes imported rows from new inline packets.
	// Legacy backlog has already been accepted and has a separate budget.
	stmt, err := tx.Prepare(`INSERT INTO wave_raw_pending(project,digest,topic,payload,received,raw_count)
		VALUES(?,?,?,?,?,1) ON CONFLICT(project,digest) DO NOTHING`)
	if err != nil {
		return err
	}
	defer stmt.Close()
	for _, r := range records {
		if _, err := stmt.Exec(a.project, r.digest, r.topic, r.payload, r.received.Unix()); err != nil {
			return err
		}
	}
	if _, err := tx.Exec("DELETE FROM wave_raw_pending WHERE project=? AND digest=? AND payload_file=?", a.project, digest, name); err != nil {
		return err
	}
	return tx.Commit()
}

func (a *Archive) readLegacyRaw(name string, offset, count int64) ([]deferredRaw, error) {
	if offset < 0 || count < 1 || count > 16384 || path.Clean(name) != name ||
		!strings.HasPrefix(name, path.Join(".wave-stage", a.project)+"/") || strings.Contains(name, "\\") {
		return nil, errors.New("invalid RAW staging reference")
	}
	root, err := os.OpenRoot(a.storage)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	f, err := root.Open(name)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	if _, err = f.Seek(offset, io.SeekStart); err != nil {
		return nil, err
	}
	reader := bufio.NewReader(f)
	records := make([]deferredRaw, 0, count)
	for range count {
		var header [8]byte
		if _, err := io.ReadFull(reader, header[:]); err != nil {
			return nil, err
		}
		const fixed = 32 + 8 + 2 + 4 // SHA-256, Unix nanos, topic and payload lengths
		size := little.Uint32(header[:4])
		if size <= fixed+rawPacketBytes || size > fixed+256+rawPacketBytes {
			return nil, errors.New("invalid RAW record size")
		}
		body := make([]byte, size)
		if _, err := io.ReadFull(reader, body); err != nil {
			return nil, err
		}
		end := fixed + int(little.Uint16(body[40:42]))
		if crc32.Checksum(body, castagnoli) != little.Uint32(header[4:]) ||
			little.Uint32(body[42:46]) != rawPacketBytes || end+rawPacketBytes != len(body) {
			return nil, errors.New("invalid RAW record checksum or lengths")
		}
		r := deferredRaw{digest: hex.EncodeToString(body[:32]), topic: string(body[fixed:end]),
			payload: body[end:], received: time.Unix(0, int64(little.Uint64(body[32:40])))}
		station, ok := Address(r.topic)
		if !ok || !IsWavePacket(r.payload) || rawDigest(station, r.payload) != r.digest {
			return nil, errors.New("invalid RAW packet or digest")
		}
		records = append(records, r)
	}
	return records, nil
}
