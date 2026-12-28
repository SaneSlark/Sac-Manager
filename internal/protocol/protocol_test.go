package protocol

import (
	"strings"
	"testing"
)

func TestFilterSyntax(t *testing.T) {
	for _, valid := range []string{"#", "+/+/+/U", "a//b", "$share/workers/a/#", strings.Repeat("a", MaxMQTTTopicBytes)} {
		if !ValidMQTTFilter(valid) {
			t.Errorf("rejected valid filter of length %d", len(valid))
		}
	}
	for _, invalid := range []string{"", "a#", "a/#/b", "ab+", "a/\x00", "\xff", "$share/", "$share//a", "$share/+/a", "$share/g/", "$share/g/$share/h/a", strings.Repeat("a", MaxMQTTTopicBytes+1)} {
		if ValidMQTTFilter(invalid) {
			t.Errorf("accepted %.50q", invalid)
		}
	}
}

func TestMQTTTopicMatching(t *testing.T) {
	for _, tc := range []struct {
		filter, topic string
		want          bool
	}{
		{"a/#", "a", true}, {"a/+", "a", false}, {"a/+", "a/", true}, {"a/+", "a/x/y", false},
		{"a/b", "a/c", false}, {"#", "$SYS/info", false}, {"$SYS/+", "$SYS/info", true},
		{"$share/stations/+/+/+/U", "AA/BB/01/U", true}, {"$share/stations/#", "$SYS/info", false},
	} {
		if actual := MatchesMQTTTopic(tc.filter, tc.topic); actual != tc.want {
			t.Fatalf("%s: got %#v, want %#v", tc.filter+" against "+tc.topic, actual, tc.want)
		}
	}
}

func TestIdentifiers(t *testing.T) {
	for _, name := range []string{"A", "s_9-0", strings.Repeat("1", 64)} {
		if actual := ValidName(name); actual != true {
			t.Fatalf("%s: got %#v, want %#v", name, actual, true)
		}
	}
	for _, name := range []string{"", "_A", "a/b", "a.b", "a b", strings.Repeat("a", 65)} {
		if actual := ValidName(name); actual != false {
			t.Fatalf("%s: got %#v, want %#v", name, actual, false)
		}
	}
	id := FileID("AB", "C", "trace.sac", "1")
	if actual := ValidID(id); actual != true {
		t.Fatalf("file id: got %#v, want %#v", actual, true)
	}
	if actual := FileID("AB", "C", "trace.sac", "1"); actual != id {
		t.Fatalf("repeat: got %#v, want %#v", actual, id)
	}
	for _, other := range []string{FileID("A", "BC", "trace.sac", "1"), FileID("AB", "C", "other.sac", "1"), FileID("AB", "C", "trace.sac", "2")} {
		if other == id {
			t.Fatal("different file metadata reused the same id")
		}
	}
	for _, bad := range []string{id[:63], id + "0", "Z" + id[1:]} {
		if actual := ValidID(bad); actual != false {
			t.Fatalf("%s: got %#v, want %#v", bad, actual, false)
		}
	}
}
