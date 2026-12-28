package wave

import (
	"bytes"
	"context"
	"math"
	"os"
	"testing"
	"time"
)

func cachedRAWPacket(stamp time.Time, value int) []byte {
	payload := raw24Packet(stamp)
	body := payload[8:]
	ms := stamp.Nanosecond() / int(time.Millisecond)
	body[5] |= byte(ms&15) << 4
	body[6] = byte(ms >> 4)
	body[8] |= 2 << 3 // 1000 Hz.
	for i := range 384 {
		offset := 12 + i*3
		sample := value + i
		body[offset] = byte(sample)
		body[offset+1] = byte(sample >> 8)
		body[offset+2] = byte(sample >> 16)
	}
	payload[3] = 0
	var checksum byte
	for _, b := range payload {
		checksum += b
	}
	payload[3] = 0xff - checksum
	return payload
}

func TestCollectorResizesFrameCacheDuringQoS0Acquisition(t *testing.T) {
	collector, _, root := openQoS0TestCollector(t, t.TempDir())
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	// Run the live writer without the minute report resetting written.
	go func() { done <- collector.runLive(ctx, root) }()
	t.Cleanup(func() {
		cancel()
		if err := <-done; err != nil {
			t.Error(err)
		}
	})
	start := time.Now().UTC().Add(-3 * time.Second).Truncate(time.Second)
	submit := func(i int) {
		collector.Submit(ctx, "0/0/180101AB/U", cachedRAWPacket(start.Add(time.Duration(i*384)*time.Millisecond), i*1000), nil)
	}
	waitForPackets := func(want int, minWritten uint64) *FrameCacheSnapshot {
		deadline := time.Now().Add(5 * time.Second)
		for time.Now().Before(deadline) {
			if cache := collector.FrameCacheStatus(); cache != nil && cache.Packets == want && collector.written.Load() >= minWritten {
				return cache
			}
			time.Sleep(10 * time.Millisecond)
		}
		t.Fatalf("cache=%+v, written=%d, want %d cached packets", collector.FrameCacheStatus(), collector.written.Load(), want)
		return nil
	}
	resize := func(capacity int64) *FrameCacheSnapshot {
		select {
		case <-collector.ResizeFrameCache(capacity):
		case <-time.After(5 * time.Second):
			t.Fatal("resize was not applied")
		}
		cache := collector.FrameCacheStatus()
		if cache.CapacityBytes != capacity {
			t.Fatalf("cache=%+v, want capacity %d", cache, capacity)
		}
		return cache
	}
	for i := range 3 {
		submit(i)
	}
	before := waitForPackets(3, 3)
	if shrunk := resize(before.Bytes - 1); shrunk.Packets != 2 || shrunk.Bytes > shrunk.CapacityBytes {
		t.Fatalf("shrunk cache = %+v", shrunk)
	}
	if grown := resize(before.CapacityBytes); grown.Packets != 2 {
		t.Fatalf("growing cache did not preserve existing frames: %+v", grown)
	}
	submit(3)
	waitForPackets(3, 4)
	if collector.written.Load() != 4 || collector.dropped.Load() != 0 {
		t.Fatalf("written=%d dropped=%d", collector.written.Load(), collector.dropped.Load())
	}
}

func TestPeriodicAuditFindsSilentGapInPreviouslyWrittenSAC(t *testing.T) {
	ctx := context.Background()
	c, _, root := openQoS0TestCollector(t, t.TempDir())
	station := Station{"0", "0", "180101AB"}
	start := time.Now().UTC().Truncate(time.Hour).Add(time.Second)
	hour, index, _ := sampleGrid(start, 1000)
	key := Key{hour.Unix(), station.identity(), "EHZ", 1000}
	data := newSegment()
	for i := range 4 {
		payload := cachedRAWPacket(start.Add(time.Duration(i*384)*time.Millisecond), i*1000)
		frames, err := Decode(station, payload, "")
		if err != nil {
			t.Fatal(err)
		}
		if len(frames) != 1 {
			t.Fatalf("fixture frame %d: %v", i, err)
		}
		if i != 2 {
			c.recentAudit.note(c.recentFrames.add(station, payload, start.Add(time.Duration(i)*time.Second), frames))
		}
		data.add(station, start, frames)
	}
	if c.recentFrames.spanSeconds() != 3 {
		t.Fatalf("wrong cache span: %d", c.recentFrames.spanSeconds())
	}
	if err := c.archive.applyDirect(ctx, root, data); err != nil {
		t.Fatal(err)
	}
	for len(c.cachedGaps) > 0 {
		<-c.cachedGaps
	}
	// Simulate an interior hole missed by the writer. The live gap callback
	// has no notice for it and the SAC header already covers this range.
	file, err := root.OpenFile(archiveName(key), os.O_RDWR, 0)
	if err != nil {
		t.Fatal(err)
	}
	var missing []byte
	for range 2 * 384 {
		missing = little.AppendUint32(missing, nanBits)
	}
	if _, err := file.WriteAt(missing, sampleOffset(index+384)); err != nil {
		file.Close()
		t.Fatal(err)
	}
	if err := file.Close(); err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	c.recentAudit.rotate(now)
	period := max(recentAuditPeriod, batchDelay+liveFlushInterval)
	c.recentAudit.rotate(now.Add(period))
	if len(c.recentAudit.ready) != 0 {
		t.Fatal("unsettled windows scheduled too early")
	}
	c.recentAudit.rotate(now.Add(2 * period))
	select {
	case windows := <-c.recentAudit.ready:
		if err := c.auditRecentSAC(ctx, root, windows); err != nil {
			t.Fatal(err)
		}
	default:
		t.Fatal("no periodic audit scheduled")
	}
	if c.recentAudit.checked.Load() != 1 || c.recentAudit.gaps.Load() != 1 || len(c.cachedGaps) != 1 {
		t.Fatalf("checked=%d gaps=%d queued=%d", c.recentAudit.checked.Load(), c.recentAudit.gaps.Load(), len(c.cachedGaps))
	}
	if err := c.replayCachedGaps(ctx, root); err != nil {
		t.Fatal(err)
	}
	file, err = root.Open(archiveName(key))
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	var samples [4 * 384 * 4]byte
	if _, err := file.ReadAt(samples[:], sampleOffset(index)); err != nil {
		t.Fatal(err)
	}
	for i := range 4 * 384 {
		value := math.Float32frombits(little.Uint32(samples[i*4:]))
		frame, offset := i/384, i%384
		if frame == 2 {
			if !math.IsNaN(float64(value)) {
				t.Fatalf("point %d had no cached frame but was filled with %v", i, value)
			}
		} else if want := float32(frame*1000 + offset); value != want {
			t.Fatalf("periodic repair point %d = %v, want %v", i, value, want)
		}
	}
}

func TestRecentFrameCacheEvictsOriginalPayloadAndAllIndexes(t *testing.T) {
	station := Station{"0", "0", "180101AB"}
	// One frame spans two UTC-hour files.
	start := time.Date(2026, 12, 11, 3, 59, 59, 900_000_000, time.UTC)
	first := cachedRAWPacket(start, 100)
	frames, err := Decode(station, first, "")
	if err != nil {
		t.Fatal(err)
	}
	cache := newRecentFrames(1 << 30)
	cache.add(station, first, start, frames)
	if cache.bytes <= int64(len(first)) || len(cache.byKey) != 2 {
		t.Fatalf("expected first packet and both hour indexes, got %d bytes and %d indexes", cache.bytes, len(cache.byKey))
	}
	cache.cap = cache.bytes
	nextStation := Station{"0", "0", "180101AC"}
	second := cachedRAWPacket(start.Add(time.Second), 200)
	nextFrames, err := Decode(nextStation, second, "")
	if err != nil {
		t.Fatal(err)
	}
	cache.add(nextStation, second, start.Add(time.Second), nextFrames)
	key := Key{start.Add(time.Second).Truncate(time.Hour).Unix(), nextStation.identity(), "EHZ", 1000}
	if cache.packets != 1 || cache.bytes > cache.cap || len(cache.byKey) != 1 || cache.byKey[key].first == nil {
		t.Fatalf("eviction left %d packets, %d bytes, %d indexes", cache.packets, cache.bytes, len(cache.byKey))
	}
	if got := cache.byKey[key].first.packet.payload; len(got) != len(second) || &got[0] != &second[0] {
		t.Fatal("cache did not retain the original queue payload")
	}
}

func TestRecentCacheReplaysReceivedFramesThroughSACWriter(t *testing.T) {
	for _, scenario := range []struct {
		name      string
		available int
	}{{"384 points and an uncached gap", 1}, {"768 continuous points", 2}} {
		t.Run(scenario.name, func(t *testing.T) {
			available := scenario.available
			ctx := context.Background()
			c, db, root := openQoS0TestCollector(t, t.TempDir())
			station := Station{"0", "0", "180101AB"}
			start := time.Now().UTC().Truncate(time.Hour).Add(time.Second)
			hour, firstIndex, _ := sampleGrid(start, 1000)
			traceKey := Key{hour.Unix(), station.identity(), "EHZ", 1000}
			makeFrame := func(frame, sample int) ([]byte, []Frame) {
				t.Helper()
				stamp := start.Add(time.Duration(frame*384) * time.Millisecond)
				raw := cachedRAWPacket(stamp, sample)
				frames, err := Decode(station, raw, "")
				if err != nil {
					t.Fatal(err)
				}
				if len(frames) != 1 || !frames[0].Start.Equal(stamp) {
					t.Fatalf("wrong fixture for frame %d: %v", frame, err)
				}
				return raw, frames
			}
			// Inject an omission from the write batch after both original frames
			// have gone through the same decode and cache used by live ingest.
			for frame := available; frame > 0; frame-- {
				raw, decoded := makeFrame(frame, frame*1000)
				c.recentFrames.add(station, raw, start, decoded)
			}
			duplicate, decoded := makeFrame(1, 9000)
			c.recentFrames.add(station, duplicate, start, decoded)
			data := newSegment()
			for _, frame := range []int{0, 3} {
				_, frames := makeFrame(frame, frame*1000)
				data.add(station, start, frames)
			}
			if err := c.archive.applyDirect(ctx, root, data); err != nil {
				t.Fatal(err)
			}
			filename := archiveName(traceKey)
			read := func() []byte {
				t.Helper()
				file, err := root.Open(filename)
				if err != nil {
					t.Fatal(err)
				}
				defer file.Close()
				samples := make([]byte, 4*4*384)
				if _, err := file.ReadAt(samples, sampleOffset(firstIndex)); err != nil {
					t.Fatal(err)
				}
				return samples
			}
			before := read()
			for i := 384; i < 3*384; i++ {
				if !math.IsNaN(float64(math.Float32frombits(little.Uint32(before[i*4:])))) {
					t.Fatalf("expected NaN before replay at %d", i)
				}
			}
			late := newSegment()
			late.addPart(station, Part{Key: traceKey, Index: firstIndex + 384 + 25, Samples: []int32{777}})
			if err := c.archive.applyDirect(ctx, root, late); err != nil {
				t.Fatal(err)
			}
			seal := func() {
				t.Helper()
				if err := c.archive.finalizeClosed(ctx, hour.Add(time.Hour+archiveGrace)); err != nil {
					t.Fatal(err)
				}
				if err := db.QueryRow("SELECT relative FROM files WHERE id=?", c.archive.directPathID(archiveName(traceKey))).
					Scan(&filename); err != nil {
					t.Fatal(err)
				}
			}
			if available == 2 {
				// Discard live notices to prove that sealing can discover an
				// existing gap and that replay can patch the finalized filename.
				for len(c.cachedGaps) > 0 {
					<-c.cachedGaps
				}
				seal()
			}
			if err := c.replayCachedGaps(ctx, root); err != nil {
				t.Fatal(err)
			}
			wantWindows := uint64(1)
			if available == 2 {
				// The valid late point split the gap in the sealed file.
				wantWindows = 2
			}
			if c.cacheReplayed.Load() != wantWindows {
				t.Fatalf("replayed windows = %d, want %d", c.cacheReplayed.Load(), wantWindows)
			}
			if available == 2 {
				seal()
			}
			after := read()
			for i := range 4 * 384 {
				value := math.Float32frombits(little.Uint32(after[i*4:]))
				frame, offset := i/384, i%384
				if frame == 1 && offset == 25 {
					if value != 777 {
						t.Fatalf("cache overwrote a valid late sample: %v", value)
					}
					continue
				}
				if frame > available && frame < 3 {
					if !math.IsNaN(float64(value)) {
						t.Fatalf("uncached point %d unexpectedly filled with %v", i, value)
					}
					continue
				}
				if want := float32(frame*1000 + offset); value != want {
					t.Fatalf("point %d = %v, want %v", i, value, want)
				}
			}
			var frames int
			if err := db.QueryRow("SELECT frames FROM wave_stations WHERE node=?", station.identity()).Scan(&frames); err != nil || frames != 2 {
				t.Fatalf("replay double-counted received frames: %d, %v", frames, err)
			}
		})
	}
}

func TestSealScanReportsContinuousCacheGapsAcrossReadChunks(t *testing.T) {
	const points = 32*1024 + 8
	var waveform []byte
	for i := range points {
		value := math.Float32bits(float32(i))
		if (i >= points-10 && i < points-6) || i >= points-2 {
			value = nanBits
		}
		waveform = little.AppendUint32(waveform, value)
	}
	var gaps [][2]int
	missing, err := countMissingSamples(context.Background(), bytes.NewReader(waveform), points, nil, func(from, to int) {
		gaps = append(gaps, [2]int{from, to})
	})
	if err != nil {
		t.Fatal(err)
	}
	if missing != 6 || len(gaps) != 2 || gaps[0] != [2]int{points - 10, points - 6} || gaps[1] != [2]int{points - 2, points} {
		t.Fatalf("missing=%d gaps=%v err=%v", missing, gaps, err)
	}
}

func TestMergeCachedGaps(t *testing.T) {
	a, b := Key{Node: "a"}, Key{Node: "b"}
	got := mergeGaps([]cachedGap{{a, 5, 10}, {b, 0, 1}, {a, 0, 6}, {a, 10, 12}, {a, 14, 18}})
	if actual := len(got); actual != 3 {
		t.Fatalf("len(got): got %#v, want %#v", actual, 3)
	}
	if actual := got[0]; actual != (cachedGap{a, 0, 12}) {
		t.Fatalf("got[0]: got %#v, want %#v", actual, (cachedGap{a, 0, 12}))
	}
	if actual := got[1]; actual != (cachedGap{a, 14, 18}) {
		t.Fatalf("got[1]: got %#v, want %#v", actual, (cachedGap{a, 14, 18}))
	}
	if actual := got[2]; actual != (cachedGap{b, 0, 1}) {
		t.Fatalf("got[2]: got %#v, want %#v", actual, (cachedGap{b, 0, 1}))
	}
}

func TestAuditSkipsUncoveredSamplesAndReportsShortTail(t *testing.T) {
	// A NaN outside the requested windows must not trigger a repair.
	data := make([]byte, sampleOffset(16))
	little.PutUint32(data[sampleOffset(11):], nanBits)
	c := &Collector{recentAudit: newRecentAudit(), cachedGaps: make(chan cachedGap, 8)}
	windows := []cachedGap{{from: 4, to: 8}, {from: 0, to: 4}, {from: 8, to: 10}, {from: 14, to: 20}}
	if err := c.auditSampleWindows(bytes.NewReader(data), 16, windows, make([]byte, 8*4)); err != nil {
		t.Fatal(err)
	}
	if len(c.cachedGaps) != 1 || c.recentAudit.checked.Load() != 4 {
		t.Fatalf("gaps=%d checked=%d", len(c.cachedGaps), c.recentAudit.checked.Load())
	}
	if gap := <-c.cachedGaps; gap.from != 16 || gap.to != 20 {
		t.Fatalf("unexpected tail gap %+v", gap)
	}
}
