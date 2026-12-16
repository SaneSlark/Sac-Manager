package wave

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"golang.org/x/sys/unix"
)

// Resolve the exact mount of the open FD, even with stacked or bind mounts.
// Mount IDs change on remount and must never be used as persistent IDs.
func volumeIdentity(dir *os.File, suffix string) (string, error) {
	fd := int(dir.Fd())
	info, err := os.ReadFile(fmt.Sprintf("/proc/self/fdinfo/%d", fd))
	if err != nil {
		return "", err
	}
	var id string
	for _, line := range strings.Split(string(info), "\n") {
		if v, ok := strings.CutPrefix(line, "mnt_id:"); ok {
			id = strings.TrimSpace(v)
			break
		}
	}
	path, err := os.Readlink(fmt.Sprintf("/proc/self/fd/%d", fd))
	if err != nil {
		return "", err
	}
	data, err := os.ReadFile("/proc/self/mountinfo")
	if err != nil {
		return "", err
	}
	m, err := findMount(string(data), id)
	if err != nil {
		return "", err
	}
	var stat unix.Statfs_t
	if err := unix.Fstatfs(fd, &stat); err != nil {
		return "", err
	}
	device := fmt.Sprintf("fsid:%x", stat.Fsid.Val)
	if stat.Fsid.Val == [2]int32{} {
		device = ""
	}
	if strings.HasPrefix(m.source, "/dev/") {
		entries, _ := os.ReadDir("/dev/disk/by-uuid")
		for _, entry := range entries {
			var dev unix.Stat_t
			if unix.Stat(filepath.Join("/dev/disk/by-uuid", entry.Name()), &dev) == nil && dev.Mode&unix.S_IFMT == unix.S_IFBLK && fmt.Sprintf("%d:%d", unix.Major(uint64(dev.Rdev)), unix.Minor(uint64(dev.Rdev))) == m.dev {
				device = "uuid:" + entry.Name()
				break
			}
		}
	}
	return m.identity(path, suffix, device)
}
