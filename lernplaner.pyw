"""Lernplaner: local study app. Standard library only.

Serves the window's files and one JSON data file on 127.0.0.1, opens the window in Edge or
Chrome, and quits shortly after the window is closed.
"""
import argparse
import datetime
import json
import os
import secrets
import shutil
import subprocess
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

WEB = Path(__file__).resolve().parent / "web"
TYPES = {".html": "text/html", ".css": "text/css", ".mjs": "text/javascript"}
PORT = 47631
MAX_BODY = 50_000_000
KEEP_BACKUPS = 14
MAX_CALENDAR = 20_000_000


class Store:
    """One JSON file, replaced atomically, with one backup per day."""

    def __init__(self, folder):
        self.folder = Path(folder)
        self.file = self.folder / "daten.json"
        self.lock = threading.Lock()
        self.folder.mkdir(parents=True, exist_ok=True)

    def load(self):
        if not self.file.exists():
            return {"rev": 0, "data": None}
        return json.loads(self.file.read_text(encoding="utf-8"))

    def save(self, rev, data):
        """Return the new revision, or None if another window saved in between."""
        with self.lock:
            if self.load()["rev"] != rev:
                return None
            self.backup()
            tmp = self.file.with_suffix(".tmp")
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump({"rev": rev + 1, "data": data}, f, ensure_ascii=False)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, self.file)
            return rev + 1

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


def apple_link(url):
    """The https address of a shared iCloud calendar. Other addresses are refused."""
    parts = urllib.parse.urlsplit(url.strip())
    host = (parts.hostname or "").lower()
    if parts.scheme not in ("webcal", "https") or not host.endswith(".icloud.com") or parts.port:
        raise ValueError("no iCloud calendar link")
    return urllib.parse.urlunsplit(("https", host, parts.path, parts.query, ""))


class OnlyApple(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, apple_link(newurl))


def fetch_calendar(url):
    with urllib.request.build_opener(OnlyApple).open(apple_link(url), timeout=20) as res:
        body = res.read(MAX_CALENDAR + 1)
    if len(body) > MAX_CALENDAR:
        raise ValueError("calendar too large")
    return body.decode("utf-8", "replace")


class Server(ThreadingHTTPServer):
    # On Windows, address reuse would let two copies share the port.
    allow_reuse_address = False
    daemon_threads = True

    def __init__(self, port, store, token):
        super().__init__(("127.0.0.1", port), Handler)
        self.store = store
        self.token = token
        self.deadline = time.monotonic() + 120

    @property
    def url(self):
        return f"http://127.0.0.1:{self.server_address[1]}/{self.token}/"

    def watch(self):
        """Stop once no window has reported for a while."""
        last = time.monotonic()
        while True:
            time.sleep(1)
            now = time.monotonic()
            if now - last > 20:  # the PC was asleep: give the window time to report
                self.deadline = now + 120
            last = now
            if now > self.deadline:
                self.shutdown()
                return


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, code, body=b"", kind="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", f"{kind}; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; img-src data:; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(body)

    def route(self):
        """Path after the secret token, or None. Other websites cannot guess the token."""
        prefix = f"/{self.server.token}/"
        path = self.path.split("?")[0]
        return path[len(prefix):] if path.startswith(prefix) else None

    def do_GET(self):
        name = self.route()
        if name is None:
            return self.reply(404)
        if name == "api/data":
            try:
                return self.reply(200, self.server.store.load())
            except (OSError, ValueError) as exc:
                return self.reply(500, {"error": str(exc)})
        files = {p.name: p for p in WEB.iterdir() if p.suffix in TYPES}
        file = files.get(name or "index.html")
        if not file:
            return self.reply(404)
        self.reply(200, file.read_bytes(), TYPES[file.suffix])

    def do_POST(self):
        name = self.route()
        length = int(self.headers.get("Content-Length") or 0)
        if name is None or length > MAX_BODY:
            return self.reply(404 if name is None else 413)
        body = self.rfile.read(length)
        if name == "api/ping":
            self.server.deadline = time.monotonic() + 150
            return self.reply(200, {})
        if name == "api/bye":  # a reload reports again within the grace period
            self.server.deadline = time.monotonic() + 6
            return self.reply(200, {})
        if name == "api/calendar":
            try:
                return self.reply(200, {"text": fetch_calendar(json.loads(body)["url"])})
            except (KeyError, TypeError, AttributeError, ValueError) as exc:
                return self.reply(400, {"error": str(exc)})
            except OSError as exc:
                return self.reply(502, {"error": str(exc)})
        if name != "api/data":
            return self.reply(404)
        try:
            sent = json.loads(body)
            if not isinstance(sent["data"], dict):
                raise ValueError("data must be an object")
            rev = self.server.store.save(int(sent["rev"]), sent["data"])
        except (KeyError, TypeError, ValueError) as exc:
            return self.reply(400, {"error": str(exc)})
        except OSError as exc:
            return self.reply(500, {"error": str(exc)})
        self.reply(200, {"rev": rev}) if rev is not None else self.reply(409, {})


def open_window(url):
    places = [os.environ.get(k) for k in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")]
    for app in (r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe"):
        for place in filter(None, places):
            exe = Path(place) / app
            if exe.is_file():
                subprocess.Popen([str(exe), f"--app={url}", "--window-size=1180,820"])
                return
    webbrowser.open(url)


def main():
    parser = argparse.ArgumentParser(description="Lernplaner")
    parser.add_argument("--data", type=Path, default=Path.home() / "Lernplaner")
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--no-window", action="store_true", help="for testing: do not open a window")
    args = parser.parse_args()
    store = Store(args.data)
    session = store.folder / "fenster.url"
    try:
        server = Server(args.port, store, secrets.token_urlsafe(24))
    except OSError:
        # Already running: open another window on the same data.
        if session.exists():
            open_window(session.read_text(encoding="utf-8"))
        return
    session.write_text(server.url, encoding="utf-8")
    if not args.no_window:
        open_window(server.url)
        threading.Thread(target=server.watch, daemon=True).start()
    try:
        server.serve_forever()
    finally:
        server.server_close()
        session.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
