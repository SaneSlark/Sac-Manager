package sac

import (
	"context"
	"encoding/binary"
	"fmt"
	"io"
	"math"
	"os"
	"strings"
	"time"
)

var China = time.FixedZone("UTC+08", 8*3600)

type Header struct {
	Station string    `json:"station"`
	Channel string    `json:"channel"`
	Start   time.Time `json:"start"`
	Delta   float64   `json:"delta"`
	Points  int       `json:"points"`
	order   binary.ByteOrder
}

func Read(file *os.File) (Header, error) {
	info, err := file.Stat()
	if err != nil {
		return Header{}, err
	}
	return ReadPrefix(file, info.Size())
}

func ReadPrefix(file io.Reader, size int64) (Header, error) {
	var h Header
	var header [632]byte
	if _, err := io.ReadFull(file, header[:]); err != nil {
		return h, err
	}
	for _, order := range []binary.ByteOrder{binary.LittleEndian, binary.BigEndian} {
		version := order.Uint32(header[304:308])
		if version == 6 || version == 7 {
			h.order = order
			break
		}
	}
	if h.order == nil {
		return h, fmt.Errorf("unrecognized SAC header version")
	}
	integer := func(index int) int {
		start := 280 + index*4
		return int(int32(h.order.Uint32(header[start : start+4])))
	}
	value := func(index int) float64 {
		return float64(math.Float32frombits(h.order.Uint32(header[index*4 : index*4+4])))
	}
	text := func(index int) string {
		start := 440 + index*8
		s := strings.TrimSpace(string(header[start : start+8]))
		if s == "-12345" {
			return ""
		}
		return s
	}
	year, day, hour, minute, second, millis := integer(0), integer(1), integer(2), integer(3), integer(4), integer(5)
	if year < 1900 || year > 9999 || day < 1 || day > 366 || hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 60 || millis < 0 || millis > 999 {
		return h, fmt.Errorf("invalid SAC timestamp")
	}
	dayStart := time.Date(year, 1, day, 0, 0, 0, 0, time.UTC)
	if dayStart.Year() != year {
		return h, fmt.Errorf("invalid SAC day of year")
	}
	start := dayStart.Add(time.Duration(hour)*time.Hour + time.Duration(minute)*time.Minute + time.Duration(second)*time.Second + time.Duration(millis)*time.Millisecond)
	if begin := value(5); begin != -12345 && !math.IsNaN(begin) && !math.IsInf(begin, 0) && math.Abs(begin) < 1e9 {
		start = start.Add(time.Duration(begin * float64(time.Second)))
	}
	h.Start, h.Delta, h.Points, h.Station, h.Channel = start, value(0), integer(9), text(0), text(20)
	if h.Points <= 0 || int64(h.Points)*4+632 > size || h.Delta <= 0 || math.IsNaN(h.Delta) || math.IsInf(h.Delta, 0) || integer(35) != 1 || integer(15) != 1 {
		return h, fmt.Errorf("invalid or unsupported SAC time series")
	}
	return h, nil
}

// CountMissing reads the samples following ReadPrefix. As in Resample,
// non-finite samples are gaps, including the NaNs in partial grids.
func (h Header) CountMissing(ctx context.Context, r io.Reader, buf []byte) (int, error) {
	if len(buf) < 4 {
		return 0, io.ErrShortBuffer
	}
	missing := 0
	for remaining := h.Points; remaining > 0; {
		if err := ctx.Err(); err != nil {
			return 0, err
		}
		n := min(remaining, len(buf)/4)
		if _, err := io.ReadFull(r, buf[:4*n]); err != nil {
			return 0, err
		}
		for i := 0; i < n; i++ {
			if h.order.Uint32(buf[4*i:])&0x7f800000 == 0x7f800000 {
				missing++
			}
		}
		remaining -= n
	}
	return missing, nil
}

type Bin struct {
	Time float64  `json:"t"`
	Min  *float32 `json:"min"`
	Max  *float32 `json:"max"`
}

func Envelope(file *os.File, h Header, limit int) ([]Bin, error) {
	if limit <= 0 || limit > 4000 {
		return nil, fmt.Errorf("invalid waveform point limit")
	}
	width := (h.Points + limit - 1) / limit
	result := make([]Bin, 0, limit)
	buf := make([]byte, 128*1024)
	lo, hi := float32(math.Inf(1)), float32(math.Inf(-1))
	for index := 0; index < h.Points; {
		count := min(len(buf)/4, h.Points-index)
		if _, err := io.ReadFull(file, buf[:count*4]); err != nil {
			return nil, err
		}
		for off := 0; off < count; off++ {
			v := math.Float32frombits(h.order.Uint32(buf[off*4 : off*4+4]))
			index++
			if !math.IsNaN(float64(v)) && !math.IsInf(float64(v), 0) {
				lo = min(lo, v)
				hi = max(hi, v)
			}
			if index%width == 0 || index == h.Points {
				bin := Bin{Time: float64(index-1) * h.Delta}
				if lo <= hi {
					a, b := lo, hi
					bin.Min, bin.Max = &a, &b
				}
				result = append(result, bin)
				lo, hi = float32(math.Inf(1)), float32(math.Inf(-1))
			}
		}
	}
	return result, nil
}
