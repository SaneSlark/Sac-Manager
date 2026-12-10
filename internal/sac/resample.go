package sac

import (
	"context"
	"fmt"
	"io"
	"math"
)

const maxPreviewBins = 90000

// DisplayTrace stores sample indices in the original SAC grid. Gaps lists
// positions in the returned arrays that must break the displayed line.
type DisplayTrace struct {
	Indices    []int     `json:"indices"`
	Values     []float32 `json:"values"`
	Gaps       []int     `json:"gaps"`
	Missing    int       `json:"missing_samples"`
	Mean       float64   `json:"mean"`
	Peak       float64   `json:"peak"`
	IntervalMS float64   `json:"interval_ms"`
}

func Resample(ctx context.Context, source io.Reader, h Header, intervalMS int, method string) (DisplayTrace, error) {
	if intervalMS < 1 || intervalMS > 60000 || (method != "decimate" && method != "extrema") {
		return DisplayTrace{}, fmt.Errorf("invalid waveform resampling settings")
	}
	step := max(1+(h.Points-1)/maxPreviewBins, int(min(float64(h.Points), math.Round(float64(intervalMS)/1000/h.Delta))))
	bins := 1 + (h.Points-1)/step
	limit := bins
	if method == "extrema" {
		limit = min(h.Points, 2*bins)
	}
	result := DisplayTrace{
		Indices: make([]int, 0, limit), Values: make([]float32, 0, limit),
		Gaps: make([]int, 0), IntervalMS: float64(step) * h.Delta * 1000,
	}
	add := func(index int, value float32) {
		result.Indices = append(result.Indices, index)
		result.Values = append(result.Values, value)
	}

	var buffer [128 * 1024]byte
	var sum float64
	var valid int
	globalMin, globalMax := math.Inf(1), math.Inf(-1)
	var first, low, high float32
	var lowAt, highAt int
	gap := false
	binStart := 0
	binEnd := min(step, h.Points)
	for index := 0; index < h.Points; {
		if err := ctx.Err(); err != nil {
			return DisplayTrace{}, err
		}
		count := min(len(buffer)/4, h.Points-index)
		if _, err := io.ReadFull(source, buffer[:count*4]); err != nil {
			return DisplayTrace{}, err
		}
		for offset := 0; offset < count; offset++ {
			bits := h.order.Uint32(buffer[offset*4:])
			value := math.Float32frombits(bits)
			if index == binStart {
				first = value
				low, high = float32(math.Inf(1)), float32(math.Inf(-1))
				gap = false
			}
			if bits&0x7f800000 == 0x7f800000 {
				gap = true
			} else {
				v := float64(value)
				sum += v
				valid++
				globalMin, globalMax = min(globalMin, v), max(globalMax, v)
				if value < low {
					low, lowAt = value, index
				}
				if value > high {
					high, highAt = value, index
				}
			}
			index++
			if index != binEnd {
				continue
			}
			switch {
			case gap:
				result.Gaps = append(result.Gaps, len(result.Values))
				add(binStart, 0)
			case method == "decimate":
				add(binStart, first)
			case lowAt == highAt:
				add(lowAt, low)
			case lowAt < highAt:
				add(lowAt, low)
				add(highAt, high)
			default:
				add(highAt, high)
				add(lowAt, low)
			}
			binStart = binEnd
			binEnd += min(step, h.Points-binEnd)
		}
	}
	if valid > 0 {
		result.Mean = sum / float64(valid)
		result.Peak = max(globalMax-result.Mean, result.Mean-globalMin)
	}
	result.Missing = h.Points - valid
	return result, nil
}
