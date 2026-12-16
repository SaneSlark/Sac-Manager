package jopens

import (
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Optional single-channel diagnostic. Never overwrite an earlier capture or
// block the receiving goroutine on disk writes.
type streamCapture struct {
	id        string
	records   chan []byte
	done      chan struct{}
	remaining int
	until     time.Time
}

func openCapture(selected map[string]bool) *streamCapture {
	path := os.Getenv("SAC_JOPENS_CAPTURE")
	name := filepath.Base(path)
	id, ok := strings.CutSuffix(name, ".mseed")
	if !ok || !selected[id] || !filepath.IsAbs(path) {
		return nil
	}
	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		if !os.IsExist(err) {
			log.Printf("JOPENS 记录文件创建失败 %v", err)
		}
		return nil
	}
	c := &streamCapture{id: id, records: make(chan []byte, 64), done: make(chan struct{}), remaining: 16 << 20, until: time.Now().Add(3 * time.Minute)}
	go func() {
		defer close(c.done)
		defer file.Close()
		timer := time.NewTimer(time.Until(c.until))
		defer timer.Stop()
		for {
			select {
			case b, ok := <-c.records:
				if !ok || b == nil {
					return
				}
				if _, err := file.Write(b); err != nil {
					log.Printf("JOPENS 记录写入失败 %v", err)
					return
				}
			case <-timer.C:
				return
			}
		}
	}()
	return c
}

func (c *streamCapture) add(b []byte) {
	if c.remaining == 0 {
		return
	}
	if len(b) > c.remaining || time.Now().After(c.until) {
		c.remaining = 0
		return
	}
	select {
	case c.records <- append([]byte(nil), b...):
		c.remaining -= len(b)
	case <-c.done:
		c.remaining = 0
	default:
		log.Print("JOPENS 诊断文件写入积压，提前停止记录")
		c.remaining = 0
	}
}
