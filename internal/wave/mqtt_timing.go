package wave

import "time"

type mqttChannel struct {
	Station
	channel string
}

type mqttClock struct {
	raw, end, anchor time.Time
	rate             int
	last             int32
	crc              uint32
	shift            time.Duration
}

// Owned by the queue consumer. RAW has no Steim link and all its component
// lengths (128, 192, 384) already span whole milliseconds at these rates.
type mqttClocks map[mqttChannel]mqttClock

func (clocks mqttClocks) align(f *Frame, d0 int32, crc uint32) time.Duration {
	key := mqttChannel{f.Station, f.Channel}
	if (f.Rate != 2000 && f.Rate != 4000) || !f.Locked {
		delete(clocks, key)
		return 0
	}
	prev, ok := clocks[key]
	raw := f.Start
	if ok && !raw.After(prev.raw) {
		if raw.Equal(prev.raw) && crc == prev.crc {
			f.Start = raw.Add(prev.shift)
			return prev.shift
		}
		return 0
	}
	// A nonzero Steim D0 should reconstruct the preceding sample from X0.
	// Some encoders emit zero or X0 instead. Neither proves continuity.
	tick := time.Second / time.Duration(f.Rate)
	anchor := raw
	if ok && prev.rate == f.Rate && raw.Nanosecond()%1000000 == 0 &&
		prev.raw.Nanosecond()%1000000 == 0 && raw.Sub(prev.anchor) < 12*time.Second &&
		d0 != 0 && prev.last != 0 && f.Samples[0]-d0 == prev.last &&
		prev.end.Sub(raw).Abs() < time.Millisecond {
		f.Start = prev.end
		if !raw.Equal(prev.end) {
			anchor = prev.anchor
		}
	}
	if !ok && len(clocks) >= 8192 {
		clear(clocks)
	}
	shift := f.Start.Sub(raw)
	clocks[key] = mqttClock{raw: raw, end: f.Start.Add(time.Duration(len(f.Samples)) * tick),
		anchor: anchor, rate: f.Rate, last: f.Samples[len(f.Samples)-1], crc: crc, shift: shift}
	return shift
}
