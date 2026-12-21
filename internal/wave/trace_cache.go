package wave

import (
	"container/list"
	"os"
	"sync"
)

// Only idle, successfully synced handles are reusable. A writer removes its
// handle from the LRU before using it, so eviction cannot close an active FD.
type traceCache struct {
	mu           sync.Mutex
	limit        int
	lru          list.List
	entries      map[string]*list.Element
	hits, misses uint64
}

type idleTrace struct {
	trace *stagedTrace
	info  os.FileInfo
}

func (h *traceCache) remove(e *list.Element) *idleTrace {
	v := h.lru.Remove(e).(*idleTrace)
	delete(h.entries, v.trace.name)
	return v
}

func (h *traceCache) resize(limit int) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.limit = limit
	for h.lru.Len() > limit {
		h.remove(h.lru.Back()).trace.file.Close()
	}
}

func (h *traceCache) discard(name string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if e := h.entries[name]; e != nil {
		h.remove(e).trace.file.Close()
	}
}

func sameTrace(a, b os.FileInfo) bool {
	return b.Mode().IsRegular() && os.SameFile(a, b) && a.Size() == b.Size() && a.ModTime().Equal(b.ModTime()) && sameChangeTime(a, b)
}

func (h *traceCache) take(root *os.Root, name string, key Key) *stagedTrace {
	h.mu.Lock()
	if h.limit == 0 {
		h.mu.Unlock()
		return nil
	}
	e := h.entries[name]
	if e == nil {
		h.misses++
		h.mu.Unlock()
		return nil
	}
	v := h.remove(e)
	h.mu.Unlock()
	current, err := root.Lstat(name)
	if err != nil || key != v.trace.key || !sameTrace(v.info, current) {
		v.trace.file.Close()
		h.mu.Lock()
		h.misses++
		h.mu.Unlock()
		return nil
	}
	h.mu.Lock()
	h.hits++
	h.mu.Unlock()
	return v.trace
}

func (h *traceCache) put(t *stagedTrace) bool {
	h.mu.Lock()
	enabled := h.limit > 0
	h.mu.Unlock()
	if !enabled {
		return false
	}
	info, err := t.file.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() != sampleOffset(t.points) {
		return false
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.limit == 0 {
		return false
	}
	if h.entries == nil {
		h.entries = make(map[string]*list.Element)
	}
	if old := h.entries[t.name]; old != nil {
		h.remove(old).trace.file.Close()
	}
	if h.lru.Len() >= h.limit {
		h.remove(h.lru.Back()).trace.file.Close()
	}
	h.entries[t.name] = h.lru.PushFront(&idleTrace{trace: t, info: info})
	return true
}
