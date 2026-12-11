package server

import (
	"context"
	"log"
	"sort"
	"sync"
	"sync/atomic"
	"time"

	"sacmanager/internal/wave"
)

type stationActivity struct {
	mu      sync.Mutex
	seen    map[wave.Station]int64
	pending chan activityPacket
	skipped atomic.Uint64
}

type activityPacket struct {
	topic    string
	payload  []byte
	received time.Time
}

type activeStation struct {
	Station string `json:"station"`
	Network string `json:"network"`
	Group   string `json:"station_group"`
	Seen    int64  `json:"seen"`
}

func (a *stationActivity) enqueue(packet activityPacket) {
	if len(packet.payload) > wave.MaxPacket {
		return
	}
	select {
	case a.pending <- packet:
	default:
		a.skipped.Add(1)
	}
}

func (a *stationActivity) run(ctx context.Context, onlineFor time.Duration) {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case packet := <-a.pending:
			a.record(packet.topic, packet.payload, packet.received)
		case now := <-ticker.C:
			a.online(now.Add(-onlineFor))
			if skipped := a.skipped.Swap(0); skipped > 0 {
				log.Printf("MQTT station activity updates skipped=%d", skipped)
			}
		}
	}
}

func (a *stationActivity) record(topic string, packet []byte, now time.Time) {
	station, valid := wave.Address(topic)
	if !valid || !wave.IsWavePacket(packet) {
		return
	}
	a.mu.Lock()
	a.seen[station] = now.Unix()
	a.mu.Unlock()
}

func (a *stationActivity) online(since time.Time) []activeStation {
	a.mu.Lock()
	rows := make([]activeStation, 0, len(a.seen))
	for station, seen := range a.seen {
		if seen < since.Unix() {
			delete(a.seen, station)
			continue
		}
		rows = append(rows, activeStation{station.Node, station.Network, station.Group, seen})
	}
	a.mu.Unlock()
	sort.Slice(rows, func(i, j int) bool {
		left, right := rows[i], rows[j]
		if left.Station != right.Station {
			return left.Station < right.Station
		}
		if left.Network != right.Network {
			return left.Network < right.Network
		}
		return left.Group < right.Group
	})
	return rows
}
