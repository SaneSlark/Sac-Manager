package server

import (
	"bytes"
	"cmp"
	"container/heap"

	"golang.org/x/text/collate"
	"golang.org/x/text/language"
)

type fileOrder struct {
	Key        string `json:"key"`
	Descending bool   `json:"descending"`
}

func (o fileOrder) valid() bool {
	switch o.Key {
	case "name", "project", "station", "channel", "sample_rate_hz", "start", "points", "recorded_points", "missing", "size":
		return true
	}
	return false
}

type fileOrdering struct {
	base, selected fileOrder
	pinned         map[string]bool
	projects       map[string]fileProjectNumber
}

// timeKey and id refer to Bolt pages only while the read transaction is open.
type fileRank struct {
	timeKey, id []byte
	text        string
	number      float64
	pinned      bool
	unknown     bool
}

func (o fileOrdering) rank(key, id []byte, file *catalogFile) fileRank {
	r := fileRank{timeKey: key, id: id, pinned: o.pinned[string(id)]}
	order := o.base
	if r.pinned {
		order = o.selected
	}
	switch order.Key {
	case "name":
		r.text = file.Name
	case "project":
		r.text = file.Project
		if project, ok := o.projects[file.Project]; ok {
			r.text = project.number
		}
	case "station":
		r.text = file.Station
	case "channel":
		r.text = file.Channel
	case "sample_rate_hz":
		r.unknown = file.Delta <= 0
		if !r.unknown {
			r.number = 1 / file.Delta
		}
	case "points":
		r.number = float64(file.Points)
	case "recorded_points":
		r.unknown = file.Missing < 0 || file.Missing > file.Points
		r.number = float64(file.Points - file.Missing)
	case "missing":
		r.unknown = file.Missing < 0
		r.number = float64(file.Missing)
	case "size":
		r.number = float64(file.Size)
	}
	return r
}

// Keep at most offset+limit keys. The least desirable row is at the top.
type rankedFiles struct {
	fileOrdering
	rows []fileRank
	text *collate.Collator
}

func (h *rankedFiles) compare(a, b fileRank) int {
	if a.pinned != b.pinned {
		if a.pinned {
			return -1
		}
		return 1
	}
	if a.unknown != b.unknown {
		if a.unknown {
			return 1
		}
		return -1
	}
	order := h.base
	if a.pinned {
		order = h.selected
	}
	var n int
	switch order.Key {
	case "start":
		n = bytes.Compare(a.timeKey, b.timeKey)
	case "name", "project", "station", "channel":
		if h.text == nil {
			h.text = collate.New(language.Chinese, collate.Numeric)
		}
		n = h.text.CompareString(a.text, b.text)
	default:
		n = cmp.Compare(a.number, b.number)
	}
	if n == 0 {
		return bytes.Compare(b.timeKey, a.timeKey)
	}
	if order.Descending {
		return -n
	}
	return n
}

func (h *rankedFiles) Len() int           { return len(h.rows) }
func (h *rankedFiles) Less(i, j int) bool { return h.compare(h.rows[i], h.rows[j]) > 0 }
func (h *rankedFiles) Swap(i, j int)      { h.rows[i], h.rows[j] = h.rows[j], h.rows[i] }
func (h *rankedFiles) Push(v any)         { h.rows = append(h.rows, v.(fileRank)) }
func (h *rankedFiles) Pop() any {
	last := h.Len() - 1
	item := h.rows[last]
	h.rows = h.rows[:last]
	return item
}

func (h *rankedFiles) add(r fileRank, limit int) {
	if h.Len() < limit {
		heap.Push(h, r)
	} else if h.compare(r, h.rows[0]) < 0 {
		h.rows[0] = r
		heap.Fix(h, 0)
	}
}

func (h *rankedFiles) page(offset int) []fileRank {
	if offset >= h.Len() {
		return nil
	}
	page := make([]fileRank, h.Len()-offset)
	for i := len(page) - 1; i >= 0; i-- {
		page[i] = heap.Pop(h).(fileRank)
	}
	return page
}
