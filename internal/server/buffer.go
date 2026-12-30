package server

import (
	"bytes"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"

	"sacmanager/internal/wave"
)

func checkWritable(dir string) error {
	if runtime.GOOS == "linux" || runtime.GOOS == "windows" {
		_, free, err := diskSpace(dir)
		if err != nil {
			return err
		}
		if free < 1<<20 {
			return fmt.Errorf("%w: 可用空间不足 1 MiB", errNoSpace)
		}
	}
	f, err := os.CreateTemp(dir, ".sac-probe-*")
	if err != nil {
		return err
	}
	name := f.Name()
	defer os.Remove(name)
	_, err = f.WriteString("sac")
	if err == nil {
		err = f.Sync()
	}
	if err = errors.Join(err, f.Close()); err != nil {
		return err
	}
	if err = os.Rename(name, name+".ok"); err != nil {
		return err
	}
	return os.Remove(name + ".ok")
}

var errBufferPaused = errors.New("缓冲存储暂停")

func prepareBuffer(db *sql.DB, dir string) (func() error, error) {
	var bound bool
	if err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM buffer_volumes WHERE root=?)", dir).Scan(&bound); err != nil {
		return nil, err
	}
	if !bound {
		if err := os.MkdirAll(dir, 0750); err != nil {
			return nil, err
		}
	}
	info, err := os.Stat(dir)
	if err != nil {
		return nil, err
	}
	if !info.IsDir() {
		return nil, errors.New("缓冲路径不是目录")
	}
	guard, err := bindBuffer(db, dir)
	if err != nil {
		return nil, err
	}
	// A full but verified buffer can still be drained by the archive worker.
	if err := checkWritable(dir); err != nil && !errors.Is(err, errNoSpace) {
		return nil, fmt.Errorf("缓冲目录写入检查失败: %w", err)
	}
	return guard, guard()
}

// Verify the volume once at startup. The running process only needs directory metadata.
func bindBuffer(db *sql.DB, dir string) (func() error, error) {
	// Stat the open handle so Windows captures the file ID before a path replacement.
	f, err := os.Open(dir)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	original, err := f.Stat()
	if err != nil {
		return nil, err
	}
	if runtime.GOOS == "linux" || runtime.GOOS == "windows" {
		identity, err := wave.StorageIdentity(f)
		if err != nil {
			return nil, err
		}
		if _, err = db.Exec(`INSERT OR IGNORE INTO buffer_volumes(root,identity) VALUES(?,?)`, dir, identity); err != nil {
			return nil, err
		}
		var expected string
		if err = db.QueryRow("SELECT identity FROM buffer_volumes WHERE root=?", dir).Scan(&expected); err != nil {
			return nil, err
		}
		if identity != expected {
			return nil, errors.New("缓冲目录所在存储已变化，请检查挂载")
		}
	}
	return func() error {
		now, err := os.Stat(dir)
		if err != nil || !os.SameFile(original, now) {
			return errors.New("缓冲目录挂载已变化")
		}
		return nil
	}, nil
}

// The collector is drained before checking the copy.
func verifyMove(from, to string) error {
	if err := os.MkdirAll(to, 0750); err != nil {
		return err
	}
	if err := checkWritable(to); err != nil {
		return err
	}
	root, err := os.OpenRoot(to)
	if err != nil {
		return err
	}
	defer root.Close()
	var src, dst [64 * 1024]byte
	return filepath.WalkDir(from, func(path string, d fs.DirEntry, e error) error {
		if e != nil {
			return e
		}
		if d.IsDir() || d.Type()&os.ModeSymlink != 0 {
			return nil
		}
		rel, e := filepath.Rel(from, path)
		if e != nil {
			return e
		}
		orig, e := d.Info()
		if e != nil {
			return e
		}
		copyInfo, e := root.Stat(rel)
		if e != nil || !copyInfo.Mode().IsRegular() || copyInfo.Size() != orig.Size() {
			return fmt.Errorf("缓冲迁移不完整：%s", rel)
		}
		// SAC files are preallocated. Even an outdated copy can have the right size.
		if !orig.Mode().IsRegular() {
			return fmt.Errorf("缓冲文件类型异常：%s", rel)
		}
		source, e := os.Open(path)
		if e != nil {
			return e
		}
		defer source.Close()
		target, e := root.Open(rel)
		if e != nil {
			return e
		}
		defer target.Close()
		for left := orig.Size(); left > 0; {
			n := min(left, int64(len(src)))
			if _, e = io.ReadFull(source, src[:n]); e != nil {
				return e
			}
			if _, e = io.ReadFull(target, dst[:n]); e != nil {
				return e
			}
			if !bytes.Equal(src[:n], dst[:n]) {
				return fmt.Errorf("缓冲迁移文件内容不一致：%s", rel)
			}
			left -= n
		}
		return nil
	})
}
