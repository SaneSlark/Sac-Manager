//go:build !linux

package wave

import "os"

func hintRandomRead(*os.File) {}

func handleBudget(int) int                 { return 0 }
func sameChangeTime(a, b os.FileInfo) bool { return true }
