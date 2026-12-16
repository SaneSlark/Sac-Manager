package wave

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path"
	"path/filepath"
	"strings"
)

const legacyMarker = ".sac-archive-volume"

type VolumeMismatch struct {
	Identity string
	Token    string
}

func (*VolumeMismatch) Error() string {
	return "归档存储身份不匹配或旧标识缺失，已暂停转存和索引清理。请检查挂载，确认换盘后再绑定。"
}

func identify(root *os.Root, dir, suffix string) (string, error) {
	opened, err := root.Open(".")
	if err != nil {
		return "", err
	}
	defer opened.Close()
	info, err := opened.Stat()
	if err != nil {
		return "", err
	}
	current, err := os.Stat(dir)
	if err != nil {
		return "", err
	}
	if !os.SameFile(info, current) {
		return "", errors.New("归档目录在检查期间发生变化")
	}
	return volumeIdentity(opened, suffix)
}

func recordedVolume(ctx context.Context, db *sql.DB, path string) (string, error) {
	var expected string
	err := db.QueryRowContext(ctx, "SELECT identity FROM sac_archive_volumes WHERE root=?", path).Scan(&expected)
	return expected, err
}

// Only recreate missing descendants of a verified parent. An absent mount
// point resolves to the parent filesystem, so it cannot pass this comparison.
func ensureDirectory(ctx context.Context, db *sql.DB, path string) error {
	if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
		return err
	}
	expected, err := recordedVolume(ctx, db, path)
	if errors.Is(err, sql.ErrNoRows) {
		return fmt.Errorf("首次绑定需要已存在的归档目录 %s: %w", path, os.ErrNotExist)
	}
	if err != nil {
		return err
	}
	for parent := filepath.Dir(path); ; parent = filepath.Dir(parent) {
		root, err := os.OpenRoot(parent)
		if errors.Is(err, os.ErrNotExist) && filepath.Dir(parent) != parent {
			continue
		}
		if err != nil {
			return err
		}
		defer root.Close()
		relative, err := filepath.Rel(parent, path)
		if err != nil || !filepath.IsLocal(relative) || relative == "." {
			return errors.New("归档目录不可用")
		}
		identity, err := identify(root, parent, relative)
		if err != nil {
			return err
		}
		if identity != expected {
			return errors.New("原归档存储未挂载，已暂停创建目录")
		}
		return root.MkdirAll(relative, 0750)
	}
}

func (c *Collector) PrepareArchive(ctx context.Context, path string) error {
	a := c.archive
	if err := ensureDirectory(ctx, a.reader, path); err != nil {
		return err
	}
	root, err := os.OpenRoot(path)
	if err != nil {
		return err
	}
	defer root.Close()
	return a.checkArchiveRoot(ctx, root, path)
}

func (a *Archive) checkArchiveRoot(ctx context.Context, root *os.Root, path string) error {
	return bindVolume(ctx, a.db, root, path, "")
}

// First use binds an existing directory. An upgrade must prove that the old
// marker matches before replacing it with an OS identity. Confirmation tokens
// are scoped to the exact path and both old and proposed identities.
func bindVolume(ctx context.Context, db *sql.DB, root *os.Root, path, confirmation string) error {
	actual, err := identify(root, path, "")
	if err != nil {
		return err
	}
	expected, err := recordedVolume(ctx, db, path)
	fresh := errors.Is(err, sql.ErrNoRows)
	if err != nil && !fresh {
		return err
	}
	if !fresh && expected == actual {
		return nil
	}
	var marker string
	legacy := false
	if fresh {
		err = db.QueryRowContext(ctx, "SELECT marker FROM sac_archive_roots WHERE root=?", path).Scan(&marker)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		legacy = err == nil
		if !legacy {
			// Never silently adopt old moves whose binding has been lost.
			if err := db.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM sac_archive_moves WHERE target_root=?)", path).Scan(&legacy); err != nil {
				return err
			}
		}
	}
	matched := false
	if legacy {
		info, e := root.Lstat(legacyMarker)
		if e == nil && info.Mode().IsRegular() && info.Size() == int64(len(marker)) && marker != "" {
			b, e := root.ReadFile(legacyMarker)
			if e != nil {
				return e
			}
			matched = string(b) == marker
		} else if e != nil && !errors.Is(e, os.ErrNotExist) {
			return e
		}
	}
	if !fresh || legacy && !matched {
		token := fmt.Sprintf("%x", sha256.Sum256([]byte(path+"\x00"+expected+"\x00"+marker+"\x00"+actual)))
		if confirmation != token {
			return &VolumeMismatch{actual, token}
		}
	}
	var result sql.Result
	if fresh {
		result, err = db.ExecContext(ctx, "INSERT OR IGNORE INTO sac_archive_volumes(root,identity) VALUES(?,?)", path, actual)
	} else {
		result, err = db.ExecContext(ctx, "UPDATE sac_archive_volumes SET identity=? WHERE root=? AND identity=?", actual, path, expected)
	}
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return verifyVolume(ctx, db, root, path)
	}
	if matched {
		if b, e := root.ReadFile(legacyMarker); e == nil && string(b) == marker {
			if err := root.Remove(legacyMarker); err != nil && !errors.Is(err, os.ErrNotExist) {
				return fmt.Errorf("数据库已绑定，移除旧归档标识失败：%w", err)
			}
		}
	}
	return nil
}

func ConfirmArchiveVolume(ctx context.Context, db *sql.DB, path, token string) error {
	if token == "" {
		return errors.New("缺少存储确认信息")
	}
	root, err := os.OpenRoot(path)
	if err != nil {
		return err
	}
	defer root.Close()
	return bindVolume(ctx, db, root, path, token)
}

func verifyVolume(ctx context.Context, db *sql.DB, root *os.Root, path string) error {
	expected, err := recordedVolume(ctx, db, path)
	if err != nil {
		return err
	}
	actual, err := identify(root, path, "")
	if err != nil {
		return err
	}
	if actual != expected {
		return errors.New("归档存储身份已变化，操作已暂停")
	}
	return nil
}

func OpenArchiveFile(ctx context.Context, db *sql.DB, path, relative string) (*os.File, error) {
	root, err := os.OpenRoot(path)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	// Retired targets are not visited by the archive workers. Migrate them
	// lazily on first download, but never enroll an unknown path on a read.
	err = verifyVolume(ctx, db, root, path)
	if errors.Is(err, sql.ErrNoRows) {
		var legacy bool
		if e := db.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM sac_archive_roots WHERE root=?)", path).Scan(&legacy); e != nil {
			return nil, e
		}
		if legacy {
			err = bindVolume(ctx, db, root, path, "")
		}
	}
	if err != nil {
		return nil, err
	}
	return root.Open(relative)
}

type linuxMount struct{ dev, root, point, kind, source string }

func findMount(data, id string) (linuxMount, error) {
	unescape := strings.NewReplacer(`\040`, " ", `\011`, "\t", `\012`, "\n", `\134`, "\\")
	for _, line := range strings.Split(data, "\n") {
		fields := strings.Fields(line)
		if len(fields) < 10 || fields[0] != id {
			continue
		}
		for i := 6; i+3 < len(fields); i++ {
			if fields[i] == "-" {
				return linuxMount{fields[2], unescape.Replace(fields[3]), unescape.Replace(fields[4]), fields[i+1], unescape.Replace(fields[i+2])}, nil
			}
		}
	}
	return linuxMount{}, errors.New("无法验证归档目录的 Linux 挂载信息")
}

func (m linuxMount) identity(dir, suffix, device string) (string, error) {
	if dir != m.point && !strings.HasPrefix(dir, strings.TrimSuffix(m.point, "/")+"/") {
		return "", errors.New("归档挂载点已变化")
	}
	switch m.kind {
	case "nfs", "nfs4", "cifs", "smb3", "fuse.sshfs":
		device = "share:" + m.source
	default:
		if device == "" {
			return "", errors.New("归档文件系统缺少可验证的 UUID 或文件系统标识")
		}
	}
	// Bind mounts of different directories on the same device must differ.
	return fmt.Sprintf("linux:%q:%q:%q:%q:%q", m.kind, device, m.point, m.root, path.Join(dir, suffix)), nil
}
