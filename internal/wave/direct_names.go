package wave

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path"
	"strconv"
	"strings"
)

type directNameState struct {
	archived string
	renameTo string
}

func (names directNameState) relative(base string) string {
	if names.archived != "" {
		return names.archived
	}
	return base
}

func directNameWithMissing(base string, missing int) string {
	return strings.TrimSuffix(base, ".sac") + "_" + strconv.Itoa(missing) + ".sac"
}

func (a *Archive) directNames(ctx context.Context, bases []string) (map[string]directNameState, error) {
	const batchSize = 512
	result := make(map[string]directNameState)
	for first := 0; first < len(bases); first += batchSize {
		batch := bases[first:min(first+batchSize, len(bases))]
		args := make([]any, 1, 1+len(batch))
		args[0] = a.project
		for _, base := range batch {
			args = append(args, base)
		}
		rows, err := a.reader.QueryContext(ctx, `SELECT relative,archive_relative,rename_to FROM wave_direct_hours
			WHERE project=? AND (archive_relative<>'' OR rename_to<>'') AND relative IN (?`+strings.Repeat(",?", len(batch)-1)+`)`, args...)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var base string
			var state directNameState
			if err := rows.Scan(&base, &state.archived, &state.renameTo); err != nil {
				rows.Close()
				return nil, err
			}
			result[base] = state
		}
		if err := errors.Join(rows.Err(), rows.Close()); err != nil {
			return nil, err
		}
	}
	return result, nil
}

func (a *Archive) planDirectRename(ctx context.Context, base, from, previousTarget, target string) error {
	result, err := a.db.ExecContext(ctx, `UPDATE wave_direct_hours SET rename_to=?1,
		archive_relative=CASE WHEN rename_to<>'' THEN ?5 ELSE archive_relative END
		WHERE project=?2 AND relative=?3 AND rename_to=?6
		AND NOT EXISTS (SELECT 1 FROM files WHERE relative=?1 COLLATE NOCASE AND id<>?4)
		AND NOT EXISTS (SELECT 1 FROM wave_live_paths WHERE relative=?1 COLLATE NOCASE AND file_id<>?4)
		AND NOT EXISTS (SELECT 1 FROM wave_cleanup WHERE relative=?1 COLLATE NOCASE)`, target, a.project, base, a.directPathID(base), from, previousTarget)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n != 1 {
		return fmt.Errorf("SAC path is already occupied or reserved: %s", target)
	}
	return err
}

func locateDirectName(root *os.Root, base string, names directNameState) (string, error) {
	from := names.relative(base)
	if names.renameTo == "" {
		return from, nil
	}
	if _, err := root.Lstat(from); err == nil {
		return from, nil
	} else if !errors.Is(err, os.ErrNotExist) {
		return "", err
	}
	if _, err := root.Lstat(names.renameTo); err != nil {
		return "", err
	}
	return names.renameTo, nil
}

// A rename intent is durable before moving the file. The hard link prevents
// overwriting a neighboring file and lets recovery finish after either step.
func resolveDirectName(root *os.Root, base string, names directNameState) (string, error) {
	from, to := names.relative(base), names.renameTo
	if to == "" || to == from {
		return from, nil
	}
	src, srcErr := root.Lstat(from)
	dst, dstErr := root.Lstat(to)
	if srcErr != nil && !errors.Is(srcErr, os.ErrNotExist) {
		return "", srcErr
	}
	if dstErr != nil && !errors.Is(dstErr, os.ErrNotExist) {
		return "", dstErr
	}
	if (src != nil && !src.Mode().IsRegular()) || (dst != nil && !dst.Mode().IsRegular()) {
		return "", fmt.Errorf("SAC rename path is not a regular file: %s -> %s", from, to)
	}
	if src == nil {
		if dst == nil {
			return "", srcErr
		}
		return to, syncStorageDir(root, path.Dir(to))
	}
	if dst == nil {
		if err := root.Link(from, to); err != nil {
			return "", err
		}
	} else if !os.SameFile(src, dst) {
		return "", fmt.Errorf("SAC rename target is already occupied: %s", to)
	}
	if err := syncStorageDir(root, path.Dir(to)); err != nil {
		return "", err
	}
	if err := root.Remove(from); err != nil {
		return "", err
	}
	return to, syncStorageDir(root, path.Dir(to))
}
