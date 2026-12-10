package protocol

import (
	"strings"
	"unicode/utf8"
)

// MaxWavePayload includes the instrument header and the maximum 16-bit body.
const MaxWavePayload = 8 + 65535
const MaxMQTTTopicBytes = 65535

func ValidMQTTFilter(filter string) bool {
	if filter == "" || len(filter) > MaxMQTTTopicBytes || !utf8.ValidString(filter) || strings.ContainsRune(filter, '\x00') {
		return false
	}
	if strings.HasPrefix(filter, "$share/") {
		group, rest, found := strings.Cut(strings.TrimPrefix(filter, "$share/"), "/")
		if !found || group == "" || strings.ContainsAny(group, "+#") || rest == "" || strings.HasPrefix(rest, "$share/") {
			return false
		}
		filter = rest
	}
	levels := strings.Split(filter, "/")
	for index, level := range levels {
		if strings.ContainsAny(level, "+#") && level != "+" && (level != "#" || index != len(levels)-1) {
			return false
		}
	}
	return true
}

func MatchesMQTTTopic(filter, topic string) bool {
	if strings.HasPrefix(filter, "$share/") {
		_, filter, _ = strings.Cut(strings.TrimPrefix(filter, "$share/"), "/")
	}
	if strings.HasPrefix(topic, "$") && (strings.HasPrefix(filter, "+") || strings.HasPrefix(filter, "#")) {
		return false
	}
	levels := strings.Split(topic, "/")
	filters := strings.Split(filter, "/")
	for index, level := range filters {
		if level == "#" {
			return true
		}
		if index >= len(levels) || (level != "+" && level != levels[index]) {
			return false
		}
	}
	return len(levels) == len(filters)
}
