package sac

import (
	"encoding/binary"
	"fmt"
	"io"
	"math"
	"time"
)

type Grid struct {
	Station, Channel, Network, Group string
	Hour                             time.Time
	Rate                             int
	Samples                          []float32
}

// WriteGrid writes little-endian SAC v6 with an exact UTC hour in the header.
// Missing grid positions remain IEEE NaN and do not participate in statistics.
func WriteGrid(w io.Writer, grid Grid) error {
	n := len(grid.Samples)
	if grid.Rate < 1 || n != grid.Rate*3600 {
		return fmt.Errorf("SAC grid is not one hour")
	}
	header := GridHeader(grid, n)
	if _, err := w.Write(header[:]); err != nil {
		return err
	}
	var buf [128 * 1024]byte
	for first := 0; first < n; {
		count := min(len(buf)/4, n-first)
		for i, value := range grid.Samples[first : first+count] {
			binary.LittleEndian.PutUint32(buf[4*i:], math.Float32bits(value))
		}
		if _, err := w.Write(buf[:4*count]); err != nil {
			return err
		}
		first += count
	}
	return nil
}

// GridHeader represents the available prefix of an hourly SAC trace.
func GridHeader(grid Grid, n int) [632]byte {
	var header [632]byte
	put := func(offset int, value uint32) { binary.LittleEndian.PutUint32(header[offset:], value) }
	flt := func(index int, value float32) { put(index*4, math.Float32bits(value)) }
	integer := func(index int, value int32) { put(280+index*4, uint32(value)) }
	for i := 0; i < 70; i++ {
		flt(i, -12345)
	}
	for i := 0; i < 40; i++ {
		integer(i, -12345)
	}
	for i := 0; i < 24; i++ {
		copy(header[440+i*8:], "-12345  ")
	}
	text := func(index int, label string) {
		b := header[440+index*8 : 448+index*8]
		copy(b, "        ")
		copy(b, label)
	}
	lo, hi, total, count := float32(math.Inf(1)), float32(math.Inf(-1)), float64(0), 0
	for _, sample := range grid.Samples {
		if !math.IsNaN(float64(sample)) {
			lo = min(lo, sample)
			hi = max(hi, sample)
			total += float64(sample)
			count++
		}
	}
	if count > 0 {
		flt(1, lo)
		flt(2, hi)
		flt(56, float32(total/float64(count)))
	}
	flt(0, 1/float32(grid.Rate))
	flt(5, 0)
	flt(6, float32(float64(n-1)/float64(grid.Rate)))
	start := grid.Hour.UTC()
	for offset, value := range []int{start.Year(), start.YearDay(), start.Hour(), 0, 0, 0, 6} {
		integer(offset, int32(value))
	}
	integer(9, int32(n))
	integer(15, 1)
	integer(17, 9)
	integer(35, 1)
	integer(37, 1)
	integer(38, 0)
	text(0, grid.Station)
	text(3, grid.Group)
	text(20, grid.Channel)
	text(21, grid.Network)
	return header
}

// ReadGrid uses the existing header parser and decodes a single evenly spaced trace.
func ReadGrid(r io.Reader, size int64, n int) (Header, []float32, error) {
	h, err := ReadPrefix(r, size)
	if err != nil {
		return h, nil, err
	}
	if h.Points != n || size != 632+int64(4*n) {
		return h, nil, fmt.Errorf("SAC grid size mismatch")
	}
	values := make([]float32, n)
	var buf [128 * 1024]byte
	for first := 0; first < n; {
		count := min(len(buf)/4, n-first)
		if _, err := io.ReadFull(r, buf[:4*count]); err != nil {
			return h, nil, err
		}
		for i := 0; i < count; i++ {
			values[first+i] = math.Float32frombits(h.order.Uint32(buf[4*i:]))
		}
		first += count
	}
	return h, values, nil
}
