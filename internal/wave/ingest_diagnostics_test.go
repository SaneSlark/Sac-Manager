package wave

import (
	"context"
	"fmt"
	"log"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"sacmanager/internal/broker"
)

type diagnosticLog struct {
	lines chan string
}

func (w diagnosticLog) Write(data []byte) (int, error) {
	select {
	case w.lines <- string(data):
	default:
	}
	return len(data), nil
}

func TestCollectorLogsSharedSACGapWithIngestTimeline(t *testing.T) {
	collector, _, _ := openQoS0TestCollector(t, t.TempDir())
	var publishes atomic.Uint64
	collector.EnableDiagnostics(func() broker.IngressStats {
		count := publishes.Load()
		return broker.IngressStats{Publishes: count, Callbacks: count, TransportBytes: count * 1172, CallbackPeak: 37 * time.Microsecond}
	})
	originalLog := log.Writer()
	output := diagnosticLog{lines: make(chan string, 32)}
	log.SetOutput(output)
	defer log.SetOutput(originalLog)

	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	done := make(chan error, 1)
	go func() { done <- collector.Run(ctx) }()
	defer func() {
		cancel()
		if err := <-done; err != nil {
			t.Errorf("collector stopped: %v", err)
		}
	}()
	start := qos0TestStart()
	for _, stamp := range []time.Time{start, start.Add(2 * time.Second)} {
		for station := range gapReportMin {
			topic := fmt.Sprintf("AA/F00A/%08X/U", station+1)
			publishes.Add(1)
			collector.Submit(ctx, topic, raw24Packet(stamp), nil)
		}
	}

	sharedGap, timeline, frameCoverage := false, false, false
	expectedSampleTime := diagnosticTime(start.Add(1600 * time.Millisecond))
	for !sharedGap || !timeline || !frameCoverage {
		select {
		case line := <-output.lines:
			if strings.Contains(line, "SAC shared gap") {
				if !strings.Contains(line, "sample_bjt="+expectedSampleTime) || !strings.Contains(line, fmt.Sprintf(" stations=%d ", gapReportMin)) {
					t.Fatalf("wrong shared gap: %s", line)
				}
				sharedGap = true
			}
			if strings.Contains(line, "MQTT gap timeline") && strings.Contains(line, "window=observation") {
				if !strings.Contains(line, "publish_read,publish_callback,enqueued,dequeued,queue_rejected,written") || strings.Contains(line, "rows=\"\"") {
					t.Fatalf("missing stage counts: %s", line)
				}
				if !strings.Contains(line, ",transport_read_bytes,callback_peak_us,callback_active_us ") || !strings.Contains(line, ",37,0") {
					t.Fatalf("missing transport and callback timing: %s", line)
				}
				timeline = true
			}
			if strings.Contains(line, "SAC gap frame coverage") {
				if !strings.Contains(line, "channel=EHZ rate=250") ||
					!strings.Contains(line, "points=116 mqtt_header=0 enqueued=0 decoded=0 sac_write=0") {
					t.Fatalf("wrong frame coverage for omitted packet: %s", line)
				}
				frameCoverage = true
			}
		case <-ctx.Done():
			t.Fatalf("shared gap logged=%t, timeline logged=%t, frame coverage logged=%t: %v", sharedGap, timeline, frameCoverage, ctx.Err())
		}
	}
}

func TestFrameCoverageDistinguishesReceiveFromDecodeAndWrite(t *testing.T) {
	var history frameHistory
	start := qos0TestStart()
	d := &ingestDiagnostics{wireFrames: make(chan wireFrame, 2), frameSpans: make(chan frameSpan, 4)}
	topic := "AA/F00A/180101AB/U"
	payload := raw24Packet(start)
	d.notePacket(topic, payload, false)
	clear(payload)
	history.addWire(<-d.wireFrames)
	station, _ := Address(topic)
	hour, index, _ := sampleGrid(start, 250)
	key := Key{hour.Unix(), station.identity(), "EHZ", 250}
	gap := liveGap{key: key, from: index, to: index + 384}
	if actual := history.coverage(gap); actual != [4]int{384, 0, 0, 0} {
		t.Fatalf("rejected: got %#v, want %#v", actual, [4]int{384, 0, 0, 0})
	}
	d.notePacket(topic, raw24Packet(start), true)
	history.addWire(<-d.wireFrames)
	if actual := history.coverage(gap); actual != [4]int{384, 384, 0, 0} {
		t.Fatalf("admitted retry: got %#v, want %#v", actual, [4]int{384, 384, 0, 0})
	}
	frame := Frame{Station: station, Channel: key.Channel, Start: start, Rate: key.Rate, Samples: make([]int32, 384)}
	d.noteDecoded([]Frame{frame})
	history.add(<-d.frameSpans)
	if actual := history.coverage(gap); actual != [4]int{384, 384, 384, 0} {
		t.Fatalf("decoded: got %#v, want %#v", actual, [4]int{384, 384, 384, 0})
	}
	for _, step := range []struct{ from, to, written int }{
		{192, 384, 192}, {192, 384, 192}, {96, 288, 288}, {0, 96, 384},
	} {
		d.noteWrite(key, index+step.from, index+step.to)
		history.add(<-d.frameSpans)
		if actual := history.coverage(gap); actual != [4]int{384, 384, 384, step.written} {
			t.Fatalf("unique written samples: got %#v, want %#v", actual, [4]int{384, 384, 384, step.written})
		}
	}
}

func TestSharedGapCountsUniqueStationsInFullyCoveredSlots(t *testing.T) {
	start := time.Unix(100, int64(20*time.Millisecond))
	observed := start.Add(time.Second)
	pending := make(map[time.Time]*gapGroup)
	for i := range gapReportMin {
		gap := liveGap{station: fmt.Sprint(i), start: start, end: start.Add(250 * time.Millisecond), observed: observed}
		addLiveGap(pending, gap)
		addLiveGap(pending, gap)
	}
	if _, group := readyLiveGap(pending, observed); group != nil {
		t.Fatal("reported before the aggregation delay")
	}
	slot, group := readyLiveGap(pending, observed.Add(gapReportDelay))
	if !slot.Equal(start.Truncate(diagnosticInterval).Add(diagnosticInterval)) || group == nil || len(group.stations) != gapReportMin {
		t.Fatalf("wrong sample slot or station count: %v, %#v", slot, group)
	}
	if len(pending) != 0 {
		t.Fatal("partially covered slots were retained")
	}
}
