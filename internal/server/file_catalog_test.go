package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"sacmanager/internal/config"
	"sacmanager/internal/state"
	"sacmanager/internal/wave"
)

func TestFileCatalogRebuildsAfterRestoringSQLiteBackup(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := wave.NewArchive(db, "survey", dir); err != nil {
		t.Fatal(err)
	}
	if err := initFileCatalogQueue(db); err != nil {
		t.Fatal(err)
	}
	catalog, err := openFileCatalog(filepath.Join(dir, "manager.db.bolt"))
	if err != nil {
		t.Fatal(err)
	}
	defer catalog.close()
	if err := catalog.seed(db); err != nil {
		t.Fatal(err)
	}
	s := &Server{db: db, catalog: catalog}
	ctx := context.Background()
	insert := func(id string) {
		t.Helper()
		if _, err := db.Exec(`INSERT INTO files VALUES(?,'survey','mqtt-direct',?,?,'ST001','EHZ','2026-11-11T00:00:00Z',1,3600,14400,'digest',1)`,
			id, id+".sac", id+".sac"); err != nil {
			t.Fatal(err)
		}
	}
	insert("before")
	if err := s.syncFileCatalog(ctx); err != nil {
		t.Fatal(err)
	}
	if err := catalog.seed(db); err != nil {
		t.Fatal(err)
	}
	var pending int
	if err := db.QueryRow(`SELECT COUNT(*) FROM file_catalog_changes`).Scan(&pending); err != nil || pending != 0 {
		t.Fatalf("matching catalog was reseeded: pending=%d error=%v", pending, err)
	}
	backup := filepath.Join(dir, "backup.db")
	if _, err := db.Exec(`VACUUM INTO ?`, backup); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`DELETE FROM files WHERE id='before'`); err != nil {
		t.Fatal(err)
	}
	insert("after")
	if err := s.syncFileCatalog(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := catalog.get("after"); err != nil {
		t.Fatal(err)
	}

	restored, err := state.Open(backup, schema)
	if err != nil {
		t.Fatal(err)
	}
	defer restored.Close()
	if err := catalog.seed(restored); err != nil {
		t.Fatal(err)
	}
	s.db = restored
	if err := s.syncFileCatalog(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := catalog.get("after"); !errors.Is(err, sql.ErrNoRows) {
		t.Fatalf("post-backup file stayed in the catalog: %v", err)
	}
	if file, err := catalog.get("before"); err != nil || file.Name != "before.sac" {
		t.Fatalf("backup file was not restored: file=%+v error=%v", file, err)
	}
}

func TestArchiveSummariesTrackChangesAcrossRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "manager.db")
	db, err := openDatabase(path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	insert := `INSERT INTO files(id,project,station,channel,relative,size,received) VALUES(?,?,'111','EHZ',?,?,?)`
	if err = initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(insert, "first", "p1", "one.sac", 20, 64800); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(insert, "other", "p2", "one.sac", 20, 64800); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`UPDATE files SET relative='two.sac',size=30,received=64800+86400 WHERE id='first'`); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`DELETE FROM files WHERE id='other'`); err != nil {
		t.Fatal(err)
	}
	if err = db.Close(); err != nil {
		t.Fatal(err)
	}
	db, err = openDatabase(path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	for sql, want := range map[string]int{
		"SELECT bytes FROM file_storage":                                       30,
		"SELECT files FROM file_storage":                                       1,
		"SELECT bytes FROM file_days WHERE day=2":                              30,
		"SELECT bytes FROM file_days WHERE day=1":                              0,
		"SELECT files FROM file_projects WHERE project='p2'":                   0,
		"SELECT files FROM file_stations WHERE project='p1' AND station='111'": 1,
	} {
		var got int
		if err = db.QueryRow(sql).Scan(&got); err != nil || got != want {
			t.Fatalf("%q = %d, want %d, err=%v", sql, got, want, err)
		}
	}
}

func TestFileCursorFiltersBeijingDateAndPaginatesTies(t *testing.T) {
	database := filepath.Join(t.TempDir(), "manager.db")
	db, err := state.Open(database, schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	if _, err := wave.NewArchive(db, "field", t.TempDir()); err != nil {
		t.Fatal(err)
	}
	if err = initFileCatalogQueue(db); err != nil {
		t.Fatal(err)
	}
	for n, stamp := range []string{"2026-11-10T15:59:59.9Z", "2026-11-10T16:00:00Z", "2026-11-10T16:00:00.1Z", "2026-11-10T16:00:00.1Z", "2026-11-11T16:00:00Z", "2026-11-11T17:00:00Z"} {
		id := fmt.Sprintf("%064x", n)
		name := fmt.Sprintf("%d.sac", n)
		if _, err = db.Exec(`INSERT INTO files(id,project,name,relative,station,channel,start,delta,points,size,sha,received)
			VALUES(?,'field',?,?,'111','EHZ',?,1,3600,50,'test-sha',1)`, id, name, name, stamp); err != nil {
			t.Fatal(err)
		}
	}
	catalog, err := openFileCatalog(filepath.Join(t.TempDir(), "files.bolt"))
	if err != nil {
		t.Fatal(err)
	}
	defer catalog.close()
	rd, err := state.OpenReader(database)
	if err != nil {
		t.Fatal(err)
	}
	defer rd.Close()
	s := &Server{cfg: config.Server{Admin: config.AdminAuth{Username: "test", Password: "test"}}, db: db, reader: rd, catalog: catalog}
	if err = s.syncFileCatalog(context.Background()); err != nil {
		t.Fatal(err)
	}
	record, err := catalog.get(fmt.Sprintf("%064x", 3))
	if err != nil {
		t.Fatal(err)
	}
	if record.Relative != "3.sac" {
		t.Fatalf("catalog file lookup relative=%q err=%v", record.Relative, err)
	}
	if _, err = db.Exec(`UPDATE files SET relative='moved/3.sac' WHERE id=?`, record.ID); err != nil {
		t.Fatal(err)
	}
	if err = s.syncFileCatalog(context.Background()); err != nil {
		t.Fatal(err)
	}
	if record, err = catalog.get(record.ID); err != nil || record.Relative != "moved/3.sac" {
		t.Fatalf("catalog retained the previous path: %q, error=%v", record.Relative, err)
	}
	handler := s.router(nil, fstest.MapFS{})
	get := func(query string) *httptest.ResponseRecorder {
		request := httptest.NewRequest(http.MethodGet, "/api/files?"+query, nil)
		request.SetBasicAuth("test", "test")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		return response
	}
	t.Run("sort before paging and pin selected files", func(t *testing.T) {
		query := "from=2026-11-11&to=2026-11-12&limit=2"
		check := func(response *httptest.ResponseRecorder, want string) {
			t.Helper()
			var page struct {
				Items []catalogFile
				Total int
			}
			if response.Code != 200 || json.Unmarshal(response.Body.Bytes(), &page) != nil || page.Total != 5 {
				t.Fatal(response.Body.String())
			}
			var names []string
			for _, item := range page.Items {
				names = append(names, item.Name)
			}
			if strings.Join(names, ",") != want {
				t.Fatalf("got %v, want %s", names, want)
			}
		}
		check(get(query+"&sort=name&order=asc&offset=1"), "2.sac,3.sac")
		check(get(query+"&sort=start&order=asc&offset=4"), "5.sac")
		if get(query+"&sort=invalid").Code != 400 {
			t.Fatal("invalid sort accepted")
		}
		for offset, want := range map[int]string{0: "1.sac,3.sac", 2: "5.sac,4.sac", 4: "2.sac"} {
			body := fmt.Sprintf(`{"ids":["%064x","%064x"],"order":{"key":"name"}}`, 3, 1)
			req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/files/query?%s&offset=%d", query, offset), strings.NewReader(body))
			req.SetBasicAuth("test", "test")
			req.Header.Set("Content-Type", "application/json")
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, req)
			check(response, want)
		}
	})
	for _, tc := range []struct {
		name, query string
		want        []int
		skipTotal   bool
	}{
		{"all hours", "from=2026-11-11&to=2026-11-11", []int{3, 2, 1}, false},
		{"midnight across dates", "from=2026-11-11&to=2026-11-12&hour=00&project=field&q=111", []int{4, 3, 2, 1}, false},
		{"end of Beijing day", "from=2026-11-10&to=2026-11-12&hour=23", []int{0}, false},
		{"keyword restricts total", "from=2026-11-11&to=2026-11-12&hour=00&project=field&q=3.sac", []int{3}, false},
		{"page refresh without recount", "from=2026-11-11&to=2026-11-12&hour=00&include_total=0", []int{4, 3, 2, 1}, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			next := ""
			for _, want := range tc.want {
				response := get(tc.query + "&limit=1&cursor=" + next)
				if response.Code != 200 {
					t.Fatalf("list status %d: %s", response.Code, response.Body.String())
				}
				var page struct {
					Items []struct{ ID string }
					Next  string `json:"next_cursor"`
					Total *int   `json:"total"`
				}
				if err := json.Unmarshal(response.Body.Bytes(), &page); err != nil {
					t.Fatal(err)
				}
				if len(page.Items) != 1 || page.Items[0].ID != fmt.Sprintf("%064x", want) {
					t.Fatalf("expected row %d, got %v", want, page.Items)
				}
				if tc.skipTotal {
					if page.Total != nil {
						t.Fatalf("unrequested total = %d", *page.Total)
					}
				} else if page.Total == nil || *page.Total != len(tc.want) {
					t.Fatalf("total should be %d on every page: %s", len(tc.want), response.Body.String())
				}
				next = page.Next
			}
			if next != "" {
				t.Fatal("cursor unexpectedly includes files outside the selected window")
			}
		})
	}
	for _, query := range []string{"", "&q=111"} {
		response := get("from=2026-11-11&to=2026-11-12&hour=00&project=field&offset=2&limit=1" + query)
		var page struct {
			Items []catalogFile
			Total int
			Next  string `json:"next_cursor"`
		}
		if err := json.Unmarshal(response.Body.Bytes(), &page); err != nil || page.Total != 4 ||
			len(page.Items) != 1 || page.Items[0].Name != "2.sac" || page.Next == "" {
			t.Fatalf("unexpected offset page: %s", response.Body.String())
		}
	}
	if response := get("offset=-1"); response.Code != http.StatusBadRequest {
		t.Fatalf("invalid offset status %d", response.Code)
	}
	if response := get("from=2026-11-11&to=2026-11-12&hour=24"); response.Code != http.StatusBadRequest {
		t.Fatalf("invalid hour status %d: %s", response.Code, response.Body.String())
	}
	if response := get("from=2026-11-11&to=2026-11-12&project=missing"); response.Code != http.StatusOK {
		t.Fatalf("empty list status %d: %s", response.Code, response.Body.String())
	} else {
		var page struct{ Total *int }
		if err := json.Unmarshal(response.Body.Bytes(), &page); err != nil || page.Total == nil || *page.Total != 0 {
			t.Fatalf("expected a zero total: %s, %v", response.Body.String(), err)
		}
	}
}

func TestWALReaderDoesNotHoldWriterConnection(t *testing.T) {
	database := filepath.Join(t.TempDir(), "manager.db")
	db, err := state.Open(database, `CREATE TABLE test(id INTEGER)`)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	reader, err := state.OpenReader(database)
	if err != nil {
		t.Fatal(err)
	}
	defer reader.Close()
	tx, err := reader.BeginTx(context.Background(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	var count int
	if err = tx.QueryRow("SELECT COUNT(*) FROM test").Scan(&count); err != nil || count != 0 {
		t.Fatalf("initial reader count=%d, err=%v", count, err)
	}
	if _, err = db.Exec("INSERT INTO test VALUES(1)"); err != nil {
		t.Fatal(err)
	}
	if err = tx.QueryRow("SELECT COUNT(*) FROM test").Scan(&count); err != nil || count != 0 {
		t.Fatalf("snapshot count=%d, err=%v", count, err)
	}
	if err = tx.Commit(); err != nil {
		t.Fatal(err)
	}
	if err = reader.QueryRow("SELECT COUNT(*) FROM test").Scan(&count); err != nil || count != 1 {
		t.Fatalf("new read count=%d, err=%v", count, err)
	}
}

func TestOverviewIncludesLastThirtyBeijingDays(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := wave.NewArchive(db, "field", dir); err != nil {
		t.Fatal(err)
	}
	if err := initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	today := (time.Now().Unix() + 28800) / 86400
	for _, age := range []int64{30, 29, 14, 6, 0, -1} {
		if _, err := db.Exec("INSERT INTO file_days(day,files,bytes) VALUES(?,1,?)", today-age, 100+age); err != nil {
			t.Fatal(err)
		}
	}
	s := &Server{cfg: config.Server{Direct: &config.Direct{Project: "field"}}, db: db}
	got, err := s.readOverview(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(got.trend) != 4 {
		t.Fatalf("unexpected days: %v", got.trend)
	}
	for i, age := range []int64{29, 14, 6, 0} {
		want := time.Unix((today-age)*86400, 0).UTC().Format("2006-01-02")
		if got.trend[i]["day"] != want || got.trend[i]["bytes"] != 100+age {
			t.Fatalf("day %s: %v", want, got.trend[i])
		}
	}
}

func TestRemovedDirectSACDisappearsFromWebCatalogAndTotals(t *testing.T) {
	dir := t.TempDir()
	db, err := state.Open(filepath.Join(dir, "manager.db"), schema)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := initFileSummaries(db); err != nil {
		t.Fatal(err)
	}
	if err := initFileCatalogQueue(db); err != nil {
		t.Fatal(err)
	}
	catalog, err := openFileCatalog(filepath.Join(dir, "files.bolt"))
	if err != nil {
		t.Fatal(err)
	}
	defer catalog.close()
	collector, err := wave.NewCollector(db, "field", dir, nil, 24*time.Hour, time.Minute, 1<<30)
	if err != nil {
		t.Fatal(err)
	}
	s := &Server{cfg: config.Server{Direct: &config.Direct{Project: "field"}}, db: db, catalog: catalog}
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	hour := time.Now().UTC().Truncate(time.Hour).Add(-time.Hour)
	const base = "closed/trace.sac"
	const archived = "closed/trace_0.sac"
	if err := os.Mkdir(filepath.Join(dir, "closed"), 0700); err != nil {
		t.Fatal(err)
	}
	filePath := filepath.Join(dir, filepath.FromSlash(archived))
	if err := os.WriteFile(filePath, []byte("test fixture"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO wave_direct_hours(project,hour,node,channel,rate,network,station_group,relative,finalized,archive_relative)
		VALUES('field',?,'AA/0:1','EHZ',1,'AA','0',?,1,?)`, hour.Unix(), base, archived); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO files(id,project,source,name,relative,station,channel,start,delta,points,size,sha,received)
		VALUES('file','field','mqtt-direct','trace_0.sac',?,'1','EHZ',?,1,3600,12,'',?)`, archived, hour.Format(time.RFC3339), hour.Unix()); err != nil {
		t.Fatal(err)
	}
	if err := s.syncFileCatalog(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := catalog.get("file"); err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(filePath); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() { done <- collector.Run(ctx) }()
	defer func() {
		cancel()
		if err := <-done; err != nil {
			t.Error(err)
		}
	}()
	for {
		if err := s.syncFileCatalog(ctx); err != nil {
			t.Fatal(err)
		}
		if _, err := catalog.get("file"); errors.Is(err, sql.ErrNoRows) {
			break
		} else if err != nil {
			t.Fatal(err)
		}
		select {
		case <-ctx.Done():
			t.Fatal("removed SAC remained in the Web catalog")
		case <-time.After(50 * time.Millisecond):
		}
	}
	metrics, err := s.readOverview(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if metrics.files != 0 {
		t.Fatalf("deleted SAC remained in overview: %#v, error=%v", metrics, err)
	}
}
