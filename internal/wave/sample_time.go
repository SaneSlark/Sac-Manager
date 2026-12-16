package wave

import "time"

// SampleIndex rounds a signed nanosecond offset to the nearest sample.
// Split whole seconds first so even distant timestamps cannot overflow.
// Halfway points go to the later grid slot, including before the origin.
func SampleIndex(d time.Duration, rate int) int64 {
	const ns = int64(time.Second)
	whole := int64(d/time.Second) * int64(rate)
	frac := int64(d%time.Second) * int64(rate)
	if frac < 0 {
		whole -= int64(rate)
		frac += ns * int64(rate)
	}
	return whole + (frac+ns/2)/ns
}

// SampleOffset converts a sample count to integer nanoseconds once, without
// accumulating the truncation error of a rounded per-sample period.
func SampleOffset(samples, rate int) time.Duration {
	return time.Duration(samples/rate)*time.Second +
		time.Duration(samples%rate)*time.Second/time.Duration(rate)
}
