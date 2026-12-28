package jopens

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"regexp"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func TestStreamRecordIsolationAndWriteRetry(t *testing.T) {
	start := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.Contains(r.URL.Path, "/login;"):
			http.SetCookie(w, &http.Cookie{Name: "JSESSIONID", Value: "session", Path: "/"})
			fmt.Fprint(w, "OK login")
		case strings.Contains(r.URL.Path, "/retr;"):
			for i := range 4 {
				b := fixture(start.Add(time.Duration(i) * 4 * time.Second))[:512]
				b[5] += byte(i)
				if i == 1 || i == 2 {
					b[75]++ // Steim reverse integration check fails
				}
				if i == 1 {
					b[54] = 8
					b = b[:256]
				}
				w.Write(b)
			}
		}
	}))
	defer srv.Close()
	for _, persistent := range []bool{false, true} {
		m := &Manager{liveStats: map[string]ChannelStats{}}
		calls := 0
		m.save = func(ctx context.Context, frames []wave.Frame) error {
			calls++
			if len(frames) != 2 || !frames[0].Start.Equal(start) || !frames[1].Start.Equal(start.Add(12*time.Second)) {
				t.Fatalf("unexpected frames after corrupt records: %+v", frames)
			}
			if calls == 1 || persistent {
				return errors.New("storage unavailable")
			}
			return nil
		}
		base, _ := endpoint(srv.URL)
		err := m.runStream(t.Context(), Config{Address: base, Timeout: 30}, "GU.B0061", map[string]bool{testID: true})
		var counts MinuteCounts
		for _, row := range m.health.rows {
			counts.DecodeErrors += row.Live.DecodeErrors
			counts.WriteRetries += row.Live.WriteRetries
			counts.Failed += row.Live.Failed
			counts.Samples += row.Live.Samples
			counts.LastDecodeError += row.Live.LastDecodeError
		}
		if err == nil || calls != 2 || counts.DecodeErrors != 2 || counts.WriteRetries != 1 || !strings.Contains(counts.LastDecodeError, testID) {
			t.Fatalf("calls=%d err=%v counts=%+v", calls, err, counts)
		}
		if persistent {
			if counts.Failed != 1 || counts.Samples != 0 || !strings.Contains(err.Error(), "storage unavailable") {
				t.Fatal(counts, err)
			}
		} else if counts.Failed != 0 || counts.Samples != 8 || !strings.Contains(err.Error(), "已断开") {
			t.Fatal(counts, err)
		}
	}
}

func TestStreamRejectsUnknownRecordBoundary(t *testing.T) {
	b := fixture(time.Now().UTC())
	b[54] = 7
	for _, raw := range [][]byte{b, fixture(time.Now().UTC())[:500]} {
		out := newStreamBuffer(2)
		err := new(streamQueueStats).read(t.Context(), bytes.NewReader(raw), map[string]bool{testID: true}, out)
		if !errors.Is(err, invalid) || len(out.items) != 0 {
			t.Fatal(err, len(out.items))
		}
	}
}

func TestInvalidStreamTimesOutAndResubscribes(t *testing.T) {
	var subscriptions atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.Contains(r.URL.Path, "/login;"):
			http.SetCookie(w, &http.Cookie{Name: "JSESSIONID", Value: "session", Path: "/"})
			fmt.Fprint(w, "OK login")
		case strings.Contains(r.URL.Path, "/retr;"):
			b := fixture(time.Now().UTC())[:512]
			if subscriptions.Add(1) > 1 {
				w.Write(b)
				return
			}
			b[75]++
			for {
				w.Write(b)
				w.(http.Flusher).Flush()
				select {
				case <-r.Context().Done():
					return
				case <-time.After(50 * time.Millisecond):
				}
			}
		}
	}))
	defer srv.Close()
	ctx, cancel := context.WithTimeout(t.Context(), 6*time.Second)
	defer cancel()
	m := &Manager{liveStats: map[string]ChannelStats{}}
	saved := 0
	m.save = func(_ context.Context, frames []wave.Frame) error {
		saved += len(frames)
		cancel()
		return nil
	}
	base, _ := endpoint(srv.URL)
	m.subscribe(ctx, Config{Address: base, Timeout: 1, Channels: []string{testID}})
	if saved != 1 {
		t.Fatalf("saved: got %#v, want %#v", saved, 1)
	}
	if actual := subscriptions.Load(); actual != 2 {
		t.Fatalf("subscriptions.Load(): got %#v, want %#v", actual, 2)
	}
	if m.status.Stream.Reconnects != 1 {
		t.Fatalf("m.status.Stream.Reconnects: got %#v, want %#v", m.status.Stream.Reconnects, 1)
	}
}

func TestStreamSessionAndHotStop(t *testing.T) {
	const secret = "test-secret"
	var logins, logouts atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch strings.TrimPrefix(r.URL.Path, "/jopens-sss/sss/") {
		case "login;user=reader;pass=" + secret:
			logins.Add(1)
			http.SetCookie(w, &http.Cookie{Name: "JSESSIONID", Value: "abc", Path: "/jopens-sss"})
			fmt.Fprintln(w, "OK login")
		case "retr;staList=GU.B0061":
			if cookie, err := r.Cookie("JSESSIONID"); err != nil || cookie.Value != "abc" {
				t.Error("missing login session")
				return
			}
			b := fixture(time.Now().UTC())[:512]
			copy(b[15:], "EHN")
			w.Write(b)
			copy(b[15:], "EHZ")
			w.Write(b[:40])
			w.(http.Flusher).Flush()
			w.Write(b[40:])
			w.(http.Flusher).Flush()
			<-r.Context().Done()
		case "logout":
			logouts.Add(1)
		default:
			http.Error(w, "ERR", 403)
		}
	}))
	defer srv.Close()
	db, err := state.Open(filepath.Join(t.TempDir(), "test.db"), "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	save := func(ctx context.Context, frames []wave.Frame) error {
		if len(frames) != 1 || frames[0].Channel != "EHZ" {
			t.Error("unexpected channel")
		}
		return nil
	}
	ctx := t.Context()
	m, err := New(ctx, db, save)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	c := Config{Version: 2, Timeout: 30, Reconnect: 5, Repair: defaultPolicy(), Username: "reader", Address: srv.URL, Realtime: true, Channels: []string{testID}, Interval: 60}
	if err = m.Update(ctx, c); err == nil {
		t.Fatal("accepted missing password")
	}
	c.Password = secret
	if err = m.Login(ctx, c); err != nil {
		t.Fatal(err)
	}
	if err = m.Update(ctx, c); err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(5 * time.Second)
	for m.Status().Stream.Samples == 0 && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	s := m.Status()
	if logins.Load() != 1 || logouts.Load() != 0 {
		t.Fatal("stream did not reuse the settings login")
	}
	if !s.Stream.Connected || s.Stream.Online != 1 || s.Stream.Samples != 4 || !s.PasswordSet {
		t.Fatal(s.Stream)
	}
	body, _ := json.Marshal(s)
	if strings.Contains(string(body), secret) {
		t.Fatal("password returned")
	}
	c = s.Config
	c.Realtime = false
	if err = m.Update(ctx, c); err != nil || m.Status().Stream.Enabled {
		t.Fatal(err)
	}
	m.Close()
	other, err := New(ctx, db, save)
	if err != nil {
		t.Fatal(err)
	}
	defer other.Close()
	if err = other.Login(ctx, c); err != nil {
		t.Fatal(err)
	}
	c.Address = "http://example.invalid"
	if err = other.Login(ctx, c); err == nil || !strings.Contains(err.Error(), "密码") {
		t.Fatal("reused secret across servers")
	}
}

func TestWideSubscriptionFiltersLocally(t *testing.T) {
	ids := []string{}
	for i := 1; i <= 202; i++ {
		ids = append(ids, fmt.Sprintf("GU.B%04d.00.EHZ", i))
	}
	query, selected := subscription(ids)
	if query != ".*" || len(selected) != 202 || !selected[ids[201]] || selected["GU.B0202.00.EHN"] {
		t.Fatal(query, len(selected))
	}
	small, _ := subscription([]string{"GU.B0001.00.EHN", ids[0], ids[1]})
	if small != "GU.B0001 GU.B0002" {
		t.Fatalf("small: got %#v, want %#v", small, "GU.B0001 GU.B0002")
	}
}

func TestCompactStationCoverageAndFallback(t *testing.T) {
	var ids []string
	for _, first := range []int{61, 3000} {
		for i := first; i <= first+100; i++ {
			ids = append(ids, fmt.Sprintf("GU.B%04d.00.EHZ", i))
			if first == 3000 {
				ids = append(ids, fmt.Sprintf("GU.B%04d.00.EHE", i), fmt.Sprintf("GU.B%04d.00.EHN", i))
			}
		}
	}
	query := compactStations(ids)
	t.Log("encoded bytes", len(url.PathEscape(query)))
	re := regexp.MustCompile(query)
	for i := 0; i < 10000; i++ {
		want := i >= 61 && i <= 161 || i >= 3000 && i <= 3100
		if actual := re.MatchString(fmt.Sprintf("GU.B%04d", i)); actual != want {
			t.Fatalf("%s: got %#v, want %#v", "re.MatchString(fmt.Sprintf(\"GU.B%04d\", i))", actual, want)
		}
	}
	for _, id := range []string{"GX.B0061", "GUxB0061", "GU.B00610", "XGU.B0061"} {
		if re.MatchString(id) {
			t.Fatal(id)
		}
	}
	sparse := []string{}
	for i := 0; i < 200; i++ {
		sparse = append(sparse, fmt.Sprintf("GU.B%04d.00.EHZ", 10*i))
	}
	if compactStations(sparse) != ".*" {
		t.Fatal("oversized regex")
	}
	var requests atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.Contains(r.URL.Path, "/login;"):
			http.SetCookie(w, &http.Cookie{Name: "JSESSIONID", Value: "abc", Path: "/"})
			fmt.Fprint(w, "OK login")
		case strings.Contains(r.URL.Path, "/retr;"):
			if requests.Add(1) == 1 {
				if !strings.HasSuffix(r.URL.Path, "staList="+query) {
					t.Error(r.URL.Path)
				}
				http.Error(w, "ERR", 400)
				return
			}
			if !strings.HasSuffix(r.URL.Path, "staList=.*") {
				t.Error(r.URL.Path)
			}
			w.Write(fixture(time.Now().UTC())[:512])
		}
	}))
	defer srv.Close()
	ctx, cancel := context.WithTimeout(t.Context(), 4*time.Second)
	defer cancel()
	m := &Manager{liveStats: map[string]ChannelStats{}}
	m.save = func(context.Context, []wave.Frame) error { cancel(); return nil }
	base, _ := endpoint(srv.URL)
	m.subscribe(ctx, Config{Address: base, Timeout: 30, Channels: ids, CompactStations: true})
	if requests.Load() != 2 || !m.status.Stream.Wide || m.status.Stream.Compact || ctx.Err() != context.Canceled {
		t.Fatal(requests.Load(), m.status.Stream)
	}
}
