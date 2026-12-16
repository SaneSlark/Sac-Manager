package wave

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"strings"
	"time"

	"sacmanager/internal/sac"
)

type WriteReport struct {
	Added      int64 `json:"added"`
	Conflicts  int64 `json:"conflicts"`
	Duplicates int64 `json:"duplicates"`
	Skipped    int64 `json:"skipped"`
}

func (r *WriteReport) Add(v WriteReport) {
	r.Added += v.Added
	r.Conflicts += v.Conflicts
	r.Duplicates += v.Duplicates
	r.Skipped += v.Skipped

}

type reportKey struct{}
type conflictKey struct{}

// WithChannelConflicts attributes SAC value mismatches to full channel IDs.
func WithChannelConflicts(ctx context.Context, counts map[string]int64) context.Context {
	return context.WithValue(ctx, conflictKey{}, counts)
}

func WithWriteReport(ctx context.Context, r *WriteReport) context.Context {
	return context.WithValue(ctx, reportKey{}, r)
}

// Skip complete traces while holding the same hour lock as publication.
func (a *Archive) filterJOPENS(ctx context.Context, data *segment, keys []Key) ([]Key, error) {
	keep := keys[:0]
	current := time.Now().UTC().Truncate(time.Hour).Unix()
	for _, k := range keys {

		if k.Hour >= current {
			keep = append(keep, k)
			continue
		}
		base := directBase(k)

		var complete string
		var location string
		err := a.reader.QueryRowContext(ctx, `SELECT
 CASE WHEN finalized=1 AND rename_to='' AND h.missing=0 AND h.relative=d.archive_relative AND f.size=632+14400*d.rate THEN d.archive_relative ELSE '' END,
 CASE WHEN d.archived_storage=0 THEN ?3 ELSE COALESCE(m.target_root,'') END
 FROM wave_direct_hours d LEFT JOIN wave_hours h USING(project,hour,node,channel,rate)
 LEFT JOIN files f ON f.id=?4 AND f.relative=d.archive_relative
 LEFT JOIN sac_archive_moves m ON m.file_id=f.id AND m.target_relative=d.archive_relative
 WHERE d.project=?1 AND d.relative=?2`, a.project, base, a.storage, a.directPathID(base)).Scan(&complete, &location)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return nil, err
		}
		r := data.reports[k]
		if complete != "" && location != "" && strings.HasSuffix(complete, "_0.sac") {
			dir, e := os.OpenRoot(location)
			if e == nil {
				info, e := dir.Lstat(complete)
				if e == nil && location != a.storage {
					e = verifyVolume(ctx, a.reader, dir, location)
				}
				dir.Close()
				if e == nil && info.Mode().IsRegular() && info.Size() == int64(632+14400*k.Rate) {
					r.Skipped++
					continue
				}
			}
		}
		keep = append(keep, k)
	}
	return keep, nil
}

// SaveJOPENS uses the same hour locks, late writes and NAS recovery as direct
// collection. Keep the source in the internal key, outside the SAC station code.
func (c *Collector) SaveJOPENS(ctx context.Context, frames []Frame) error {
	root, err := os.OpenRoot(c.archive.storage)
	if err != nil {
		return err
	}
	defer root.Close()
	data := newSegment()
	for _, f := range frames {
		for _, part := range split(f) {
			part.Key.Node = "jopens/" + part.Key.Node
			data.addPart(f.Station, part)
		}
	}
	data.reports = make(map[Key]*WriteReport, len(data.Groups))
	for k := range data.Groups {
		data.reports[k] = new(WriteReport)
	}
	if err = c.archive.applyDirect(ctx, root, data); err != nil {
		return err
	}
	r, _ := ctx.Value(reportKey{}).(*WriteReport)
	conflicts, _ := ctx.Value(conflictKey{}).(map[string]int64)
	for k, v := range data.reports {
		if r != nil {
			r.Add(*v)
		}
		if conflicts != nil && v.Conflicts > 0 {
			s := data.Groups[k].Station
			conflicts[strings.Join([]string{s.Network, s.Node, s.Group, k.Channel}, ".")] += v.Conflicts
		}
	}
	if len(data.failedWrites) > 0 {
		return errors.New("JOPENS SAC 写入失败，请检查存储和服务日志")
	}
	return nil
}

// JOPENSWindow describes a whole-second interval within a single SAC hour.
// Each sample rate has an independent SAC file and gap mask.
type JOPENSWindow struct {
	Traces            map[int]*JOPENSTrace
	Expected, Missing int
	Archived          bool // all known traces are remote and excluded from automatic checks
}

type JOPENSTrace struct {
	Rate        int
	Missing     int
	First, Last int // half-open range containing all gaps, in samples
	Holes       []bool
	Archived    bool
}

func (w *JOPENSTrace) gap(start, end int) {
	if start >= end {
		return
	}
	if w.Missing == 0 {
		w.First = start
	}
	w.Last = end
	w.Missing += end - start
	for i := start; i < end && i < len(w.Holes); i++ {
		w.Holes[i] = true
	}
}

// InspectJOPENS reads only the requested sample range. Automatic checks may
// infer a silent channel's rate from its last day, but never reopen a NAS file.
func (c *Collector) InspectJOPENS(ctx context.Context, id string, begin, end time.Time, automatic, mask bool) (JOPENSWindow, error) {
	var w JOPENSWindow
	a := c.archive
	parts := strings.Split(id, ".")
	hour := begin.UTC().Truncate(time.Hour)
	if len(parts) != 4 || begin.Nanosecond() != 0 || end.Nanosecond() != 0 || !end.After(begin) || end.After(hour.Add(time.Hour)) || end.Sub(begin) > 5*time.Minute {
		return w, errors.New("无效的 SAC 核查时段")
	}
	station := Station{Network: parts[0], Node: parts[1], Group: parts[2]}
	node := "jopens/" + station.identity()
	oldest := hour
	if automatic {
		oldest = hour.Add(-24 * time.Hour)
	}
	rows, err := a.reader.QueryContext(ctx, `SELECT hour,rate FROM wave_hours WHERE project=? AND node=? AND channel=? AND hour BETWEEN ? AND ? ORDER BY hour DESC,rate DESC`, a.project, node, parts[3], oldest.Unix(), hour.Unix())
	if err != nil {
		return w, err
	}
	var rates []int
	var source int64
	for rows.Next() {
		var rate int
		var stamp int64
		if err := rows.Scan(&stamp, &rate); err != nil {
			rows.Close()
			return w, err
		}
		// For a silent hour infer one rate only, never a full set of old traces.
		if len(rates) > 0 && stamp != hour.Unix() {
			break
		}
		source = stamp
		rates = append(rates, rate)
		if source != hour.Unix() {
			break
		}
	}
	if err := errors.Join(rows.Err(), rows.Close()); err != nil {
		return w, err
	}
	w.Traces = make(map[int]*JOPENSTrace, len(rates))
	for _, rate := range rates {
		if rate < 1 || rate > 5000 {
			return w, errors.New("无效的 SAC 采样率")
		}
		n := int(end.Sub(begin)/time.Second) * rate
		trace := &JOPENSTrace{Rate: rate}
		if mask {
			trace.Holes = make([]bool, n)
		}
		if source != hour.Unix() {
			trace.gap(0, n)
		} else {
			k := Key{hour.Unix(), node, parts[3], rate}
			if err := a.inspectJOPENSTrace(ctx, id, station, k, begin, n, automatic, trace); err != nil {
				return w, err
			}
			if automatic && trace.Archived {
				continue
			}
		}
		w.Traces[rate] = trace
		w.Expected += n
		w.Missing += trace.Missing
	}
	w.Archived = len(rates) > 0 && len(w.Traces) == 0
	return w, nil
}

func (a *Archive) inspectJOPENSTrace(ctx context.Context, id string, station Station, k Key, begin time.Time, n int, automatic bool, w *JOPENSTrace) error {
	hour := time.Unix(k.Hour, 0).UTC()
	var err error
	base := directBase(k)
	lock := a.publishLock(k.Hour)
	lock.Lock()
	locked := true
	defer func() {
		if locked {
			lock.Unlock()
		}
	}()
	if err := ctx.Err(); err != nil {
		return err
	}
	var names directNameState
	err = a.reader.QueryRowContext(ctx, `SELECT archive_relative,rename_to,archived_storage FROM wave_direct_hours WHERE project=? AND relative=?`, a.project, base).Scan(&names.archived, &names.renameTo, &w.Archived)
	if err != nil {
		return err
	}
	var f *os.File
	if w.Archived {
		if automatic {
			return nil
		}
		var dir, relative string
		if err := a.reader.QueryRowContext(ctx, "SELECT target_root,target_relative FROM sac_archive_moves WHERE file_id=?", a.directPathID(base)).Scan(&dir, &relative); err != nil {
			return err
		}
		// Slow remote I/O must not hold the publication lock.
		lock.Unlock()
		locked = false
		f, err = OpenArchiveFile(ctx, a.db, dir, relative)
	} else {
		root, e := os.OpenRoot(a.storage)
		if e != nil {
			return e
		}
		defer root.Close()
		name, e := locateDirectName(root, archiveName(k), names)
		if e != nil {
			return e
		}
		f, err = root.Open(name)
		if errors.Is(err, os.ErrNotExist) {
			w.gap(0, n)
			return nil
		}
	}
	if err != nil {
		return err
	}
	defer f.Close()
	h, err := sac.Read(f)
	if err != nil {
		return err
	}
	if h.Station != station.Node || h.Channel != k.Channel || !h.Start.Equal(hour) || h.Points > w.Rate*3600 || math.Abs(h.Delta-1/float64(w.Rate)) > 1e-7 {
		return fmt.Errorf("%s: %w", id, errLiveHeader)
	}
	start := int(begin.Sub(hour)/time.Second) * w.Rate
	available := min(n, max(0, h.Points-start))
	if available > 0 {
		section := io.NewSectionReader(f, sampleOffset(start), int64(4*available))
		if _, err = countMissingSamples(ctx, section, available, nil, w.gap); err != nil {
			return err
		}
	}
	w.gap(available, n)
	return nil
}

func (c *Collector) RepairBusy() bool                 { return c.BacklogBytes() >= backlogBusyBytes }
func (c *Collector) RepairCutoff(now time.Time) int64 { return ArchiveCutoff(now, c.archiveWindow) }

// The normal hour finalizer already counted NaNs over the entire file.
// A closed hour with no gaps needs no additional AWS work.
func (c *Collector) IncompleteJOPENS(ctx context.Context, from, to int64) (map[int64][]string, error) {
	a := c.archive
	rows, err := a.reader.QueryContext(ctx, `SELECT h.hour,h.node,h.channel FROM wave_hours h
 JOIN wave_direct_hours d ON d.project=h.project AND d.hour=h.hour AND d.node=h.node AND d.channel=h.channel AND d.rate=h.rate
 WHERE h.project=? AND h.hour>=? AND h.hour<? AND h.node LIKE 'jopens/%' AND h.missing>0 AND d.archived_storage=0 AND d.finalized=1`, a.project, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := map[int64][]string{}
	for rows.Next() {
		var hour int64
		var node, ch string
		if err := rows.Scan(&hour, &node, &ch); err != nil {
			return nil, err
		}
		result[hour] = append(result[hour], jopensChannelID(node, ch))
	}
	return result, rows.Err()
}

// JOPENSHour reports the finalizer's readback, not stream counters. Missing
// files and files awaiting another pass must never inflate the verified ratio.
type JOPENSHour struct {
	Start    int64    `json:"start"`
	Selected int      `json:"selected"`
	Complete int      `json:"complete"`
	Partial  []string `json:"partial"`
	Pending  int      `json:"pending"`
	Absent   []string `json:"absent"`
	Expected int64    `json:"expected"`
	Missing  int64    `json:"missing"`
}

func (c *Collector) JOPENSHour(ctx context.Context, hour int64, ids []string) (*JOPENSHour, error) {
	r := &JOPENSHour{Start: hour, Partial: []string{}, Absent: []string{}}
	type channel struct {
		pending           bool
		expected, missing int64
	}
	selected := make(map[string]*channel, len(ids))
	for _, id := range ids {
		selected[id] = nil
	}
	r.Selected = len(selected)
	if r.Selected == 0 {
		return r, nil
	}
	a := c.archive
	rows, err := a.reader.QueryContext(ctx, `SELECT d.node,d.channel,d.rate,
 CASE WHEN d.finalized=1 AND d.rename_to='' AND h.relative=d.archive_relative
 AND h.total=d.rate*3600 AND h.missing BETWEEN 0 AND h.total
 THEN h.missing ELSE -1 END
 FROM wave_direct_hours d LEFT JOIN wave_hours h USING(project,hour,node,channel,rate)
 WHERE d.project=? AND d.finalized IN (0,1) AND d.hour=? AND d.node LIKE 'jopens/%'
 AND (d.finalized=0 OR EXISTS (
   SELECT 1 FROM files f WHERE f.project=d.project AND f.source='mqtt-direct'
   AND f.relative=d.archive_relative AND f.size=632+14400*d.rate
   AND (d.archived_storage=0 OR EXISTS (
     SELECT 1 FROM sac_archive_moves m WHERE m.file_id=f.id AND m.project=d.project
     AND m.base_relative=d.relative AND m.local_relative=d.archive_relative AND m.target_relative<>'' AND m.size=f.size))))`, a.project, hour)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var node, ch string
		var rate, missing int64
		if err := rows.Scan(&node, &ch, &rate, &missing); err != nil {
			return nil, err
		}
		id := jopensChannelID(node, ch)
		v, ok := selected[id]
		if !ok {
			continue
		}
		if v == nil {
			v = &channel{}
			selected[id] = v
		}
		if missing < 0 || rate <= 0 {
			v.pending = true
			continue
		}
		v.expected += rate * 3600
		v.missing += missing
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for _, id := range ids {
		v, ok := selected[id]
		if !ok {
			continue
		}
		delete(selected, id)
		switch {
		case v == nil:
			r.Absent = append(r.Absent, id)
		case v.pending:
			r.Pending++
		default:
			r.Expected += v.expected
			r.Missing += v.missing
			if v.missing > 0 {
				r.Partial = append(r.Partial, id)
			} else {
				r.Complete++
			}
		}
	}
	return r, nil
}

func jopensChannelID(node, ch string) string {
	network, rest, _ := strings.Cut(strings.TrimPrefix(node, "jopens/"), "/")
	group, station, _ := strings.Cut(rest, ":")
	return strings.Join([]string{network, station, group, ch}, ".")
}

// Count indexed, finalized files once, regardless of local or archive location.
// A direct-hour record can outlive a file removed from the archive.
func (c *Collector) JOPENSFileCounts(ctx context.Context) (map[string]int64, error) {
	a := c.archive
	rows, err := a.reader.QueryContext(ctx, `SELECT d.node,d.channel,count(*) FROM wave_direct_hours d
 WHERE d.project=? AND d.finalized=1 AND d.rename_to='' AND d.node LIKE 'jopens/%'
 AND EXISTS (SELECT 1 FROM files f WHERE f.relative=d.archive_relative AND f.source='mqtt-direct' AND f.project=d.project)
 GROUP BY d.node,d.channel`, a.project)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	counts := make(map[string]int64)
	for rows.Next() {
		var node, ch string
		var n int64
		if err := rows.Scan(&node, &ch, &n); err != nil {
			return nil, err
		}
		counts[jopensChannelID(node, ch)] = n
	}
	return counts, rows.Err()
}
