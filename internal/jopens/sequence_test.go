package jopens

import (
	"bytes"
	"context"
	"encoding/binary"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"regexp"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// Test only. A server cursor must never be inferred from the six digits in
// a MiniSEED header. Compare the actual record bytes across two sessions.
func probeReplay(ctx context.Context, c Config, station, sn string) (string, []byte, error) {
	s, err := login(ctx, c)
	if err != nil {
		return "", nil, err
	}
	defer s.close()
	open := func(path string) (io.ReadCloser, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.base+path, nil)
		if err != nil {
			return nil, err
		}
		res, err := s.client.Do(req)
		if err != nil {
			return nil, err
		}
		if res.StatusCode != 200 {
			res.Body.Close()
			return nil, fmt.Errorf("HTTP %d", res.StatusCode)
		}
		return res.Body, nil
	}
	if sn == "" {
		body, err := open("glsn")
		if err != nil {
			return "", nil, err
		}
		raw, err := io.ReadAll(io.LimitReader(body, 1025))
		body.Close()
		if err != nil {
			return "", nil, err
		}
		match := regexp.MustCompile(`^(?:OK\s+)?([0-9]{1,20})$`).FindSubmatch(bytes.Trim(raw, " \t\r\n\x00"))
		if len(raw) > 1024 || match == nil {
			return "", nil, fmt.Errorf("unrecognized glsn response")
		}
		sn = string(match[1])
	}
	body, err := open("retr;staList=" + url.PathEscape(station) + ";sn=" + sn)
	if err != nil {
		return "", nil, err
	}
	defer body.Close()
	var records []byte
	for range 2 {
		b := make([]byte, 512)
		if _, err = io.ReadFull(body, b[:256]); err != nil {
			return "", nil, err
		}
		off := int(binary.BigEndian.Uint16(b[46:]))
		if off < 48 || off > 248 || binary.BigEndian.Uint16(b[off:]) != 1000 || (b[off+6] != 8 && b[off+6] != 9) {
			return "", nil, fmt.Errorf("probe requires a leading blockette 1000 and 256/512 byte records")
		}
		b = b[:1<<b[off+6]]
		if _, err = io.ReadFull(body, b[256:]); err != nil {
			return "", nil, err
		}
		if strings.TrimSpace(string(b[18:20]))+"."+strings.TrimSpace(string(b[8:13])) != station {
			return "", nil, fmt.Errorf("unexpected station")
		}
		records = append(records, b...)
	}
	return sn, records, nil
}

func TestSSSReplayProbe(t *testing.T) {
	var sessions atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch strings.TrimPrefix(r.URL.Path, "/jopens-sss/sss/") {
		case "login;user=test;pass=test":
			sessions.Add(1)
			http.SetCookie(w, &http.Cookie{Name: "sid", Value: "test", Path: "/"})
			fmt.Fprint(w, "OK login")
		case "glsn":
			fmt.Fprint(w, "OK 12345678\r\n")
		case "retr;staList=GU.B0061;sn=12345678":
			if _, err := r.Cookie("sid"); err != nil {
				t.Error(err)
			}
			b := fixture(time.Unix(0, 0))[:512]
			w.Write(b)
			b[54] = 8
			w.Write(b[:256])
		case "logout":
		default:
			http.Error(w, "ERR", 400)
		}
	}))
	defer srv.Close()
	base, _ := endpoint(srv.URL)
	c := Config{Address: base, Username: "test", Password: "test"}
	sn, first, err := probeReplay(t.Context(), c, "GU.B0061", "")
	if err != nil {
		t.Fatal(err)
	}
	_, again, err := probeReplay(t.Context(), c, "GU.B0061", sn)
	if err != nil {
		t.Fatal(err)
	}
	if len(first) != 768 || !bytes.Equal(first, again) || sessions.Load() != 2 {
		t.Fatal(err, sessions.Load())
	}
}

func TestSSSReplayLive(t *testing.T) {
	address := os.Getenv("SAC_TEST_SSS_URL")
	if address == "" {
		t.Skip("requires an isolated SSS test account")
	}
	base, err := endpoint(address)
	if err != nil {
		t.Fatal(err)
	}
	c := Config{Address: base, Username: os.Getenv("SAC_TEST_SSS_USER"), Password: os.Getenv("SAC_TEST_SSS_PASSWORD")}
	station := os.Getenv("SAC_TEST_SSS_STATION")
	if c.Username == "" || c.Password == "" || !regexp.MustCompile(`^[A-Z0-9]{1,2}\.[A-Z0-9]{1,5}$`).MatchString(station) {
		t.Fatal("provide test credentials and NET.STA")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 45*time.Second)
	defer cancel()
	sn, first, err := probeReplay(ctx, c, station, "")
	if err != nil {
		t.Fatal(err)
	}
	time.Sleep(3 * time.Second)
	_, again, err := probeReplay(ctx, c, station, sn)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(first, again) {
		t.Fatal("same cursor returned different records after reconnect")
	}
	t.Log("same cursor replayed two identical records across sessions")
}
