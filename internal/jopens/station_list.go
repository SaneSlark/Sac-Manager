package jopens

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"time"
)

type removedChannel struct{ address, channel string }

var ErrChannelChanged = errors.New("通道已上线或订阅已变更，请刷新后重试")

func (m *Manager) loadRemoved(ctx context.Context) error {
	rows, err := m.db.QueryContext(ctx, "SELECT address,channel FROM jopens_removed")
	if err != nil {
		return err
	}
	defer rows.Close()
	m.removed = make(map[removedChannel]bool)
	for rows.Next() {
		var key removedChannel
		if err := rows.Scan(&key.address, &key.channel); err != nil {
			return err
		}
		m.removed[key] = true
	}
	return rows.Err()
}

// RemoveOfflineChannels only changes the local station list. The SSS subscription
// must remain active so a later live batch can bring the channel back.
func (m *Manager) RemoveOfflineChannels(ctx context.Context, address string, ids []string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	cfg := m.status.Config
	if address == "" || address != cfg.Address || !cfg.Realtime || len(ids) == 0 {
		return ErrChannelChanged
	}
	subscribed := make(map[string]bool, len(cfg.Channels))
	for _, id := range cfg.Channels {
		subscribed[id] = true
	}
	now := time.Now()
	for _, id := range ids {
		if !subscribed[id] || (m.status.Stream.Connected && now.Sub(m.active[id]) < time.Duration(cfg.Timeout)*time.Second) {
			return ErrChannelChanged
		}
	}
	body, err := json.Marshal(ids)
	if err != nil {
		return err
	}
	if _, err = m.db.ExecContext(ctx, `INSERT OR IGNORE INTO jopens_removed(address,channel) SELECT ?,value FROM json_each(?)`, address, string(body)); err != nil {
		return err
	}
	for _, id := range ids {
		m.removed[removedChannel{address, id}] = true
	}
	return nil
}

// Called only after a successful live write, never for scheduled or manual backfill.
func (m *Manager) restoreChannelsLocked(address string, ids []string) {
	ctx, cancel := context.WithTimeout(m.ctx, 100*time.Millisecond)
	defer cancel()
	body, _ := json.Marshal(ids)
	if _, err := m.db.ExecContext(ctx, `DELETE FROM jopens_removed WHERE address=? AND channel IN (SELECT value FROM json_each(?))`, address, string(body)); err != nil {
		log.Printf("JOPENS restore channel visibility on next live batch: %v", err)
		return
	}
	for _, id := range ids {
		delete(m.removed, removedChannel{address, id})
	}
}
