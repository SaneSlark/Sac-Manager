package wave

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"golang.org/x/sys/windows"
)

// Resolve the open directory, including junctions and mapped network drives.
func volumeIdentity(dir *os.File, suffix string) (string, error) {
	h := windows.Handle(dir.Fd())
	var serial uint32
	serialErr := windows.GetVolumeInformationByHandle(h, nil, 0, &serial, nil, nil, nil, 0)
	finalPath := func(flags uint32) (string, error) {
		buf := make([]uint16, 32768)
		n, err := windows.GetFinalPathNameByHandle(h, &buf[0], uint32(len(buf)), flags)
		if err != nil {
			return "", err
		}
		if n == 0 || int(n) >= len(buf) {
			return "", windows.ERROR_INVALID_NAME
		}
		return windows.UTF16ToString(buf[:n]), nil
	}
	const volumeNameGUID = 1
	name, err := finalPath(volumeNameGUID)
	if err != nil {
		name, err = finalPath(0)
		if err != nil {
			return "", err
		}
		if !strings.HasPrefix(strings.ToLower(name), `\\?\unc\`) {
			return "", fmt.Errorf("无法识别归档卷 GUID 或 UNC 共享")
		}
		return "unc:" + strings.ToLower(filepath.Join(name, suffix)), nil
	}
	if serialErr != nil {
		return "", serialErr
	}
	return fmt.Sprintf("win:%08x:%s", serial, strings.ToLower(filepath.Join(name, suffix))), nil
}
