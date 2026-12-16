package jopens

import (
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"slices"
	"strings"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
)

var invalid = errors.New("MiniSEED 记录不完整或格式错误")

// Read the fixed SEED 2 header and blockette 1000. AWS uses big-endian headers.
func record(b []byte, id string) (wave.Frame, int, error) {
	return decodeRecord(b, id, nil)
}

func timedRecord(b []byte, id string) (wave.Frame, packetTime, int, error) {
	var d0 int32
	f, n, err := decodeRecord(b, id, &d0)
	if err != nil {
		return f, packetTime{}, 0, err
	}
	header := timing(b, f)
	// Some encoders write zero or X0 into D0, neither links two records.
	if d0 != 0 && d0 != f.Samples[0] {
		header.hasPrevious = true
		header.previous = f.Samples[0] - d0
	}
	return f, header, n, nil
}

func decodeRecord(b []byte, id string, d0 *int32) (wave.Frame, int, error) {
	var f wave.Frame
	if len(b) < 56 || !strings.ContainsRune("DRQM", rune(b[6])) {
		return f, 0, invalid
	}
	field := func(i, j int) string { return strings.TrimSpace(string(b[i:j])) }
	f.Station = wave.Station{Network: field(18, 20), Node: field(8, 13), Group: field(13, 15)}
	f.Channel = field(15, 18)
	if strings.Join([]string{f.Station.Network, f.Station.Node, f.Station.Group, f.Channel}, ".") != id {
		return f, 0, fmt.Errorf("MiniSEED 通道与 %s 不匹配", id)
	}
	be := binary.BigEndian
	num := func(i int) int { return int(be.Uint16(b[i:])) }
	year, day := num(20), num(22)
	if year < 1970 || year > 2200 || day < 1 || day > 366 || b[24] > 23 || b[25] > 59 || b[26] > 59 || num(28) > 9999 {
		return f, 0, invalid
	}
	f.Start = time.Date(year, 1, day, int(b[24]), int(b[25]), int(b[26]), num(28)*100000, time.UTC)
	if f.Start.Year() != year {
		return f, 0, invalid
	}
	if b[36]&2 == 0 {
		f.Start = f.Start.Add(time.Duration(int32(be.Uint32(b[40:]))) * 100 * time.Microsecond)
	}
	rate, mult := int(int16(num(32))), int(int16(num(34)))
	if mult < 0 && rate%mult == 0 {
		rate /= -mult
	} else if mult > 0 {
		rate *= mult
	} else {
		rate = 0
	}
	if rate < 1 || rate > 5000 {
		return f, 0, errors.New("仅支持 1–5000 Hz 的整数采样率")
	}
	f.Rate = rate
	f.Locked = b[37]&32 != 0
	off, n := num(44), num(30)
	if off > len(b) || n == 0 {
		return f, 0, invalid
	}
	size, enc := 0, 0
	var order binary.ByteOrder = be
	for i := num(46); i != 0; {
		if i < 48 || i+8 > off {
			return f, 0, invalid
		}
		switch num(i) {
		case 1000:
			if b[i+6] < 8 || b[i+6] > 16 || b[i+5] > 1 {
				return f, 0, invalid
			}
			size = 1 << b[i+6]
			enc = int(b[i+4])
			if b[i+5] == 0 {
				order = binary.LittleEndian
			}
		case 1001:
			f.Start = f.Start.Add(time.Duration(int8(b[i+5])) * time.Microsecond)
		}
		next := num(i + 2)
		if next != 0 && next < i+4 {
			return f, 0, invalid
		}
		i = next
	}
	if size > len(b) || size <= off {
		return f, 0, invalid
	}
	data := b[off:size]
	switch enc {
	case 1, 3:
		width := enc + 1
		if n*width > len(data) {
			return f, 0, invalid
		}
		for i := 0; i < n*width; i += width {
			if enc == 1 {
				f.Samples = append(f.Samples, int32(int16(order.Uint16(data[i:]))))
			} else {
				f.Samples = append(f.Samples, int32(order.Uint32(data[i:])))
			}
		}
	case 10, 11:
		var err error
		f.Samples, err = steim(data, n, enc, order, d0)
		if err != nil {
			return f, 0, err
		}
	default:
		return f, 0, fmt.Errorf("不支持 MiniSEED 编码 %d", enc)
	}
	return f, size, nil
}

func steim(data []byte, n, enc int, order binary.ByteOrder, d0 *int32) ([]int32, error) {
	if len(data)%64 != 0 || len(data) < 64 || n > len(data)*2 {
		return nil, invalid
	}
	value, last := int32(order.Uint32(data[4:])), int32(order.Uint32(data[8:]))
	out := make([]int32, 0, n)
	for ; len(data) > 0 && len(out) < n; data = data[64:] {
		control := order.Uint32(data)
		for i := 1; i < 16 && len(out) < n; i++ {
			code := control >> (30 - 2*i) & 3
			if code == 0 {
				continue
			}
			word := data[4*i:]
			w := order.Uint32(word)
			count, width := 1, 32
			switch {
			case code == 1:
				count, width = 4, 8
				w = binary.BigEndian.Uint32(word)
			case enc == 10 && code == 2:
				count, width = 2, 16
				w = uint32(order.Uint16(word))<<16 | uint32(order.Uint16(word[2:]))
			case enc == 11 && code == 2:
				count = int(w >> 30)
				if count == 0 {
					return nil, invalid
				}
				width = 30 / count
			case enc == 11:
				count = 5 + int(w>>30)
				if count > 7 {
					return nil, invalid
				}
				width = 30 / count
			}
			for k := count - 1; k >= 0 && len(out) < n; k-- {
				// First difference links to the preceding record. X0 already includes it.
				diff := int32(w>>(k*width)<<(32-width)) >> (32 - width)
				if len(out) > 0 {
					value += diff
				} else if d0 != nil {
					*d0 = diff
				}
				out = append(out, value)
			}
		}
	}
	if len(out) != n || value != last {
		return nil, errors.New("Steim 样本数或末值校验失败")
	}
	return out, nil
}

type packetTime struct {
	start, end           time.Time
	sequence             int
	streamRun            uint64 // nonzero only for a verified run of SSS record numbers
	coarse               bool
	packed               bool // 4096-byte Steim2 archive records
	locked               bool
	lastSample, previous int32
	hasPrevious          bool
}

func timing(b []byte, f wave.Frame) packetTime {
	t := packetTime{start: f.Start, end: f.Start.Add(wave.SampleOffset(len(f.Samples), f.Rate))}
	t.sequence = recordNumber(b)
	t.locked = f.Locked
	t.lastSample = f.Samples[len(f.Samples)-1]
	if (f.Rate != 2000 && f.Rate != 4000) || f.Start.Nanosecond()%1000000 != 0 || b[26] > 59 || b[27] != 0 || b[36]&0x1c != 0 || b[38]&0x9c != 0 {
		return t
	}
	// Only uncorrected integer-millisecond headers with a single blockette 1000.
	be := binary.BigEndian
	if be.Uint32(b[40:]) != 0 || be.Uint16(b[46:]) != 48 || be.Uint16(b[48:]) != 1000 ||
		be.Uint16(b[50:]) != 0 || be.Uint16(b[28:])%10 != 0 {
		return t
	}
	t.coarse = t.sequence >= 0
	t.packed = f.Rate == 4000 && b[52] == 11 && b[54] == 12
	return t
}

func recordNumber(b []byte) int {
	n := 0
	for _, v := range b[:6] {
		if v < '0' || v > '9' {
			return -1
		}
		n = n*10 + int(v-'0')
	}
	return n
}

func nextRecord(a, b int) bool {
	return a >= 0 && (b == a+1 || a == 999999 && (b == 1 || b == 0))
}

// Limit both lookahead and memory for a burst of short records.
const maxPending = 64
const alignmentWindow = 12 * time.Second

type streamPacket struct {
	wave.Frame
	id        string
	clock     packetTime
	decodeErr error // ordered boundary between valid records for this channel
}

// Fit a bounded run between two unshifted anchors. Each internal start
// can move by at most three ticks. A gap can shrink, but can never grow,
// change sign or move to a previously continuous boundary. Optimize the
// residual discontinuity first, then minimize total timestamp movement.
const tick4000 = 250 * time.Microsecond

func (w *packetWindow) resolve(emit func(wave.Frame)) int {
	if len(w.pending) < 3 {
		for _, p := range w.pending {
			emit(p.frame)
		}
		return 0
	}
	n := len(w.pending) - 2
	right := w.pending[n+1].frame.Start
	inner := w.pending[1 : n+1]
	tick := time.Second / time.Duration(w.rate)
	limit := w.rate/1000 - 1
	const states = 7
	const impossible = 1 << 28
	var prev [maxPending + 1][states]int
	var cost [states]int
	for s := range cost {
		cost[s] = impossible
	}
	cost[limit] = 0
	abs := func(v int) int {
		if v < 0 {
			return -v
		}
		return v
	}
	end := w.pending[0].header.end
	for i := 0; i <= n; i++ {
		start := right
		if i < n {
			start = inner[i].frame.Start
		}
		gap := int(start.Sub(end) / tick)
		var next [states]int
		for to := range next {
			next[to] = impossible
			if to > 2*limit || i == n && to != limit {
				continue
			}
			for from, c := range cost {
				residual := gap + to - from
				if c == impossible || residual < min(0, gap) || residual > max(0, gap) {
					continue
				}
				score := c + abs(residual)*(maxPending*limit+1) + abs(to-limit)
				if score < next[to] {
					next[to] = score
					prev[i][to] = from
				}
			}
		}
		cost = next
		if i < n {
			end = start.Add(time.Duration(len(inner[i].frame.Samples)) * tick)
		}
	}
	moved := 0
	state := limit
	for i := n - 1; i >= 0; i-- {
		state = prev[i+1][state]
		if state != limit {
			inner[i].frame.Start = inner[i].frame.Start.Add(time.Duration(state-limit) * tick)
			moved++
		}
	}
	for _, p := range w.pending {
		emit(p.frame)
	}
	return moved
}

type Review struct {
	Channel                                 string
	Hour                                    time.Time
	Covered, Missing, Duplicates, Conflicts int
	SHA256                                  string
}

// Rebuild4000 only reads exported single-channel MiniSEED. It never opens
// the collector DB, consults a live service, or replaces an existing file.
func Rebuild4000(id string, hour time.Time, inputs []string, output string) (Review, error) {
	result := Review{Channel: id, Hour: hour}
	if !channelID.MatchString(id) || !hour.Equal(hour.Truncate(time.Hour)) || len(inputs) == 0 {
		return result, errors.New("需要通道、整点和原始 MiniSEED 文件")
	}
	var frames []wave.Frame
	for _, name := range inputs {
		file, err := os.Open(name)
		if err != nil {
			return result, err
		}
		const limit = 128 << 20
		data, err := io.ReadAll(io.LimitReader(file, limit+1))
		file.Close()
		if err != nil {
			return result, err
		}
		if len(data) > limit {
			return result, errors.New("单个源文件不能超过 128 MiB")
		}
		batch, err := decode(data, id, hour, hour.Add(time.Hour))
		if errors.Is(err, noData) {
			continue
		}
		if err != nil {
			return result, fmt.Errorf("%s: %w", name, err)
		}
		frames = append(frames, batch...)
	}
	if len(frames) == 0 {
		return result, noData
	}
	slices.SortStableFunc(frames, func(a, b wave.Frame) int { return a.Start.Compare(b.Start) })
	codes := strings.Split(id, ".")
	grid := sac.Grid{Network: codes[0], Station: codes[1], Group: codes[2], Channel: codes[3], Hour: hour.UTC(), Rate: 4000, Samples: make([]float32, 14400000)}
	for i := range grid.Samples {
		grid.Samples[i] = float32(math.NaN())
	}
	for _, f := range frames {
		if f.Rate != 4000 {
			return result, errors.New("源记录采样率与 4000 Hz 不符")
		}
		offset := int(wave.SampleIndex(f.Start.Sub(hour), f.Rate))
		if offset < 0 || offset+len(f.Samples) > len(grid.Samples) {
			return result, invalid
		}
		for i, v := range f.Samples {
			cell := &grid.Samples[offset+i]
			switch {
			case math.IsNaN(float64(*cell)):
				*cell = float32(v)
				result.Covered++
			case *cell == float32(v):
				result.Duplicates++
			default:
				result.Conflicts++
			}
		}
	}
	result.Missing = len(grid.Samples) - result.Covered
	out, err := os.OpenFile(output, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return result, err
	}
	digest := sha256.New()
	err = sac.WriteGrid(io.MultiWriter(out, digest), grid)
	err = errors.Join(err, out.Sync(), out.Close())
	if err != nil {
		return result, err
	}
	result.SHA256 = fmt.Sprintf("%x", digest.Sum(nil))
	return result, nil
}
