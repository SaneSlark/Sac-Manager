package wave

import (
	"context"
	"fmt"
	"log"
	"math/bits"
	"os"
	"strings"
	"sync/atomic"
	"time"

	"sacmanager/internal/broker"
	"sacmanager/internal/sac"
)

const (
	diagnosticInterval = 100 * time.Millisecond
	diagnosticHistory  = 400
	gapReportDelay     = 1500 * time.Millisecond
	gapReportMin       = 8
	maxGapStations     = 4096
)

type ingestDiagnostics struct {
	sampleIngress  func() broker.IngressStats
	gaps           chan liveGap
	written        atomic.Uint64
	writing        atomic.Bool
	lostNotices    atomic.Uint64
	wireFrames     chan wireFrame
	frameSpans     chan frameSpan
	lostWireFrames atomic.Uint64
	lostFrameSpans atomic.Uint64
}

type liveGap struct {
	station    string
	start, end time.Time
	observed   time.Time
	key        Key
	from, to   int
}

type gapGroup struct {
	firstSeen time.Time
	stations  map[string]struct{}
	examples  []string
	ranges    []liveGap
}

type ingestSnapshot struct {
	at                           time.Time
	ingress                      broker.IngressStats
	enqueued, dequeued, rejected uint64
	written                      uint64
	queueBytes                   int64
	writing                      bool
}

type ingestTimeline struct {
	snapshots [diagnosticHistory]ingestSnapshot
	next      int
	count     int
}

// EnableDiagnostics is called before Submit or Run. The independent sampler and the
// bounded gap channel keep log I/O out of the MQTT callback and SAC writer.
func (c *Collector) EnableDiagnostics(sampleIngress func() broker.IngressStats) {
	diag := &ingestDiagnostics{
		sampleIngress: sampleIngress, gaps: make(chan liveGap, 4096),
		wireFrames: make(chan wireFrame, 8192), frameSpans: make(chan frameSpan, 8192),
	}
	c.diagnostics = diag
	c.archive.noteLiveGap = diag.noteGap
	c.archive.noteLiveWrite = diag.noteWrite
}

func (d *ingestDiagnostics) noteGap(key Key, from, to int) {
	duration := time.Duration(to-from) * time.Second / time.Duration(key.Rate)
	if duration < diagnosticInterval || duration > 2*time.Second {
		return
	}
	observed := time.Now()
	hour := time.Unix(key.Hour, 0)
	end := hour.Add(time.Duration(to) * time.Second / time.Duration(key.Rate))
	if lag := observed.Sub(end); lag > realtimeWindow || lag < -realtimeClockLead {
		return
	}
	gap := liveGap{
		station: key.Node, start: hour.Add(time.Duration(from) * time.Second / time.Duration(key.Rate)),
		end: end, observed: observed,
		key: key, from: from, to: to,
	}
	select {
	case d.gaps <- gap:
	default:
		d.lostNotices.Add(1)
	}
}

func (c *Collector) recordWritten(count uint64) {
	if count > 0 {
		c.lastWritten.Store(time.Now().UnixNano())
	}
	c.written.Add(count)
	if c.diagnostics != nil {
		c.diagnostics.written.Add(count)
	}
}

func (c *Collector) applyDirect(ctx context.Context, root *os.Root, data *segment) error {
	c.writeSince.Store(time.Now().UnixNano())
	defer c.writeSince.Store(0)
	if c.diagnostics != nil {
		c.diagnostics.writing.Store(true)
		defer c.diagnostics.writing.Store(false)
	}
	return c.archive.applyDirect(ctx, root, data)
}

func (d *ingestDiagnostics) run(ctx context.Context, c *Collector) {
	log.Printf("SAC gap diagnostics enabled: sample interval=%s, report threshold=%d stations, frame history=%d ranges", diagnosticInterval, gapReportMin, frameHistorySize)
	ticker := time.NewTicker(diagnosticInterval)
	defer ticker.Stop()
	var timeline ingestTimeline
	var frames frameHistory
	var lastReport time.Time
	pending := make(map[time.Time]*gapGroup)
	snapshot := func() ingestSnapshot {
		ingress := d.sampleIngress()
		enqueued, dequeued, rejected, queueBytes := c.queue.diagnosticCounts()
		return ingestSnapshot{
			at: time.Now(), ingress: ingress, enqueued: enqueued, dequeued: dequeued,
			rejected: rejected, written: d.written.Load(), queueBytes: queueBytes, writing: d.writing.Load(),
		}
	}
	timeline.add(snapshot())
	for {
		select {
		case <-ctx.Done():
			return
		case notice := <-d.gaps:
			addLiveGap(pending, notice)
		case packet := <-d.wireFrames:
			frames.addWire(packet)
		case span := <-d.frameSpans:
			frames.add(span)
		case <-ticker.C:
			current := snapshot()
			timeline.add(current)
			slot, group := readyLiveGap(pending, current.at)
			if group == nil || current.at.Sub(lastReport) < 2*time.Second {
				continue
			}
			lastReport = current.at
			log.Printf("SAC shared gap (before late backfill) sample_bjt=%s slot_ms=%d stations=%d%s examples=%q first_seen_bjt=%s diagnostic_notices_lost_total=%d",
				diagnosticTime(slot), diagnosticInterval.Milliseconds(), len(group.stations), gapCountSuffix(len(group.stations)),
				strings.Join(group.examples, ","), diagnosticTime(group.firstSeen), d.lostNotices.Load())
			timeline.logNear("sample", slot)
			if lag := group.firstSeen.Sub(slot); lag < -time.Second || lag > time.Second {
				timeline.logNear("observation", group.firstSeen)
			}
			d.logFrameCoverage(&frames, group.ranges)
		}
	}
}

func gapCountSuffix(count int) string {
	if count == maxGapStations {
		return "+"
	}
	return ""
}

func addLiveGap(pending map[time.Time]*gapGroup, gap liveGap) {
	start := gap.start.Truncate(diagnosticInterval)
	if start.Before(gap.start) {
		start = start.Add(diagnosticInterval)
	}
	for slot := start; !slot.Add(diagnosticInterval).After(gap.end); slot = slot.Add(diagnosticInterval) {
		group := pending[slot]
		if group == nil {
			group = &gapGroup{firstSeen: gap.observed, stations: make(map[string]struct{})}
			pending[slot] = group
		}
		if _, exists := group.stations[gap.station]; exists || len(group.stations) >= maxGapStations {
			continue
		}
		group.stations[gap.station] = struct{}{}
		if len(group.examples) < 5 {
			group.examples = append(group.examples, gap.station)
			group.ranges = append(group.ranges, gap)
		}
	}
}

func readyLiveGap(pending map[time.Time]*gapGroup, now time.Time) (time.Time, *gapGroup) {
	var peak time.Time
	var selected *gapGroup
	for slot, group := range pending {
		if now.Sub(group.firstSeen) < gapReportDelay {
			continue
		}
		delete(pending, slot)
		if len(group.stations) < gapReportMin {
			continue
		}
		if selected == nil || len(group.stations) > len(selected.stations) ||
			(len(group.stations) == len(selected.stations) && slot.Before(peak)) {
			peak, selected = slot, group
		}
	}
	return peak, selected
}

func (t *ingestTimeline) add(sample ingestSnapshot) {
	t.snapshots[t.next] = sample
	t.next = (t.next + 1) % len(t.snapshots)
	t.count = min(t.count+1, len(t.snapshots))
}

func diagnosticTime(stamp time.Time) string {
	return stamp.In(sac.China).Format("2006-01-02T15:04:05.000Z07:00")
}

func (t *ingestTimeline) logNear(window string, center time.Time) {
	var rows strings.Builder
	start, end := center.Add(-time.Second), center.Add(time.Second)
	oldest := (t.next + len(t.snapshots) - t.count) % len(t.snapshots)
	for i := 1; i < t.count; i++ {
		previous := t.snapshots[(oldest+i-1)%len(t.snapshots)]
		current := t.snapshots[(oldest+i)%len(t.snapshots)]
		if current.at.Before(start) || previous.at.After(end) {
			continue
		}
		if rows.Len() > 0 {
			rows.WriteByte(';')
		}
		fmt.Fprintf(&rows, "%+d,%d,%d,%d,%d,%d,%d,%d,%d,%t,%d,%d,%d",
			previous.at.Sub(center).Milliseconds(), current.at.Sub(previous.at).Milliseconds(),
			current.ingress.Publishes-previous.ingress.Publishes, current.ingress.Callbacks-previous.ingress.Callbacks,
			current.enqueued-previous.enqueued, current.dequeued-previous.dequeued,
			current.rejected-previous.rejected, current.written-previous.written, current.queueBytes, current.writing,
			current.ingress.TransportBytes-previous.ingress.TransportBytes,
			current.ingress.CallbackPeak.Microseconds(), current.ingress.CallbackActive.Microseconds())
	}
	log.Printf("MQTT gap timeline window=%s center_bjt=%s columns=offset_ms,elapsed_ms,publish_read,publish_callback,enqueued,dequeued,queue_rejected,written,queue_bytes,sac_busy,transport_read_bytes,callback_peak_us,callback_active_us rows=%q",
		window, diagnosticTime(center), rows.String())
}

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

func (h *frameHistory) addWire(packet wireFrame) {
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
		stamp, rate, channel, err := miniSEEDPosition(body)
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
	for bit, channel := range rawChannels {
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
