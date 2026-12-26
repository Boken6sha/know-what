"""The data file. The window and the AI connection share it. Standard library only."""
import contextlib
import datetime
import json
import os
import shutil
import threading
import time
from pathlib import Path

try:
    import msvcrt
except ImportError:  # not Windows
    msvcrt = None
    import fcntl

KEEP_BACKUPS = 14
VERSION = "0.7"  # also in web/logic.mjs
DEFAULT_FOLDER = Path.home() / "Lernplaner"


def replace(tmp, target):
    """os.replace, patient with virus scanners and sync tools that hold the file for a moment."""
    for wait in (.05, .1, .2, .4, .8):
        try:
            return os.replace(tmp, target)
        except PermissionError:
            time.sleep(wait)
    os.replace(tmp, target)


class Store:
    """One JSON file, replaced atomically, with one backup per day."""

    def __init__(self, folder=DEFAULT_FOLDER):
        self.folder = Path(folder)
        self.file = self.folder / "daten.json"
        self.lock = threading.Lock()
        self.folder.mkdir(mode=0o700, parents=True, exist_ok=True)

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

    def repair(self, data):
        """Put a backup in place of a damaged file, which is kept. None if the file is fine."""
        with self.locked():
            try:
                self.read()
                return None
            except ValueError:
                # a copy: if writing fails, everything stays as it was and can be tried again
                shutil.copy2(self.file, self.folder / f"daten-defekt-{datetime.datetime.now():%Y-%m-%d-%H%M%S}.json")
            return self.write(1, data, backup=False)

    # The rest expects the lock to be held.
    def read(self):
        try:  # exists() could also say no when the file is only blocked for a moment
            text = self.file.read_text(encoding="utf-8-sig")  # Notepad may have added a BOM
        except FileNotFoundError:
            return {"rev": 0, "data": None}
        try:
            found = json.loads(text)
        except RecursionError:
            raise ValueError("data file is nested too deeply") from None
        if isinstance(found, dict) and isinstance(found.get("deadlines"), list) and isinstance(found.get("cards"), list):
            return {"rev": 0, "data": found}  # a backup saved from the settings, put here by hand
        if not isinstance(found, dict) or type(found.get("rev")) is not int or not isinstance(found.get("data"), (dict, type(None))):
            raise ValueError("this is not a Know What data file")
        return found

    def write(self, rev, data, backup=True):
        if backup:
            self.backup()
        tmp = self.file.with_suffix(".tmp")
        # half an emoji cannot be written as UTF-8, but as \\ud83d, which JSON understands
        with open(tmp, "w", encoding="utf-8", errors="backslashreplace", opener=lambda path, flags: os.open(path, flags, 0o600)) as f:
            json.dump({"rev": rev, "data": data}, f, ensure_ascii=False, allow_nan=False)
            f.flush()
            os.fsync(f.fileno())
        replace(tmp, self.file)
        return rev

    def backup(self):
        folder = self.folder / "sicherungen"
        folder.mkdir(exist_ok=True)
        target = folder / f"daten-{datetime.date.today().isoformat()}.json"
        if not target.exists():
            tmp = target.with_suffix(".tmp")  # a full disk must not leave half a backup
            try:
                shutil.copy2(self.file, tmp)
            except FileNotFoundError:
                return
            replace(tmp, target)
            for old in sorted(folder.glob("daten-*.json"))[:-KEEP_BACKUPS]:
                with contextlib.suppress(OSError):  # open in another program: next time
                    old.unlink()
