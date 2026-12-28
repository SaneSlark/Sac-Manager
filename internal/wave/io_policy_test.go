package wave

import "testing"

func TestSyncCounterWindow(t *testing.T) {
	for _, tc := range []struct {
		name   string
		events []int64
		now    int64
		want   uint64
	}{
		{"empty", nil, 100, 0},
		{"same second", []int64{100, 100, 159}, 159, 3},
		{"exclusive lower bound", []int64{100, 100, 159}, 160, 1},
		{"reuse slot", []int64{100, 100, 159, 160}, 160, 2},
		{"expired", []int64{159, 160}, 220, 0},
		{"ignore future", []int64{159, 160, 161}, 160, 2},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var counter syncCounter
			for _, second := range tc.events {
				counter.recordAt(second)
			}
			if got := counter.lastMinute(tc.now); got != tc.want {
				t.Fatalf("at %d got %d, want %d", tc.now, got, tc.want)
			}
		})
	}
}
