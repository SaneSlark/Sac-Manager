package wave

import (
	"bufio"
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"hash/crc32"
	"io"
	"os"
	"path"
	"sort"
	"time"
)

const maxTopicBytes = 256

type packedStage struct {
	relative       string
	groups         map[Key][]byte
	deferredOffset int64
	deferredCount  int
}

// Decoded staging bytes are immutable; the catalog only records their location.
func (a *Archive) packStage(id string, data *segment) (*packedStage, error) {
	if !a.filePayloads || len(data.Groups)+len(data.Deferred) == 0 {
		return nil, nil
	}
	dir := path.Join(".wave-stage", a.project, id[:2])
	location := path.Join(dir, id+".bin")
	root, err := os.OpenRoot(a.storage)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	if err = root.MkdirAll(dir, 0750); err != nil {
		return nil, err
	}
	// A retry uses the same immutable packet batch and replaces only its own staging file.
	temp := location + ".tmp"
	file, err := root.OpenFile(temp, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0640)
	if err != nil {
		return nil, err
	}
	defer root.Remove(temp)
	packed := &packedStage{relative: location, groups: make(map[Key][]byte, len(data.Groups))}
	var offset uint64
	write := func(payload []byte) ([]byte, error) {
		ref := little.AppendUint64(nil, offset)
		ref = little.AppendUint32(ref, uint32(len(payload)))
		ref = little.AppendUint32(ref, crc32.Checksum(payload, castagnoli))
		n, err := file.Write(payload)
		offset += uint64(n)
		return ref, err
	}
	keys := make([]Key, 0, len(data.Groups))
	for key := range data.Groups {
		keys = append(keys, key)
	}
	sort.Slice(keys, func(i, j int) bool {
		a, b := keys[i], keys[j]
		if a.Hour != b.Hour {
			return a.Hour < b.Hour
		}
		if a.Node != b.Node {
			return a.Node < b.Node
		}
		if a.Channel != b.Channel {
			return a.Channel < b.Channel
		}
		return a.Rate < b.Rate
	})
	for _, k := range keys {
		packed.groups[k], err = write(data.Groups[k].Encoded)
		if err != nil {
			file.Close()
			return nil, err
		}
	}
	packed.deferredOffset = int64(offset)
	for _, raw := range data.Deferred {
		record, err := encodeDeferredRecord(raw)
		if err != nil {
			file.Close()
			return nil, err
		}
		_, err = write(record)
		if err != nil {
			file.Close()
			return nil, err
		}
		packed.deferredCount++
	}
	if err = errors.Join(file.Sync(), file.Close()); err != nil {
		return nil, err
	}
	if err = root.Rename(temp, location); err != nil {
		return nil, err
	}
	if err = syncStorageDir(root, dir); err != nil {
		return nil, err
	}
	return packed, nil
}

func encodeDeferredRecord(raw deferredRaw) ([]byte, error) {
	digest, err := hex.DecodeString(raw.digest)
	if err != nil || len(digest) != 32 || len(raw.topic) == 0 || len(raw.topic) > maxTopicBytes || len(raw.payload) > MaxPacket {
		return nil, fmt.Errorf("invalid deferred MQTT packet")
	}
	body := append([]byte(nil), digest...)
	body = little.AppendUint64(body, uint64(raw.received.UnixNano()))
	body = little.AppendUint16(body, uint16(len(raw.topic)))
	body = little.AppendUint32(body, uint32(len(raw.payload)))
	body = append(body, raw.topic...)
	body = append(body, raw.payload...)
	record := little.AppendUint32(nil, uint32(len(body)))
	record = little.AppendUint32(record, crc32.Checksum(body, castagnoli))
	return append(record, body...), nil
}

func (a *Archive) readDeferredRecords(relative string, offset int64, count int64) ([]deferredRaw, error) {
	if offset < 0 || count < 1 || count > 16384 {
		return nil, fmt.Errorf("invalid deferred MQTT segment bounds")
	}
	root, err := os.OpenRoot(a.storage)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	file, err := root.Open(relative)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	if _, err = file.Seek(offset, io.SeekStart); err != nil {
		return nil, err
	}
	reader := bufio.NewReader(file)
	records := make([]deferredRaw, 0, count)
	for i := int64(0); i < count; i++ {
		var header [8]byte
		if _, err = io.ReadFull(reader, header[:]); err != nil {
			return nil, err
		}
		size := int(little.Uint32(header[:4]))
		if size < 46 || size > 46+maxTopicBytes+MaxPacket {
			return nil, fmt.Errorf("invalid deferred MQTT record size %d", size)
		}
		body := make([]byte, size)
		if _, err = io.ReadFull(reader, body); err != nil {
			return nil, err
		}
		if crc32.Checksum(body, castagnoli) != little.Uint32(header[4:]) {
			return nil, errors.New("deferred MQTT record checksum mismatch")
		}
		topicLength := int(little.Uint16(body[40:42]))
		payloadLength := int(little.Uint32(body[42:46]))
		if topicLength == 0 || topicLength > maxTopicBytes || payloadLength > MaxPacket || topicLength+payloadLength != len(body)-46 {
			return nil, errors.New("invalid deferred MQTT record fields")
		}
		records = append(records, deferredRaw{
			digest: hex.EncodeToString(body[:32]), topic: string(body[46 : 46+topicLength]),
			payload:  append([]byte(nil), body[46+topicLength:]...),
			received: time.Unix(0, int64(little.Uint64(body[32:40]))),
		})
	}
	return records, nil
}

func (a *Archive) readPayload(relative string, value []byte) ([]byte, error) {
	if relative == "" {
		return value, nil
	}
	if len(value) != 16 {
		return nil, fmt.Errorf("invalid waveform staging reference")
	}
	root, err := os.OpenRoot(a.storage)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	file, err := root.Open(relative)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	return readPayloadSection(file, relative, value)
}

func readPayloadSection(file *os.File, relative string, value []byte) ([]byte, error) {
	size := little.Uint32(value[8:12])
	if size > 128*1024*1024 {
		return nil, fmt.Errorf("waveform staging record too large")
	}
	result := make([]byte, int(size))
	if _, err := file.ReadAt(result, int64(little.Uint64(value[:8]))); err != nil {
		return nil, err
	}
	if crc32.Checksum(result, castagnoli) != little.Uint32(value[12:]) {
		return nil, fmt.Errorf("waveform staging checksum mismatch: %s", relative)
	}
	return result, nil
}

func (a *Archive) cleanupPayloads(ctx context.Context) error {
	if !a.filePayloads {
		return nil
	}
	rows, err := a.reader.QueryContext(ctx, `SELECT relative FROM wave_payload_files p
  WHERE NOT EXISTS(SELECT 1 FROM wave_batches b WHERE b.payload_file=p.relative AND b.payload_file<>'')
  AND NOT EXISTS(SELECT 1 FROM wave_raw_pending r WHERE r.payload_file=p.relative AND r.payload_file<>'')
  LIMIT 64`)
	if err != nil {
		return err
	}
	var names []string
	for rows.Next() {
		var name string
		if err = rows.Scan(&name); err != nil {
			rows.Close()
			return err
		}
		names = append(names, name)
	}
	if err = errors.Join(rows.Err(), rows.Close()); err != nil || len(names) == 0 {
		return err
	}
	root, err := os.OpenRoot(a.storage)
	if err != nil {
		return err
	}
	defer root.Close()
	for _, name := range names {
		if err = root.Remove(name); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
	}
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, name := range names {
		if _, err = tx.ExecContext(ctx, `DELETE FROM wave_payload_files WHERE relative=?`, name); err != nil {
			return err
		}
	}
	return tx.Commit()
}
