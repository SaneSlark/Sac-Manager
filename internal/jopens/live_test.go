package jopens

import (
	"context"
	"encoding/binary"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"sacmanager/internal/sac"
	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

const testID = "GU.B0061.00.EHZ"

func TestShortAWSResponse(t *testing.T) {
	start := time.Date(2020, 12, 1, 0, 0, 0, 0, time.UTC)
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch calls.Add(1) {
		case 1:
			fmt.Fprint(w, "OK 0 packets\r\n")
		case 2:
			w.Write(fixture(start))
		default:
			if !strings.Contains(r.URL.Path, ";beg=2020-12-01 07:48:01;end=2020-12-01 08:12:07") {
				t.Error(r.URL.Path)
			}
			w.Write(fixture(start)[:512])
			w.Write(fixture(start.Add(4 * time.Second))[:512])
			fmt.Fprint(w, "OK 2 packets\r\n")
		}
	}))
	defer srv.Close()
	f, err := fetchCovered(t.Context(), srv.URL+"/", testID, start.Add(time.Second), start.Add(7*time.Second))
	if err != nil {
		t.Fatal(err)
	}
	if len(f) != 2 || len(f[0].Samples) != 3 || len(f[1].Samples) != 3 || !f[0].Start.Equal(start.Add(time.Second)) {
		t.Fatal(f, err)
	}
}

func TestOversizedAWSWindow(t *testing.T) {
	start := time.Date(2020, 12, 1, 0, 0, 0, 0, time.UTC)
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := calls.Add(1)
		if n <= 3 {
			// Too large even after removing all padding.
			w.Header().Set("Content-Length", fmt.Sprint(awsLimit+1))
			w.WriteHeader(200)
			return
		}
		// Both halves return the same whole records around the split.
		if n == 4 && !strings.HasSuffix(r.URL.Path, ";end=2020-12-01 08:00:03") || n == 5 && !strings.Contains(r.URL.Path, ";beg=2020-12-01 08:00:03") {
			t.Error(r.URL.Path)
		}
		w.Write(fixture(start)[:512])
		w.Write(fixture(start.Add(4 * time.Second))[:512])
	}))
	defer srv.Close()
	end := start.Add(7 * time.Second)
	frames, err := fetchWindow(t.Context(), srv.URL+"/", testID, start, end, 12*time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	if calls.Load() != 5 || !continuous(frames, start, end) || len(frames) != 3 {
		t.Fatal(err, calls.Load(), frames)
	}
}

func TestAWS4000ReadOnly(t *testing.T) {
	base := os.Getenv("SAC_TEST_AWS_URL")
	if base == "" {
		t.Skip("requires an AWS archive with the B3001 test interval")
	}
	start := time.Date(2026, 12, 1, 5, 0, 0, 0, sac.China)
	end := start.Add(5 * time.Minute)
	f, err := fetchCovered(t.Context(), base, "GU.B3001.00.EHE", start, end)
	if err != nil {
		t.Fatal(err)
	}
	var points [1200000]bool
	count := 0
	for _, r := range f {
		i := int(r.Start.Sub(start) / (250 * time.Microsecond))
		if r.Rate != 4000 || i < 0 || i+len(r.Samples) > len(points) {
			t.Fatal("out of window")
		}
		for j := range r.Samples {
			if !points[i+j] {
				count++
				points[i+j] = true
			}
		}
	}
	t.Log("covered points", count)
	if count < 1199163 {
		t.Fatal(count)
	}
}

// One Steim2 frame with four differences and a JOPENS trailer.
func fixture(t time.Time) []byte {
	b := make([]byte, 512+128)
	copy(b, "000001D B006100EHZGU")
	put := func(i, n int) { binary.BigEndian.PutUint16(b[i:], uint16(n)) }
	put(20, t.Year())
	put(22, t.YearDay())
	b[24], b[25], b[26] = byte(t.Hour()), byte(t.Minute()), byte(t.Second())
	put(30, 4)
	put(32, 1)
	put(34, 1)
	put(44, 64)
	put(46, 48)
	put(48, 1000)
	b[52], b[53], b[54] = 11, 1, 9
	b[64] = 1
	b[71] = 10
	b[75] = 12
	copy(b[76:], []byte{0, 2, 255, 1})
	copy(b[512:], "OK 1 packets\r\n")
	return b
}
func TestDecodeWindow(t *testing.T) {
	start := time.Date(2026, 12, 12, 4, 0, 0, 0, time.UTC)
	b := fixture(start)
	frames, err := decode(b, testID, start.Add(time.Second), start.Add(3*time.Second))
	if err != nil {
		t.Fatal(err)
	}
	if len(frames) != 1 || !slices.Equal(frames[0].Samples, []int32{12, 11}) || !frames[0].Start.Equal(start.Add(time.Second)) {
		t.Fatal(frames, err)
	}
	for _, offset := range []int{8, 46, 54, 75, 515} {
		bad := slices.Clone(b)
		bad[offset]++
		if _, err := decode(bad, testID, start, start.Add(4*time.Second)); err == nil {
			t.Fatalf("accepted corrupted byte %d", offset)
		}
	}
}

func TestHotSettingsAndPersistence(t *testing.T) {
	seen := make(chan struct{}, 1)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/jopens-ws/app/aws/menu" {
			fmt.Fprintln(w, "OK 1\n"+testID)
			return
		}
		select {
		case seen <- struct{}{}:
		default:
		}
		<-r.Context().Done()
	}))
	defer srv.Close()
	db, err := state.Open(filepath.Join(t.TempDir(), "test.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	ctx := t.Context()
	ids, err := Menu(ctx, srv.URL+"/jopens-sss/")
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(ids, []string{testID}) {
		t.Fatal(ids, err)
	}
	m, err := New(ctx, db, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	cfg := Config{Version: 2, Timeout: 30, Reconnect: 5, Repair: defaultPolicy(), Address: srv.URL, Channels: ids, Scheduled: ids, Interval: 60, Delay: 20, Enabled: true}
	if err = m.Update(ctx, cfg); err != nil {
		t.Fatal(err)
	}
	select {
	case <-seen:
	case <-time.After(3 * time.Second):
		t.Fatal("worker not started")
	}
	cfg.Enabled = false
	if err = m.Update(ctx, cfg); err != nil || m.Status().Auto.Running {
		t.Fatal(err)
	}
	m.Close()
	other, err := New(ctx, db, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer other.Close()
	if other.Status().Config.Delay != 20 || other.Status().Config.Enabled {
		t.Fatal(other.Status())
	}
}

func TestHistory(t *testing.T) {
	start := time.Date(2020, 12, 12, 4, 0, 0, 0, time.UTC)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		expected := "/jopens-ws/app/aws/gwfc;chan=" + testID + ";beg=" + start.In(sac.China).Format(time.DateTime) + ";end=2020-12-12 12:00:04"
		if r.URL.Path != expected {
			t.Error(r.URL.Path)
		}
		w.Write(fixture(start))
	}))
	defer srv.Close()
	db, err := state.Open(filepath.Join(t.TempDir(), "test.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	m, err := New(t.Context(), db, func(ctx context.Context, frames []wave.Frame) error {
		if !slices.Equal(frames[0].Samples, []int32{10, 12, 11, 12}) {
			t.Error(frames)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	cfg := Config{Address: srv.URL, Channels: []string{testID}, Interval: 60}
	waiting := make(chan struct{}, 1)
	m.HistorySpace = func() error {
		waiting <- struct{}{}
		return fmt.Errorf("low disk space")
	}
	if err = m.History(cfg, start, start.Add(4*time.Second)); err != nil {
		t.Fatal(err)
	}
	select {
	case <-waiting:
	case <-time.After(3 * time.Second):
		t.Fatal("missing capacity check")
	}
	m.StopHistory()
	m.workers.Wait()
	if p := m.Status().History; p.Samples != 0 || p.Running {
		t.Fatal(p)
	}
	m.HistorySpace = nil
	m.Close()
	m, err = New(t.Context(), db, m.save)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	if err = m.ResumeHistory(); err != nil {
		t.Fatal(err)
	}
	m.workers.Wait()
	if p := m.Status().History; p.Samples != 4 || p.Failed != 0 || p.Running {
		t.Fatal(p)
	}
}
