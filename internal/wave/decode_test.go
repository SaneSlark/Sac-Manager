package wave

import (
	"encoding/base64"
	"math"
	"testing"
	"time"
)

// Packets captured from a deployed station exercise the MiniSEED 3 / Steim-2
// path, which the synthetic RAW24 fixtures do not cover.
func TestDecodeCapturedMiniSEEDPackets(t *testing.T) {
	cases := []struct {
		name    string
		topic   string
		payload string
		start   time.Time
		samples int
		first   int32
		last    int32
	}{
		{
			name:    "sid16",
			topic:   "0/0/191B0014/U",
			payload: "VYAAWzgCdZVNUwMECFGtOuoHVQEDOiwLAAAAAABAj0CAAQAA1c61MwEQAAAAAgAAAAAAAHUpIASbEgAA3WkAAAKapl0AAABy////3sAOnAP3vaQ9RqryDcgUGKfLAMPtwX6LiPdtx7a5j4DOxcJ8ZSIFAhIB0Ke3NFXBfxcPD1MaqXWmRucBWsjBj/v7XYNR+p6/c/ieZ1v5wRiDaVd4eltlQScdDbKDLjg7C9Hd1L377u+a9i1nlfEwS2rGsWiOJlmlac3yxA6fsevv/P47dtUqYE9ALLsD/F3D95Se5bfBIKBGykKUf0kM+AUB5enf3OvW5/0teyL0Pmf6KSg7byWaWprI4WgG3AZiXTcY+SPFonioW/2olfmeH1fyXUOPm6Gv4CY7U2nF8dikzPMolsgB1FoKoqvS+f3XVPNs+zkmqppq9V6X3QE/XEPG4sDBy/JUkMnB8ET8jZNt9nzjO/eOR6f1FSNUxQDcVsjSQHVKChUa/H3LT/U9q4X3Pj/VGlVVpgZaUD/HUdSPyREQJCwbDgj+7NjAq8wDE+fE6AT52vIF7xYsRWJeZj0C3MGM9p5vn/f966DfC1x+x/I8YxVVX6ZqZC0hAvHntbO7srqyx+HhE0BEZGtlV0JHJuLGu6XN6smvzPcGQzsCK7xUTP4/3ErJswx7QDL5zfgtO3sVYAAAipvQ7gsnMiAG8P9ASioa+/2fXAUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
			start:   time.Date(2026, 12, 7, 3, 58, 44, 984437000, time.UTC),
			samples: 384,
			first:   114,
			last:    -34,
		},
		{
			name:    "sid4",
			topic:   "0/0/1903002D/U",
			payload: "VYAAk/gBkT9NUwMEcE+1A+oHVQEDOi0LAAAAAABAj0A5AQAA1zu1GAEEAADMAQAAAAAAAAKqqqr///di///6ccAOPofywFqww+y7LMAJixrw+gt6+A1wEfk/VMeAooIggQKB54DpghGBEoIEgUqBzdClCDQqqqqq/IJUFcbkS8n871j93YGFOMVRhJ/3YmPY/O1HTPu7hCP/PUNb7evrIunbIsjuG3Ym9jwvNvirU3bripcHKqqqqvJff4PgvcOj7KL5A8+iSNKAkAHwgT4BRoEPgenTRRVW2TdBvtBTlODNpgVz0Xfsw8u0wSrb3Hw7+9nEBiqqqqrw70ci8qs2g/+tZFbvDrhV5X9y0/DdGpHv+guj6Orq7b78/5jyzexjxX+q+sRiJ+PGgCxhyv5MVM5OP9gaqqZaxrNSw8Nxy8vJk+A/1QQP3NBDlQnTUhyAyAPIstRkkLrQQFyUCv4yssW74vTQiu8V7kIOsMlSRODAD+VDKmqmquze+HPnPxMy9ZCz1n7KONT8kVfH0w97OsNqo4PITQedwl4/P4Au+XnGbL+G6voz1fMvTErtnOs88m6PeSqqqqb8PI7u6CovYfB8ntnuXcN2+7wq7/n6863F3YiO/+Flc8sEqP3SVHD7zaSg9vmk3KH/tPfqCUTRWdFPnwcoAAAAxbyLucN+GBw=",
			start:   time.Date(2026, 12, 7, 3, 58, 45, 62214000, time.UTC),
			samples: 313,
			first:   -2206,
			last:    -1423,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			packet, err := base64.StdEncoding.DecodeString(tc.payload)
			if err != nil {
				t.Fatal(err)
			}
			station, ok := Address(tc.topic)
			if !ok {
				t.Fatalf("invalid test topic %s", tc.topic)
			}
			frames, err := Decode(station, packet, "")
			if err != nil {
				t.Fatal(err)
			}
			if len(frames) != 1 {
				t.Fatalf("frames=%d, want 1", len(frames))
			}
			frame := frames[0]
			if frame.Rate != 1000 || len(frame.Samples) != tc.samples || !frame.Start.Equal(tc.start) {
				t.Fatalf("rate=%d samples=%d start=%s", frame.Rate, len(frame.Samples), frame.Start)
			}
			if frame.Samples[0] != tc.first || frame.Samples[len(frame.Samples)-1] != tc.last {
				t.Fatalf("samples=%d..%d, want %d..%d", frame.Samples[0], frame.Samples[len(frame.Samples)-1], tc.first, tc.last)
			}
			corrupted := append([]byte(nil), packet...)
			corrupted[20] ^= 1
			if _, err := Decode(station, corrupted, ""); err == nil {
				t.Fatal("corrupted packet was accepted")
			}
		})
	}
}

func TestMiniSEEDChannelMapping(t *testing.T) {
	body := make([]byte, 44)
	little.PutUint16(body[8:], 2026)
	little.PutUint16(body[10:], 1)
	little.PutUint64(body[16:], math.Float64bits(1000))
	for code, want := range [...]string{"EHZ", "EHN", "EHE", ""} {
		body[43] = byte(code)
		_, _, got, err := miniSEEDPosition(body)
		if got != want || (err != nil) != (want == "") {
			t.Fatalf("code %d: got %q, %v, want %q", code, got, err, want)
		}
	}
}

func TestRawAutomaticLayout(t *testing.T) {
	for _, channels := range []int{2, 3} {
		for _, order := range []string{"blocked", "interleaved"} {
			b := raw24Packet(time.Now().UTC())[8:]
			b[8] = byte(1<<channels - 1)
			n := 384 / channels
			for ch := 0; ch < channels; ch++ {
				for i := 0; i < n; i++ {
					pos := ch*n + i
					if order == "interleaved" {
						pos = i*channels + ch
					}
					v := int32((ch-1)*10000 + i)
					j := 12 + 3*pos
					b[j], b[j+1], b[j+2] = byte(v), byte(v>>8), byte(v>>16)
				}
			}
			frames, err := decodeRaw(Station{}, b, "")
			if err != nil {
				t.Fatal(err)
			}
			if actual := len(frames); actual != channels {
				t.Fatalf("len(frames): got %#v, want %#v", actual, channels)
			}
			for ch, f := range frames {
				if want := [3]string{"EHZ", "EHN", "EHE"}[ch]; f.Channel != want {
					t.Fatalf("%s channel %d: got %s, want %s", order, ch, f.Channel, want)
				}
				if len(f.Samples) != n {
					t.Fatal("wrong sample count")
				}
				for i, v := range f.Samples {
					if v != int32((ch-1)*10000+i) {
						t.Fatalf("v: got %#v, want %#v", v, int32((ch-1)*10000+i))
					}
				}
			}
		}
	}
	b := raw24Packet(time.Now().UTC())[8:]
	b[8] = 3
	if _, err := decodeRaw(Station{}, b, ""); err != errRawLayout {
		t.Fatal("ambiguous packet should be deferred")
	}
	if _, err := decodeRaw(Station{}, b, "blocked"); err != nil {
		t.Fatal(err)
	}
}
