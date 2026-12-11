package wave

import (
	"log"
	"math/bits"
	"time"
)

const frameHistorySize = 64 * 1024

type frameStages uint8

const (
	frameReceived frameStages = 1 << iota
	frameEnqueued
	frameDecoded
	frameWritten
)

// A diagnostic only copies the fixed headers. Parsing and gap correlation
// happen in the diagnostics worker, outside the MQTT callback.
type wireFrame struct {
	topic string
	size  int
	flags frameStages
	bytes [8 + 44]byte
}

type frameSpan struct {
	key      Key
	from, to int
	flags    frameStages
	observed time.Time
}

type frameHistory struct {
	spans [frameHistorySize]frameSpan
	next  int
	count int
}

func (d *ingestDiagnostics) notePacket(topic string, payload []byte, enqueued bool) {
	if len(payload) < 8+44 || payload[0] != 0x55 || (payload[1] != 0 && payload[1] != 0x80) {
		return
	}
	packet := wireFrame{topic: topic, size: len(payload), flags: frameReceived}
	if enqueued {
		packet.flags |= frameEnqueued
	}
	copy(packet.bytes[:], payload)
	select {
	case d.wireFrames <- packet:
	default:
		d.lostWireFrames.Add(1)
	}
}

func (d *ingestDiagnostics) noteFrame(span frameSpan) {
	span.key.Node = stationNode(span.key.Node)
	select {
	case d.frameSpans <- span:
	default:
		d.lostFrameSpans.Add(1)
	}
}

func (d *ingestDiagnostics) noteDecoded(frames []Frame) {
	for _, frame := range frames {
		framePositions(frame.Station.Node, frame.Channel, frame.Start, frame.Rate, len(frame.Samples), frameDecoded, d.noteFrame)
	}
}

func (d *ingestDiagnostics) noteWrite(key Key, from, to int) {
	d.noteFrame(frameSpan{key: key, from: from, to: to, flags: frameWritten})
}

func (h *frameHistory) add(span frameSpan) {
	span.observed = time.Now()
	h.spans[h.next] = span
	h.next = (h.next + 1) % len(h.spans)
	h.count = min(h.count+1, len(h.spans))
}

func (h *frameHistory) addWire(packet wireFrame, mapping string) {
	station, ok := Address(packet.topic)
	if !ok || int(little.Uint16(packet.bytes[4:6])) != packet.size-8 {
		return
	}
	body := packet.bytes[8:]
	if body[0] == 'M' && body[1] == 'S' && body[2] == 3 {
		sid := int(body[33])
		count := int(little.Uint32(body[24:28]))
		// Apply structural bounds independently of CRC, checksum and decoding.
		offset := 40 + sid + int(little.Uint16(body[34:36]))
		length := int(little.Uint32(body[36:40]))
		if (sid != 4 && sid != 16) || body[15] != 11 || length < 16 || length%4 != 0 ||
			length != packet.size-8-offset || count < 1 || count > (length/4-2-(length+63)/64)*7 {
			return
		}
		stamp, rate, channel, err := miniSEEDPosition(body, mapping)
		if err == nil {
			framePositions(station.Node, channel, stamp, rate, count, packet.flags, h.add)
		}
		return
	}
	if packet.size != rawPacketBytes {
		return
	}
	stamp, rate, err := rawPosition(body)
	if err != nil {
		return
	}
	count := 384 / bits.OnesCount8(body[8]&7)
	for bit, channel := range rawChannels(mapping) {
		if body[8]&(1<<bit) != 0 {
			framePositions(station.Node, channel, stamp, rate, count, packet.flags, h.add)
		}
	}
}

func framePositions(node, channel string, start time.Time, rate, count int, flags frameStages, record func(frameSpan)) {
	hour, index, _ := sampleGrid(start, rate)
	limit := rate * 3600
	for count > 0 {
		if index == limit {
			hour = hour.Add(time.Hour)
			index = 0
		}
		points := min(count, limit-index)
		record(frameSpan{key: Key{hour.Unix(), node, channel, rate}, from: index, to: index + points, flags: flags})
		count -= points
		index += points
	}
}

func (h *frameHistory) coverage(gap liveGap) [4]int {
	key := gap.key
	key.Node = stationNode(key.Node)
	covered := make([]frameStages, gap.to-gap.from)
	first := (h.next + len(h.spans) - h.count) % len(h.spans)
	for i := range h.count {
		span := h.spans[(first+i)%len(h.spans)]
		if span.key != key {
			continue
		}
		for index := max(span.from, gap.from); index < min(span.to, gap.to); index++ {
			covered[index-gap.from] |= span.flags
		}
	}
	var totals [4]int
	for _, flags := range covered {
		for stage := range totals {
			if flags&(1<<stage) != 0 {
				totals[stage]++
			}
		}
	}
	return totals
}

func (d *ingestDiagnostics) logFrameCoverage(history *frameHistory, examples []liveGap) {
	since := "none"
	if history.count != 0 {
		first := (history.next + len(history.spans) - history.count) % len(history.spans)
		since = diagnosticTime(history.spans[first].observed)
	}
	for _, gap := range examples {
		counts := history.coverage(gap)
		log.Printf("SAC gap frame coverage station=%s channel=%s rate=%d from_bjt=%s points=%d mqtt_header=%d enqueued=%d decoded=%d sac_write=%d trace_since_bjt=%s trace_pending=%d trace_lost_headers_total=%d trace_lost_ranges_total=%d",
			gap.key.Node, gap.key.Channel, gap.key.Rate, diagnosticTime(gap.start), gap.to-gap.from,
			counts[0], counts[1], counts[2], counts[3], since,
			len(d.wireFrames)+len(d.frameSpans), d.lostWireFrames.Load(), d.lostFrameSpans.Load())
	}
}
