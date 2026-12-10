package protocol

import (
	"crypto/sha256"
	"encoding/hex"
	"regexp"
	"strings"
)

var identifier = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`)
var hex64 = regexp.MustCompile(`^[a-f0-9]{64}$`)

func ValidName(value string) bool { return identifier.MatchString(value) }
func ValidID(value string) bool   { return hex64.MatchString(value) }

func FileID(project, source, relative, version string) string {
	sum := sha256.Sum256([]byte(strings.Join([]string{project, source, relative, version}, "\x00")))
	return hex.EncodeToString(sum[:])
}
