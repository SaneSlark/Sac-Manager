package server

import "golang.org/x/sys/unix"

func diskSpace(path string) (uint64, uint64, error) {
	var stat unix.Statfs_t
	err := unix.Statfs(path, &stat)
	return stat.Blocks * uint64(stat.Bsize), stat.Bavail * uint64(stat.Bsize), err
}
