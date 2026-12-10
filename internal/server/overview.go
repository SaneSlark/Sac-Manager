package server

import (
	"context"
	"time"

	"sacmanager/internal/sac"
)

type archiveOverview struct {
	stations    int64
	dayBytes    int64
	files       int64
	deferredRaw int64
	trend       []map[string]any
	updated     time.Time
}

func (s *Server) refreshOverview(ctx context.Context) {
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for ctx.Err() == nil {
		readCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
		snapshot, err := s.readOverview(readCtx)
		cancel()
		if err == nil {
			s.overview.Store(snapshot)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (s *Server) readOverview(ctx context.Context) (*archiveOverview, error) {
	now := time.Now().In(sac.China)
	day := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, sac.China)
	today := (day.Unix() + 28800) / 86400
	snapshot := &archiveOverview{}
	if err := s.readDB().QueryRowContext(ctx, `SELECT
		(SELECT COUNT(*) FROM wave_stations WHERE project=?),
		COALESCE((SELECT bytes FROM file_days WHERE day=?),0),
		(SELECT COALESCE(SUM(files),0) FROM file_projects),
		(SELECT COUNT(*) FROM wave_raw_pending WHERE project=?)`,
		s.cfg.Direct.Project, today, s.cfg.Direct.Project,
	).Scan(&snapshot.stations, &snapshot.dayBytes, &snapshot.files, &snapshot.deferredRaw); err != nil {
		return nil, err
	}
	trend, err := query(ctx, s.readDB(), `SELECT strftime('%Y-%m-%d',day*86400,'unixepoch') AS day,bytes
		FROM file_days WHERE day BETWEEN ? AND ? ORDER BY day`, today-6, today)
	if err != nil {
		return nil, err
	}
	snapshot.trend = trend
	snapshot.updated = time.Now()
	return snapshot, nil
}
