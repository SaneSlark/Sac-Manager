//go:build !windows && !linux

package wave

import (
	"errors"
	"os"
)

func volumeIdentity(*os.File, string) (string, error) {
	return "", errors.New("当前平台不支持归档卷身份识别")
}
