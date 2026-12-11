package wave

import (
	"math"
	"time"
)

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
	correction := int64(index)*int64(time.Second)/int64(f.Rate) - offset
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
	index := int((offset*int64(rate) + int64(time.Second)/2) / int64(time.Second))
	return hour, index, offset
}

type quality struct {
	Missing, Unlocked, Duplicates, Conflicts int
	Correction                               int64
}

func bit(mask []byte, index int) bool { return mask[index/8]&(1<<uint(index%8)) != 0 }

// The bitmap marks observed slots acquired while the station clock was unlocked.
// A matching locked sample upgrades metadata. Conflicts retain the first
// observation and are reported instead of silently rewriting the signal.
func merge(samples []float32, mask []byte, q *quality, index int, locked bool, data []byte) bool {
	changed := false
	for off := 0; off < len(data)/4; off++ {
		i := index + off
		v := float32(int32(little.Uint32(data[off*4:])))
		flag := byte(1 << uint(i%8))
		if math.IsNaN(float64(samples[i])) {
			q.Missing--
			samples[i] = v
			changed = true
			if !locked {
				mask[i/8] |= flag
				q.Unlocked++
			}
			continue
		}
		if samples[i] == v {
			q.Duplicates++
			if locked && bit(mask, i) {
				mask[i/8] &^= flag
				q.Unlocked--
			}
		} else {
			q.Conflicts++
		}
	}
	return changed
}
