package server

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"math"
	"net/http"
	"os"
	"time"

	"github.com/gin-gonic/gin"
	"sacmanager/internal/jopens"
	"sacmanager/internal/sac"
	"sacmanager/internal/wave"
)

type liveTrace struct {
	Header sac.Header       `json:"header"`
	Trace  sac.DisplayTrace `json:"trace"`
}

func (s *Server) liveWaveform(c *gin.Context) {
	var station wave.Station
	var channel string
	if id, hasID := c.GetQuery("jopens"); hasID {
		var valid bool
		station, channel, valid = jopens.ParseChannelID(id)
		if !valid {
			c.JSON(http.StatusBadRequest, gin.H{"error": "JOPENS 通道无效"})
			return
		}
	} else {
		var valid bool
		station, valid = wave.Address(c.Query("network") + "/" + c.Query("station_group") + "/" + c.Query("station") + "/U")
		if !valid {
			c.JSON(http.StatusBadRequest, gin.H{"error": "台站地址无效"})
			return
		}
	}
	release, ok := s.acquireArchiveRead(s.cfg.Storage, true)
	if !ok {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "正在读取其他本地波形，请稍候"})
		return
	}
	defer release()
	traces, err := s.liveTraces(c.Request.Context(), station, channel, time.Now().UTC().Truncate(time.Second))
	if err != nil {
		failed(c, err)
		return
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, traces)
}

func (s *Server) liveTraces(ctx context.Context, station wave.Station, jopensChannel string, end time.Time) ([]liveTrace, error) {
	start := end.Add(-time.Minute)
	node := station.Network + "/" + station.Group + ":" + station.Node
	if jopensChannel != "" {
		node = "jopens/" + node
	}
	rows, err := s.readDB().QueryContext(ctx, `SELECT channel,rate,hour,relative FROM wave_hours
		WHERE project=? AND node=? AND hour>=? AND hour<? AND rate BETWEEN 1 AND 4000 AND relative<>''
		AND (?5='' OR channel=?5) ORDER BY channel,rate,hour LIMIT 32`,
		s.cfg.Direct.Project, node, start.Truncate(time.Hour).Unix(), end.Unix(), jopensChannel)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	type source struct {
		hour int64
		path string
	}
	type channel struct {
		name string
		rate int
	}
	files := map[channel][]source{}
	var channels []channel
	for rows.Next() {
		var key channel
		var f source
		if err := rows.Scan(&key.name, &key.rate, &f.hour, &f.path); err != nil {
			return nil, err
		}
		if _, ok := files[key]; !ok {
			channels = append(channels, key)
		}
		files[key] = append(files[key], f)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	result := make([]liveTrace, 0, len(channels))
	for _, key := range channels {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		// Unwritten samples and gaps across the hour boundary must stay blank.
		data := make([]byte, 60*key.rate*4)
		for i := 0; i < len(data); i += 4 {
			binary.LittleEndian.PutUint32(data[i:], 0x7fc00000)
		}
		var h sac.Header
		for _, src := range files[key] {
			file, err := openSACAt(s.cfg.Storage, src.path)
			if errors.Is(err, os.ErrNotExist) {
				continue
			}
			if err != nil {
				return nil, err
			}
			header, err := sac.Read(file)
			if err != nil {
				file.Close()
				return nil, err
			}
			if header.Start.Unix() != src.hour || header.Channel != key.name || math.Abs(header.Delta*float64(key.rate)-1) > 1e-5 {
				file.Close()
				continue
			}
			offset := int(src.hour-start.Unix()) * key.rate
			first, last := max(0, -offset), min(header.Points, 60*key.rate-offset)
			if last > first {
				_, err = file.ReadAt(data[4*(offset+first):4*(offset+last)], 632+int64(first)*4)
				h = header
			}
			file.Close()
			if err != nil {
				return nil, err
			}
		}
		if h.Points == 0 {
			continue
		}
		h.Start, h.Points, h.Delta = start, 60*key.rate, 1/float64(key.rate)
		trace, err := sac.Resample(ctx, bytes.NewReader(data), h, 40, "extrema")
		if err != nil {
			return nil, err
		}
		if trace.Missing < h.Points {
			result = append(result, liveTrace{h, trace})
		}
	}
	return result, nil
}
