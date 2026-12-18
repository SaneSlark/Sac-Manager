package wave

import (
	"encoding/binary"
	"errors"
	"fmt"
	"hash/crc32"
	"math"
	"strconv"
	"strings"
	"time"

	"sacmanager/internal/protocol"
)

var little = binary.LittleEndian
var castagnoli = crc32.MakeTable(crc32.Castagnoli)
var errRawLayout = errors.New("multi-component RAW layout is unknown")

const MaxPacket = protocol.MaxWavePayload
const rawPacketBytes = 8 + 1164

type Station struct{ Network, Group, Node string }

func (s Station) identity() string { return s.Network + "/" + s.Group + ":" + s.Node }

func stationNode(key string) string {
	if _, node, ok := strings.Cut(key, ":"); ok {
		return node
	}
	return key
}

type Frame struct {
	Station Station
	Channel string
	Start   time.Time
	Rate    int
	Locked  bool
	Samples []int32
}

func Address(topic string) (Station, bool) {
	parts := strings.Split(topic, "/")
	if len(parts) != 4 || parts[3] != "U" {
		return Station{}, false
	}
	for i, maxLength := range []int{2, 4, 8} {
		if len(parts[i]) < 1 || len(parts[i]) > maxLength {
			return Station{}, false
		}
		for _, r := range parts[i] {
			if !(r >= '0' && r <= '9' || r >= 'A' && r <= 'F' || r >= 'a' && r <= 'f') {
				return Station{}, false
			}
		}
		parts[i] = strings.ToUpper(parts[i])
	}
	return Station{parts[0], parts[1], parts[2]}, true
}

// Decode follows protocol 0.0.7B with 4- or 16-byte SIDs and omitted Steim-2
// padding observed in deployed firmware. Other device commands carry no samples.
func Decode(station Station, packet []byte, layout string) ([]Frame, error) {
	return decodeLinked(station, packet, layout, nil)
}

func decodeLinked(station Station, packet []byte, layout string, link *int32) ([]Frame, error) {
	if len(packet) < 2 || packet[0] != 0x55 || (packet[1] != 0 && packet[1] != 0x80) {
		return nil, nil
	}
	if err := validatePacket(packet); err != nil {
		return nil, err
	}
	body := packet[8:]
	if len(packet) == rawPacketBytes && !(body[0] == 'M' && body[1] == 'S' && body[2] == 3) {
		return decodeRaw(station, body, layout)
	}
	frame, err := decodeMiniSEED(station, body, link)
	if err != nil {
		return nil, err
	}
	return []Frame{frame}, nil
}

// IsWavePacket checks the transport frame without decoding waveform samples.
func IsWavePacket(packet []byte) bool {
	if len(packet) < 8+44 || len(packet) > MaxPacket || packet[0] != 0x55 || (packet[1] != 0 && packet[1] != 0x80) {
		return false
	}
	body := packet[8:]
	return (len(packet) == rawPacketBytes || (body[0] == 'M' && body[1] == 'S' && body[2] == 3)) && validatePacket(packet) == nil
}

func validatePacket(packet []byte) error {
	if len(packet) < 8 || int(little.Uint16(packet[4:6])) != len(packet)-8 {
		return fmt.Errorf("仪表帧长度无效")
	}
	var checksum byte
	for _, b := range packet {
		checksum += b
	}
	if checksum != 0xff {
		return fmt.Errorf("仪表帧校验和错误")
	}
	return nil
}

func decodeMiniSEED(station Station, b []byte, link *int32) (Frame, error) {
	var result Frame
	if len(b) < 44 || b[0] != 'M' || b[1] != 'S' || b[2] != 3 || b[15] != 11 {
		return result, fmt.Errorf("MiniSEED 3/Steim-2 头无效")
	}
	sid := int(b[33])
	offset := 40 + sid + int(little.Uint16(b[34:36]))
	length := int(little.Uint32(b[36:40]))
	count := int(little.Uint32(b[24:28]))
	if (sid != 4 && sid != 16) || offset > len(b) || length < 16 || length%4 != 0 || length != len(b)-offset || count < 1 || count > (length/4-2-(length+63)/64)*7 {
		return result, fmt.Errorf("SID 或 Steim-2 长度无效")
	}
	crc := crc32.Update(crc32.Update(crc32.Checksum(b[:28], castagnoli), castagnoli, []byte{0, 0, 0, 0}), castagnoli, b[32:])
	if crc != little.Uint32(b[28:32]) {
		return result, fmt.Errorf("MiniSEED CRC32C 校验失败")
	}
	network, _ := strconv.ParseUint(station.Network, 16, 8)
	group, _ := strconv.ParseUint(station.Group, 16, 16)
	if uint64(b[42]) != network || uint64(little.Uint16(b[40:42])) != group {
		return result, fmt.Errorf("MiniSEED SID 与 MQTT 主题不匹配")
	}
	stamp, rate, channel, err := miniSEEDPosition(b)
	if err != nil {
		return result, err
	}
	samples, err := steim2(b[offset:], count, link)
	if err != nil {
		return result, err
	}
	return Frame{station, channel, stamp, rate, b[3]&4 != 0, samples}, nil
}

// The caller has checked that the fixed header and channel identifier are present.
func miniSEEDPosition(b []byte) (time.Time, int, string, error) {
	rate := math.Float64frombits(little.Uint64(b[16:24]))
	integer := math.Round(rate)
	if !(integer >= 1 && integer <= 4000 && math.Abs(rate-integer) <= 0.0001) {
		return time.Time{}, 0, "", fmt.Errorf("采样率不支持：%v", rate)
	}
	year, day := int(little.Uint16(b[8:10])), int(little.Uint16(b[10:12]))
	date := time.Date(year, 1, day, 0, 0, 0, 0, time.UTC)
	if day < 1 || date.Year() != year {
		return time.Time{}, 0, "", fmt.Errorf("MiniSEED 年积日无效")
	}
	stamp, err := utc(year, date.Month(), date.Day(), int(b[12]), int(b[13]), int(b[14]), int(little.Uint32(b[4:8])))
	if err != nil {
		return time.Time{}, 0, "", err
	}
	channelCode := b[43] & 3
	if channelCode == 3 {
		return time.Time{}, 0, "", fmt.Errorf("MiniSEED 分量码无效")
	}
	channel := [...]string{"EHZ", "EHN", "EHE"}[channelCode]
	return stamp, int(integer), channel, nil
}

func rawPosition(b []byte) (time.Time, int, error) {
	year := int(little.Uint16(b[:2]) & 0xfff)
	month := time.Month(b[1]>>4 | (b[2]&3)<<4)
	day := int(b[2] >> 2)
	hour, minute, second := int(b[3]&63), int(b[4]&63), int(b[4]>>6|(b[5]&15)<<2)
	ms, us := int(b[5]>>4)|int(b[6]&63)<<4, int(b[6]>>6)|int(b[7])<<2
	if ms > 999 || us > 999 {
		return time.Time{}, 0, fmt.Errorf("RAW 亚秒时间无效")
	}
	stamp, err := utc(year, month, day, hour, minute, second, ms*1_000_000+us*1_000)
	if err != nil {
		return time.Time{}, 0, err
	}
	code := int(b[8] >> 3 & 7)
	if code > 4 || little.Uint16(b[10:12]) != 384 || b[8]&7 == 0 {
		return time.Time{}, 0, fmt.Errorf("RAW 采样率、样本数或通道掩码无效")
	}
	return stamp, [5]int{250, 500, 1000, 2000, 4000}[code], nil
}

var rawChannels = [...]string{"EHZ", "EHN", "EHE"}

// RAW24 has no layout flag. Decode automatically only when both orders
// give the same samples or one separates every channel into narrow bands.
// Never propagate an inference to a different packet.
func inferRawLayout(samples *[384]int32, channels int) string {
	n := len(samples) / channels
	same := true
	var blocked, interleaved int32
	for ch := 0; ch < channels; ch++ {
		lo, hi := samples[ch*n], samples[ch*n]
		minI, maxI := samples[ch], samples[ch]
		for i := 0; i < n; i++ {
			a, b := samples[ch*n+i], samples[i*channels+ch]
			same = same && a == b
			lo, hi = min(lo, a), max(hi, a)
			minI, maxI = min(minI, b), max(maxI, b)
		}
		blocked = max(blocked, hi-lo)
		interleaved = max(interleaved, maxI-minI)
	}
	switch {
	case same || blocked*8 < interleaved:
		return "blocked"
	case interleaved*8 < blocked:
		return "interleaved"
	default:
		return ""
	}
}

func decodeRaw(station Station, b []byte, layout string) ([]Frame, error) {
	stamp, rate, err := rawPosition(b)
	if err != nil {
		return nil, err
	}
	var frames []Frame
	for bit, channel := range rawChannels {
		if b[8]&(1<<bit) != 0 {
			frames = append(frames, Frame{station, channel, stamp, rate, b[3]>>6 == 1, nil})
		}
	}
	var samples [384]int32
	for i := range samples {
		j := 12 + 3*i
		packed := int32(b[j]) | int32(b[j+1])<<8 | int32(b[j+2])<<16
		samples[i] = packed << 8 >> 8
	}
	if len(frames) > 1 && layout == "" {
		layout = inferRawLayout(&samples, len(frames))
		if layout == "" {
			return frames, errRawLayout
		}
	}
	for i := range frames {
		frames[i].Samples = make([]int32, 0, 384/len(frames))
	}
	for i, sample := range samples {
		part := i / (384 / len(frames))
		if layout == "interleaved" {
			part = i % len(frames)
		}
		frames[part].Samples = append(frames[part].Samples, sample)
	}
	return frames, nil
}

func utc(year int, month time.Month, day, hour, minute, second, nanos int) (time.Time, error) {
	if year < 2024 || year > 2261 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59 || nanos >= int(time.Second) {
		return time.Time{}, fmt.Errorf("采样时间无效（%04d-%02d-%02d %02d:%02d:%02d.%09d）",
			year, int(month), day, hour, minute, second, nanos)
	}
	t := time.Date(year, month, day, hour, minute, second, nanos, time.UTC)
	if t.Day() != day || t.Month() != month {
		return time.Time{}, fmt.Errorf("日期无效（%04d-%02d-%02d）", year, int(month), day)
	}
	return t, nil
}

func steim2(data []byte, count int, link *int32) ([]int32, error) {
	last := int32(binary.BigEndian.Uint32(data[8:12]))
	value := int32(binary.BigEndian.Uint32(data[4:8]))
	values := make([]int32, 1, count)
	values[0] = value
	skipFirst := true
	for start := 0; start < len(data) && len(values) < count; start += 64 {
		frame := data[start:min(start+64, len(data))]
		code := binary.BigEndian.Uint32(frame)
		first := 1
		if start == 0 {
			first = 3
		}
		for index := first; index < len(frame)/4 && len(values) < count; index++ {
			word := binary.BigEndian.Uint32(frame[index*4:])
			bits, fields := 0, 0
			switch code >> uint(30-index*2) & 3 {
			case 0:
				continue
			case 1:
				bits, fields = 8, 4
			case 2:
				switch word >> 30 {
				case 1:
					bits, fields = 30, 1
				case 2:
					bits, fields = 15, 2
				case 3:
					bits, fields = 10, 3
				}
			case 3:
				switch word >> 30 {
				case 0:
					bits, fields = 6, 5
				case 1:
					bits, fields = 5, 6
				case 2:
					bits, fields = 4, 7
				}
			}
			if fields == 0 {
				return nil, fmt.Errorf("Steim-2 控制字无效")
			}
			for i := fields - 1; i >= 0 && len(values) < count; i-- {
				change := int32((word>>uint(i*bits))<<uint(32-bits)) >> uint(32-bits)
				if skipFirst {
					skipFirst = false
					if link != nil {
						*link = change
					}
					continue
				}
				value += change
				values = append(values, value)
			}
		}
	}
	if len(values) != count || value != last {
		return nil, fmt.Errorf("Steim-2 样本数或积分常数不匹配")
	}
	return values, nil
}

type Key struct {
	Hour          int64
	Node, Channel string
	Rate          int
}
type Part struct {
	Key        Key
	Index      int
	Samples    []int32
	Locked     bool
	Correction int64
}

// split rounds the first timestamp to the nearest UTC-hour sample tick. The
// remaining samples are spaced by the rate, including across an hour boundary.
func split(f Frame) []Part {
	hour, index, offset := sampleGrid(f.Start, f.Rate)
	correction := SampleOffset(index, f.Rate).Nanoseconds() - offset
	if correction < 0 {
		correction = -correction
	}
	n := f.Rate * 3600
	var output []Part
	for first := 0; first < len(f.Samples); {
		if index == n {
			hour = hour.Add(time.Hour)
			index = 0
		}
		count := min(n-index, len(f.Samples)-first)
		output = append(output, Part{Key{hour.Unix(), f.Station.identity(), f.Channel, f.Rate}, index, f.Samples[first : first+count], f.Locked, correction})
		first += count
		index += count
	}
	return output
}

func sampleGrid(start time.Time, rate int) (time.Time, int, int64) {
	hour := start.UTC().Truncate(time.Hour)
	offset := start.Sub(hour).Nanoseconds()
	index := int(SampleIndex(time.Duration(offset), rate))
	return hour, index, offset
}
