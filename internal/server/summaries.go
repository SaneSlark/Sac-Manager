package server

import "database/sql"

const fileSummarySchema = `
CREATE TABLE IF NOT EXISTS file_days(day INTEGER PRIMARY KEY, files INTEGER NOT NULL, bytes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS file_projects(project TEXT PRIMARY KEY, files INTEGER NOT NULL, bytes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS file_stations(project TEXT, station TEXT, channel TEXT, files INTEGER NOT NULL, PRIMARY KEY(project,station,channel));
CREATE TABLE IF NOT EXISTS file_locations(relative TEXT PRIMARY KEY, bytes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS file_storage(id INTEGER PRIMARY KEY, files INTEGER NOT NULL, bytes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS file_summary_version(version INTEGER PRIMARY KEY);
CREATE INDEX IF NOT EXISTS files_wave_time ON files(replace(start,'Z','') DESC,id DESC);
CREATE INDEX IF NOT EXISTS files_project_wave_time ON files(project,replace(start,'Z','') DESC,id DESC);
CREATE INDEX IF NOT EXISTS files_relative_size ON files(relative,size);
`

const addFileSummary = `
 INSERT INTO file_days VALUES((NEW.received+28800)/86400,1,NEW.size)
 ON CONFLICT(day) DO UPDATE SET files=files+1,bytes=bytes+NEW.size;
 INSERT INTO file_projects VALUES(NEW.project,1,NEW.size)
 ON CONFLICT(project) DO UPDATE SET files=files+1,bytes=bytes+NEW.size;
 INSERT INTO file_stations VALUES(NEW.project,NEW.station,NEW.channel,1)
 ON CONFLICT(project,station,channel) DO UPDATE SET files=files+1;
`

const removeFileSummary = `
 UPDATE file_days SET files=files-1,bytes=bytes-OLD.size WHERE day=(OLD.received+28800)/86400;
 UPDATE file_projects SET files=files-1,bytes=bytes-OLD.size WHERE project=OLD.project;
 UPDATE file_stations SET files=files-1 WHERE project=OLD.project AND station=OLD.station AND channel=OLD.channel;
`

const refreshOldFileLocation = `
 UPDATE file_locations SET bytes=COALESCE((SELECT MAX(size) FROM files WHERE relative=OLD.relative),bytes)
 WHERE relative=OLD.relative;
 DELETE FROM file_locations WHERE relative=OLD.relative AND NOT EXISTS(SELECT 1 FROM files WHERE relative=OLD.relative);
`

const addFileLocation = `
 INSERT INTO file_locations VALUES(NEW.relative,NEW.size)
 ON CONFLICT(relative) DO UPDATE SET bytes=MAX(bytes,NEW.size) WHERE NEW.size>bytes;
`

const fileSummaryTriggers = `
CREATE TRIGGER IF NOT EXISTS file_locations_insert AFTER INSERT ON file_locations BEGIN
 UPDATE file_storage SET files=files+1,bytes=bytes+NEW.bytes WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS file_locations_delete AFTER DELETE ON file_locations BEGIN
 UPDATE file_storage SET files=files-1,bytes=bytes-OLD.bytes WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS file_locations_update AFTER UPDATE OF bytes ON file_locations BEGIN
 UPDATE file_storage SET bytes=bytes+NEW.bytes-OLD.bytes WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS files_summary_insert AFTER INSERT ON files BEGIN
` + addFileSummary + addFileLocation + `END;
CREATE TRIGGER IF NOT EXISTS files_summary_delete AFTER DELETE ON files BEGIN
` + removeFileSummary + refreshOldFileLocation + `END;
CREATE TRIGGER IF NOT EXISTS files_summary_update AFTER UPDATE OF received,size,project,station,channel,relative ON files BEGIN
` + removeFileSummary + addFileSummary + refreshOldFileLocation + addFileLocation + `END;`

func initFileSummaries(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec(fileSummarySchema); err != nil {
		return err
	}
	var ready bool
	if err = tx.QueryRow(`SELECT EXISTS(SELECT 1 FROM file_summary_version WHERE version=1)`).Scan(&ready); err != nil {
		return err
	}
	if !ready {
		if _, err = tx.Exec(`
   INSERT INTO file_days SELECT (received+28800)/86400,COUNT(*),SUM(size) FROM files GROUP BY 1;
   INSERT INTO file_projects SELECT project,COUNT(*),SUM(size) FROM files GROUP BY project;
   INSERT INTO file_stations SELECT project,station,channel,COUNT(*) FROM files GROUP BY project,station,channel;
   INSERT INTO file_locations SELECT relative,MAX(size) FROM files GROUP BY relative;
   INSERT INTO file_storage SELECT 1,COUNT(*),COALESCE(SUM(bytes),0) FROM file_locations;
   INSERT INTO file_summary_version VALUES(1);`); err != nil {
			return err
		}
	}
	if _, err = tx.Exec(fileSummaryTriggers); err != nil {
		return err
	}
	return tx.Commit()
}
