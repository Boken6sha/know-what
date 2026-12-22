"""The data file. The window and the AI connection share it. Standard library only."""
import contextlib
import datetime
import json
import os
import shutil
import threading
from pathlib import Path

try:
    import msvcrt
except ImportError:  # not Windows
    msvcrt = None
    import fcntl

KEEP_BACKUPS = 14
VERSION = "0.6"  # also in web/logic.mjs
DEFAULT_FOLDER = Path.home() / "Lernplaner"


class Store:
    """One JSON file, replaced atomically, with one backup per day."""

    def __init__(self, folder=DEFAULT_FOLDER):
        self.folder = Path(folder)
        self.file = self.folder / "daten.json"
        self.lock = threading.Lock()
        self.folder.mkdir(parents=True, exist_ok=True)

    @contextlib.contextmanager
    def locked(self):
        """Keeps out other threads and other programs that use this class."""
        with self.lock, open(self.folder / "daten.lock", "a+b") as f:
            if msvcrt:
                f.seek(0)
                msvcrt.locking(f.fileno(), msvcrt.LK_LOCK, 1)
            else:
                fcntl.flock(f, fcntl.LOCK_EX)
            try:
                yield
            finally:
                if msvcrt:
                    f.seek(0)
                    msvcrt.locking(f.fileno(), msvcrt.LK_UNLCK, 1)

    def load(self):
        with self.locked():
            return self.read()

    def save(self, rev, data):
        """Return the new revision, or None if someone else saved in between."""
        with self.locked():
            if self.read()["rev"] != rev:
                return None
            return self.write(rev + 1, data)

    def update(self, change):
        """Let change(data) edit the newest data in place. Nothing is saved if it raises."""
        with self.locked():
            now = self.read()
            data = now["data"] or {}
            result = change(data)
            self.write(now["rev"] + 1, data)
            return result

    # The rest expects the lock to be held.
    def read(self):
        if not self.file.exists():
            return {"rev": 0, "data": None}
        return json.loads(self.file.read_text(encoding="utf-8"))

    def write(self, rev, data):
        self.backup()
        tmp = self.file.with_suffix(".tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"rev": rev, "data": data}, f, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, self.file)
        return rev

    def backup(self):
        if not self.file.exists():
            return
        folder = self.folder / "sicherungen"
        folder.mkdir(exist_ok=True)
        target = folder / f"daten-{datetime.date.today().isoformat()}.json"
        if not target.exists():
            shutil.copy2(self.file, target)
            for old in sorted(folder.glob("daten-*.json"))[:-KEEP_BACKUPS]:
                old.unlink()
