package wave

import "testing"

func TestSyncCounterWindow(t *testing.T) {
	var c syncCounter
	check := func(now int64, want uint64) {
		t.Helper()
		if got := c.lastMinute(now); got != want {
			t.Fatalf("at %d got %d, want %d", now, got, want)
		}
	}
	check(100, 0)
	c.recordAt(100)
	c.recordAt(100)
	c.recordAt(159)
	check(159, 3)
	check(160, 1)
	c.recordAt(160)
	check(160, 2)
	check(220, 0)
}
