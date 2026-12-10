package server

import "golang.org/x/sys/windows"

func diskSpace(path string) (uint64, uint64, error) {
	dir, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return 0, 0, err
	}
	var total, available uint64
	err = windows.GetDiskFreeSpaceEx(dir, &available, &total, nil)
	return total, available, err
}
