package wave

import (
	"os"
	"runtime"
	"syscall"

	"golang.org/x/sys/unix"
)

// Live updates and audits read the header and isolated sample windows.
// Suppress speculative reads on these handles only, never on sequential
// finalization and archive copies. Unsupported hints are harmless.
func hintRandomRead(file *os.File) {
	_ = unix.Fadvise(int(file.Fd()), 0, 0, unix.FADV_RANDOM)
	runtime.KeepAlive(file)
}

func handleBudget(want int) int {
	if want == 0 {
		return 0
	}
	var r unix.Rlimit
	if unix.Getrlimit(unix.RLIMIT_NOFILE, &r) != nil {
		return 0
	}
	if r.Cur <= 256 {
		return 0
	}
	return int(min(uint64(want), uint64(r.Cur)/2, uint64(r.Cur)-256))
}

func sameChangeTime(a, b os.FileInfo) bool {
	return a.Sys().(*syscall.Stat_t).Ctim == b.Sys().(*syscall.Stat_t).Ctim
}
