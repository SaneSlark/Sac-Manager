package jopens

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"hash/fnv"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
)

var channelID = regexp.MustCompile("^[A-Z0-9]{1,2}\\.[A-Z0-9]{1,5}\\.[A-Z0-9]{0,2}\\.[A-Z0-9]{3}$")
var client = &http.Client{Timeout: 25 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
var noData = errors.New("该时间段没有波形")
var responseTooLarge = errors.New("AWS 响应超过 16 MiB")

const awsLimit = 16 << 20

// ParseChannelID accepts the same network.station.location.channel codes as the SSS menu.
func ParseChannelID(id string) (wave.Station, string, bool) {
	if !channelID.MatchString(id) {
		return wave.Station{}, "", false
	}
	parts := strings.Split(id, ".")
	return wave.Station{Network: parts[0], Node: parts[1], Group: parts[2]}, parts[3], true
}

func endpoint(address string) (string, error) {
	u, err := url.Parse(strings.TrimSpace(address))
	if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || (u.Scheme != "http" && u.Scheme != "https") {
		return "", errors.New("请填写 HTTP 或 HTTPS 服务地址，不含账号和密码")
	}
	switch strings.TrimRight(u.Path, "/") {
	case "", "/jopens-sss", "/jopens-ws", "/jopens-ws/app/aws":
	default:
		return "", errors.New("请填写 JOPENS 服务器根地址、SSS 地址或 AWS 地址")
	}
	return u.Scheme + "://" + u.Host + "/jopens-ws/app/aws/", nil
}

func get(ctx context.Context, base, path string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", base+path, nil)
	if err != nil {
		return nil, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("AWS HTTP %d", resp.StatusCode)
	}
	if resp.ContentLength > awsLimit {
		return nil, responseTooLarge
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, awsLimit+1))
	if err != nil {
		return nil, err
	}
	if len(b) > awsLimit {
		return nil, responseTooLarge
	}
	if bytes.HasPrefix(b, []byte("ERR")) {
		if bytes.Contains(b, []byte("is not exist")) {
			return nil, noData
		}
		return nil, fmt.Errorf("AWS %s", bytes.Trim(b[:min(len(b), 128)], "\r\n\x00"))
	}
	return b, nil
}

func Menu(ctx context.Context, address string) ([]string, error) {
	base, err := endpoint(address)
	if err != nil {
		return nil, err
	}
	b, err := get(ctx, base, "menu")
	if err != nil {
		return nil, err
	}
	var ids []string
	seen := map[string]bool{}
	for _, line := range strings.Fields(string(b)) {
		if channelID.MatchString(line) && !seen[line] {
			ids = append(ids, line)
			seen[line] = true
		}
	}
	if len(ids) == 0 {
		return nil, errors.New("AWS 未返回有效通道")
	}
	return ids, nil
}

// Merge complementary responses. Distinct overlaps reach the conflict detector.
func fetchCovered(ctx context.Context, base, id string, begin, end time.Time) ([]wave.Frame, error) {
	return fetchRates(ctx, base, id, begin, end, nil)
}

func fetchRates(ctx context.Context, base, id string, begin, end time.Time, needed map[int]*wave.JOPENSTrace) ([]wave.Frame, error) {
	var frames []wave.Frame
	var failure error
	for attempt, pad := range []time.Duration{0, 5 * time.Minute, 12 * time.Minute} {
		if attempt > 0 && failure != nil {
			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(time.Duration(attempt) * time.Second):
			}
		}
		batch, err := fetchWindow(ctx, base, id, begin, end, pad)
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		if err != nil {
			if !errors.Is(err, noData) {
				failure = err
			}
			continue
		}
		frames = append(frames, batch...)
		slices.SortStableFunc(frames, func(a, b wave.Frame) int { return a.Start.Compare(b.Start) })
		frames = slices.CompactFunc(frames, func(a, b wave.Frame) bool {
			return a.Start.Equal(b.Start) && a.Rate == b.Rate && slices.Equal(a.Samples, b.Samples)
		})
		if coversRates(frames, begin, end, needed) {
			break
		}
	}
	if len(frames) > 0 {
		return frames, nil
	}
	if failure != nil {
		return nil, failure
	}
	return nil, noData
}

// A complete response at one rate cannot satisfy a gap at another.
func coversRates(frames []wave.Frame, begin, end time.Time, needed map[int]*wave.JOPENSTrace) bool {
	if len(needed) == 0 {
		return continuous(frames, begin, end)
	}
	for rate, trace := range needed {
		if trace.Missing == 0 {
			continue
		}
		var matching []wave.Frame
		for _, f := range frames {
			if f.Rate == rate {
				matching = append(matching, f)
			}
		}
		if !continuous(matching, begin, end) {
			return false
		}
	}
	return true
}

func fetchWindow(ctx context.Context, base, id string, begin, end time.Time, pad time.Duration) ([]wave.Frame, error) {
	return fetchBounded(ctx, base, id, begin, end, pad, 2)
}

// Reduce alignment padding before splitting the requested interval. Bound
// fan-out even if an AWS server ignores the requested time range.
func fetchBounded(ctx context.Context, base, id string, begin, end time.Time, pad time.Duration, splits int) ([]wave.Frame, error) {
	local := func(t time.Time) string { return t.In(sac.China).Format(time.DateTime) }
	until := earlier(end.Add(pad), time.Now())
	b, err := get(ctx, base, "gwfc;chan="+id+";beg="+local(begin.Add(-pad))+";end="+local(until))
	if errors.Is(err, responseTooLarge) {
		if pad > 0 {
			next := time.Duration(0)
			if pad > time.Minute {
				next = time.Minute
			}
			return fetchBounded(ctx, base, id, begin, end, next, splits)
		}
		mid := begin.Add(end.Sub(begin) / 2).Truncate(time.Second)
		if splits > 0 && mid.After(begin) && mid.Before(end) {
			left, e := fetchBounded(ctx, base, id, begin, mid, 0, splits-1)
			if e != nil && !errors.Is(e, noData) {
				return nil, e
			}
			right, e := fetchBounded(ctx, base, id, mid, end, 0, splits-1)
			if e != nil && !(errors.Is(e, noData) && len(left) > 0) {
				return nil, e
			}
			return append(left, right...), nil
		}
	}
	if err != nil {
		return nil, err
	}
	return decode(b, id, begin, end)
}

// AWS returns whole records spanning both edges and a padded status trailer.
func decode(b []byte, id string, begin, end time.Time) ([]wave.Frame, error) {
	if len(b) == 0 {
		return nil, io.ErrUnexpectedEOF
	}
	var frames []wave.Frame

	clip := func(f wave.Frame) {
		// Whole-second archive requests must select the same sample slots
		// as the SAC writer. Preserve the original phase on the frame.
		index := func(t time.Time) int {
			dt := t.Sub(f.Start)
			if t.Nanosecond() == 0 {
				return int(min(int64(len(f.Samples)), max(0, -wave.SampleIndex(f.Start.Sub(t), f.Rate))))
			}
			if dt <= 0 {
				return 0
			}
			if dt > 24*time.Hour {
				return len(f.Samples)
			}
			return min(len(f.Samples), int((dt.Nanoseconds()*int64(f.Rate)+999999999)/1000000000))
		}
		i, j := index(begin), index(end)
		if j <= i {
			return
		}
		f.Start = f.Start.Add(wave.SampleOffset(i, f.Rate))
		f.Samples = f.Samples[i:j]
		frames = append(frames, f)
	}
	window := packetWindow{archive: true}
	records := 0
	for len(b) > 128 {
		f, header, size, err := timedRecord(b, id)
		if err != nil {
			return nil, err
		}
		window.accept(header, f, clip)
		records++
		b = b[size:]
	}
	window.drain(clip)
	if len(b) > 0 {
		var count int
		if _, err := fmt.Sscanf(string(b), "OK %d packets", &count); err != nil || count != records {
			return nil, errors.New("AWS 返回记录数不匹配")
		}
	}
	if len(frames) == 0 {
		return nil, noData
	}
	return frames, nil
}

type backfill struct {
	id, kind string
}

// Track each request independently, including overlapping long history windows.
func (m *Manager) beginBackfill(id string, repair bool) func() {
	job := &backfill{id: id, kind: "manual"}
	if repair {
		job.kind = "automatic"
	}
	m.mu.Lock()
	if m.backfills == nil {
		m.backfills = make(map[*backfill]struct{})
	}
	m.backfills[job] = struct{}{}
	m.mu.Unlock()
	return func() {
		m.mu.Lock()
		delete(m.backfills, job)
		m.mu.Unlock()
	}
}

type fillOptions struct {
	scheduled               bool
	full                    bool
	expected, before, after int64
}

// All AWS callers share a channel lock, but the realtime SSS writer never
// waits for an AWS response. The SAC writer rechecks concurrent arrivals.
func (m *Manager) fill(ctx context.Context, base, id string, begin, end time.Time, attempt int, options ...*fillOptions) ([]wave.Frame, wave.WriteReport, int64, error) {
	opts := &fillOptions{}
	if len(options) > 0 {
		opts = options[0]
	}
	var report wave.WriteReport
	if m.store == nil || end.After(begin.Truncate(time.Hour).Add(time.Hour)) || end.Sub(begin) > 5*time.Minute {
		if !opts.scheduled {
			defer m.beginBackfill(id, attempt >= 0)()
		}
		frames, err := fetchCovered(ctx, base, id, begin, end)
		if err == nil {
			err = m.save(wave.WithWriteReport(ctx, &report), frames)
		}
		return frames, report, missingPoints(frames, begin, end), err
	}
	for m.streamBusy() {
		select {
		case <-ctx.Done():
			return nil, report, -1, ctx.Err()
		case <-time.After(200 * time.Millisecond):
		}
	}
	hash := fnv.New32a()
	hash.Write([]byte(id))
	slot := &m.fills[hash.Sum32()%uint32(len(m.fills))]
	slot.Lock()
	defer slot.Unlock()
	if ctx.Err() != nil {
		return nil, report, -1, ctx.Err()
	}
	repair := attempt >= 0
	before, err := m.store.InspectJOPENS(ctx, id, begin, end, repair, true)
	if err != nil {
		return nil, report, -1, err
	}
	if repair && (before.Archived || begin.Truncate(time.Hour).Unix() <= m.store.RepairCutoff(time.Now())) {
		report.Skipped = 1
		return nil, report, -1, nil
	}
	if before.Expected > 0 {
		opts.expected = int64(before.Expected)
		opts.before = opts.expected - int64(before.Missing)
		opts.after = opts.before
	}
	if !opts.full && before.Expected != 0 && before.Missing == 0 {
		report.Skipped = 1
		return nil, report, 0, nil
	}
	from, to := begin, end
	if !opts.full && before.Expected > 0 {
		from, to = end, begin
		for rate, trace := range before.Traces {
			if trace.Missing == 0 {
				continue
			}
			from = earlier(from, begin.Add(time.Duration(trace.First/rate)*time.Second))
			last := begin.Add(time.Duration((trace.Last+rate-1)/rate) * time.Second)
			if last.After(to) {
				to = last
			}
		}
	}
	if !opts.scheduled {
		defer m.beginBackfill(id, repair)()
	}
	var frames []wave.Frame
	if repair {
		// AWS may start returning records after the requested beginning.
		// Include neighboring records for high-rate timing before clipping.
		pads := [...]time.Duration{0, 5 * time.Minute, 12 * time.Minute}
		if before.Traces[2000] != nil || before.Traces[4000] != nil {
			pads[0] = time.Minute
		}
		frames, err = fetchWindow(ctx, base, id, from, to, pads[min(attempt, 2)])
	} else if opts.full {
		frames, err = fetchCovered(ctx, base, id, from, to)
	} else {
		frames, err = fetchRates(ctx, base, id, from, to, before.Traces)
	}
	if err != nil {
		if errors.Is(err, noData) && before.Expected > 0 {
			if current, e := m.store.InspectJOPENS(ctx, id, begin, end, repair, false); e == nil && !current.Archived && current.Expected > 0 {
				opts.expected = int64(current.Expected)
				opts.after = opts.expected - int64(current.Missing)
				if current.Missing == 0 {
					return nil, report, 0, nil
				}
				return nil, report, int64(current.Missing), err
			}
		}
		return nil, report, -1, err
	}
	writes := frames
	if !opts.full && before.Expected != 0 {
		writes, err = missingFrames(frames, begin, before)
		if err != nil {
			return nil, report, -1, err
		}
	}
	if len(writes) > 0 {
		if err = m.save(wave.WithWriteReport(ctx, &report), writes); err != nil {
			return nil, report, -1, err
		}
	}
	after, err := m.store.InspectJOPENS(ctx, id, begin, end, repair, false)
	if err != nil {
		return frames, report, -1, err
	}
	if after.Expected == 0 {
		return frames, report, -1, errors.New("无法确认写入后的 SAC 采样率")
	}
	opts.expected = int64(after.Expected)
	opts.after = opts.expected - int64(after.Missing)
	return frames, report, int64(after.Missing), nil
}

// Restrict work to the holes observed in the original snapshot. Two incoming
// records that disagree about a missing point still reach conflict detection.
func missingFrames(frames []wave.Frame, begin time.Time, window wave.JOPENSWindow) ([]wave.Frame, error) {
	var out []wave.Frame
	matched := false
	for _, f := range frames {
		w := window.Traces[f.Rate]
		if w == nil {
			continue
		}
		matched = true
		offset := int(wave.SampleIndex(f.Start.Sub(begin), w.Rate))
		if offset < 0 || offset+len(f.Samples) > len(w.Holes) {
			return nil, errors.New("AWS 数据超出核查时段")
		}
		for i := 0; i < len(f.Samples); {
			if !w.Holes[offset+i] {
				i++
				continue
			}
			first := i
			for i < len(f.Samples) && w.Holes[offset+i] {
				i++
			}
			part := f
			part.Start = begin.Add(wave.SampleOffset(offset+first, w.Rate))
			part.Samples = f.Samples[first:i]
			out = append(out, part)
		}
	}
	if !matched {
		return nil, errors.New("AWS 数据与 SAC 采样率不一致")
	}
	return out, nil
}

// Incoming frames are sorted, clipped, and small enough for integer tick math.
func missingPoints(frames []wave.Frame, start, end time.Time) int64 {
	if len(frames) == 0 {
		return -1
	}
	rate := frames[0].Rate
	ticks := func(d time.Duration) int64 { return wave.SampleIndex(d, rate) }
	total := ticks(end.Sub(start))
	var next, covered int64
	for _, f := range frames {
		if f.Rate != rate {
			return -1
		}
		a := ticks(f.Start.Sub(start))
		b := min(total, a+int64(len(f.Samples)))
		covered += max(0, b-max(next, a))
		next = max(next, b)
	}
	return total - covered
}
func continuous(frames []wave.Frame, start, end time.Time) bool {
	return missingPoints(frames, start, end) == 0
}
