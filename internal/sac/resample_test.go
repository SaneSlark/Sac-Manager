package sac

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"math"
	"slices"
	"testing"
)

func TestResampleKeepsTimesAndGaps(t *testing.T) {
	for _, order := range []binary.ByteOrder{binary.BigEndian, binary.LittleEndian} {
		t.Run(order.String(), func(t *testing.T) {
			values := []float32{2, 6, 1, 2, 9, -1, 3, 5, 4, float32(math.NaN()), 5, 6, 8, 10}
			h := Header{Points: len(values), Delta: 0.01, order: order}
			var raw bytes.Buffer
			if err := binary.Write(&raw, h.order, values); err != nil {
				t.Fatal(err)
			}
			for _, tt := range []struct {
				method  string
				indices []int
				values  []float32
				gap     int
			}{
				{"decimate", []int{0, 4, 8, 12}, []float32{2, 9, 0, 8}, 2},
				{"extrema", []int{1, 2, 4, 5, 8, 12, 13}, []float32{6, 1, 9, -1, 0, 8, 10}, 4},
			} {
				t.Run(tt.method, func(t *testing.T) {
					got, err := Resample(t.Context(), bytes.NewReader(raw.Bytes()), h, 40, tt.method)
					if err != nil {
						t.Fatal(err)
					}
					if !slices.Equal(got.Indices, tt.indices) || !slices.Equal(got.Values, tt.values) || !slices.Equal(got.Gaps, []int{tt.gap}) {
						t.Fatalf("unexpected display samples: %+v", got)
					}
					if got.Mean != 60.0/13 {
						t.Fatalf("mean: got %#v, want %#v", got.Mean, 60.0/13)
					}
					if got.Peak != got.Mean+1 {
						t.Fatalf("peak: got %#v, want %#v", got.Peak, got.Mean+1)
					}
					if got.IntervalMS != 40 {
						t.Fatalf("interval: got %#v, want %#v", got.IntervalMS, 40)
					}
					if got.Missing != 1 {
						t.Fatalf("missing: got %#v, want %#v", got.Missing, 1)
					}
				})
			}
		})
	}
}

func TestResampleRejectsInvalidOptionsBeforeReading(t *testing.T) {
	h := Header{Points: 1, Delta: 1, order: binary.LittleEndian}
	for _, tc := range []struct {
		interval int
		method   string
	}{
		{0, "extrema"}, {60001, "decimate"}, {1, "unknown"},
	} {
		data := bytes.NewReader(make([]byte, 4))
		if _, err := Resample(t.Context(), data, h, tc.interval, tc.method); err == nil || data.Len() != 4 {
			t.Fatalf("invalid settings %+v consumed input or succeeded", tc)
		}
	}
}

func TestResampleLimitAndCancellation(t *testing.T) {
	h := Header{Points: maxPreviewBins + 1, Delta: 0.001, order: binary.LittleEndian}
	raw := make([]byte, 4*h.Points)
	got, err := Resample(context.Background(), bytes.NewReader(raw), h, 1, "decimate")
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Indices) != (h.Points+1)/2 || got.IntervalMS != 2 || got.Peak != 0 {
		t.Fatalf("count=%d interval=%v peak=%v err=%v", len(got.Indices), got.IntervalMS, got.Peak, err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err = Resample(ctx, bytes.NewReader(nil), h, 1, "decimate"); !errors.Is(err, context.Canceled) {
		t.Fatalf("expected cancellation, got %v", err)
	}
}
