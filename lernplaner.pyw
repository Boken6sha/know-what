"""Know What: local study app. Standard library only.

Serves the window's files and one JSON data file on 127.0.0.1, opens the window in Edge or
Chrome, and quits shortly after the window is closed.
"""
import argparse
import contextlib
import difflib
import http.client
import json
import os
import re
import secrets
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import buecher  # noqa: E402
import muse  # noqa: E402
from store import DEFAULT_FOLDER, Store, replace  # noqa: E402

WEB = Path(__file__).resolve().parent / "web"
TYPES = {".html": "text/html", ".css": "text/css", ".mjs": "text/javascript", ".json": "application/json",
         ".md": "text/markdown", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".ico": "image/x-icon", ".pdf": "application/pdf", ".ogg": "audio/ogg"}
PORT = 47631
MAX_BODY = 50_000_000
MAX_CALENDAR = 20_000_000
MAX_COVER = 2_000_000
BOOKS = "https://openlibrary.org/search.json?"
COVERS = "https://covers.openlibrary.org/b/id/{}-M.jpg?default=false"
IDLE = 6 * 3600  # Edge puts windows to sleep that nobody looks at; closing one says "bye"
GRACE = 75  # another window reports at least once a minute, even in the background
MAX_LINK = 2000  # Windows does not open longer links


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


def download(opener, request, limit):
    """The whole answer. Half an answer is an error: it would look like deleted entries."""
    try:
        with opener.open(request, timeout=20) as res:
            body = res.read(limit + 1)
            missing = res.length
    except http.client.InvalidURL as exc:
        raise ValueError(str(exc)) from None
    except http.client.HTTPException as exc:
        raise OSError(f"{type(exc).__name__}: {exc}") from None
    if len(body) > limit:
        raise ValueError("answer too large")
    if missing:
        raise OSError("incomplete answer")
    return body


def fetch_calendar(url):
    return download(urllib.request.build_opener(OnlyApple), apple_link(url), MAX_CALENDAR).decode("utf-8", "replace")


def fetch(url, limit):
    return download(urllib.request.build_opener(), urllib.request.Request(url, headers={"User-Agent": "KnowWhat"}), limit)


def latin(name):
    return all(ord(c) < 0x250 or not c.isalpha() for c in name)


def author(doc, query):
    """The author's name in our script: a Russian one is looked up among the other spellings."""
    name = next((n for n in doc.get("author_name") or [] if isinstance(n, str)), "")
    others = [n for n in doc.get("author_alternative_name") or [] if isinstance(n, str) and latin(n) and "," not in n and 2 <= len(n.split()) <= 3 and "." not in n]
    if latin(name) or not others:
        return name

    def like(a, b):
        return difflib.SequenceMatcher(None, a.lower(), b.lower()).ratio()

    score, best = max((max(like(n.split()[-1], w) for w in query.split()), n) for n in others[:40])
    # The query may not name the author: then the spelling that is closest to all others.
    return best if score > .7 else max(others[:40], key=lambda n: sum(like(n, o) for o in others[:40]))


def find_books(query, lang):
    """Books for some words of the title and author, from Open Library (free, no account)."""
    query = " ".join(query.split())[:200]
    if not query:
        raise ValueError("nothing to look for")
    fields = "key,title,author_name,author_alternative_name,first_publish_year,number_of_pages_median,cover_i,editions,editions.title,editions.cover_i"
    found = json.loads(fetch(BOOKS + urllib.parse.urlencode({"q": query, "lang": lang, "limit": 8, "fields": fields}), 5_000_000))
    books = []
    for doc in found["docs"]:
        edition = ((doc.get("editions") or {}).get("docs") or [{}])[0] or {}  # the one that fits the words and the language
        books.append({"title": edition.get("title") or doc.get("title") or "", "author": author(doc, query), "year": doc.get("first_publish_year") or 0,
                      "pages": doc.get("number_of_pages_median") or 0, "cover": max(0, edition.get("cover_i") or doc.get("cover_i") or 0)})
    return books


def cover(folder, number):
    """A cover picture, fetched once and then kept next to the data."""
    file = folder / "cover" / f"{int(number)}.jpg"
    if not file.is_file():
        body = fetch(COVERS.format(int(number)), MAX_COVER)
        if not body.startswith(b"\xff\xd8"):
            raise ValueError("no picture")
        file.parent.mkdir(exist_ok=True)
        tmp = file.with_suffix(f".{threading.get_ident()}.tmp")
        tmp.write_bytes(body)
        replace(tmp, file)
    return file.read_bytes()


# The paths come in as environment variables, so nothing in them is read as code.
RELINK = """$s = New-Object -ComObject WScript.Shell
$places = [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'), "$env:APPDATA\\Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar"
Get-ChildItem -LiteralPath $places -Filter *.lnk -ErrorAction SilentlyContinue | ForEach-Object {
  $l = $s.CreateShortcut($_.FullName)
  if ("$($l.TargetPath) $($l.Arguments)".Contains($env:KNOWWHAT_APP)) { $l.IconLocation = "$env:KNOWWHAT_ICON,0"; $l.Save() }
}"""


def set_icon(name):
    """Give the user's shortcuts to this app another icon. Only files that come with the app count."""
    icon = next((p for p in WEB.rglob("*.ico") if p.name == name), None)
    if not icon:
        raise ValueError("no such icon")
    if os.name == "nt":
        subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", RELINK], timeout=30, check=False,
                       creationflags=subprocess.CREATE_NO_WINDOW, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       env={**os.environ, "KNOWWHAT_APP": str(Path(__file__).resolve()), "KNOWWHAT_ICON": str(icon)})


def open_claude(prompt):
    """Open a new Claude Code chat in the Claude app. The user reads the text and sends it."""
    link = "claude://code/new?q=" + urllib.parse.quote(prompt, safe="")
    if not prompt.strip() or len(link) > MAX_LINK:
        raise ValueError("prompt is empty or too long")
    os.startfile(link)


class Server(ThreadingHTTPServer):
    # On Windows, address reuse would let two copies share the port. Elsewhere it only frees the port right after a crash.
    allow_reuse_address = os.name != "nt"
    allow_reuse_port = False
    daemon_threads = True
    request_queue_size = 128  # a window asks for dozens of files at once; with the usual 5 some were refused and the page came up without its styles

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
                self.deadline = max(self.deadline, now + 120)
            last = now
            if now > self.deadline:
                self.shutdown()
                return


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, code, body=b"", kind="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode("utf-8", "backslashreplace")
        self.head(code, f"{kind}; charset=utf-8", len(body))
        self.wfile.write(body)

    def head(self, code, kind, length, extra=None):
        self.send_response(code)
        for key, value in {"Content-Type": kind, "Content-Length": str(length), **(extra or {})}.items():
            self.send_header(key, value)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'none'")
        self.end_headers()

    def route(self):
        """Path after the secret token, or None. Other websites cannot guess the token."""
        prefix = f"/{self.server.token}/"
        path = self.path.split("?")[0]
        if not path.startswith(prefix):
            return None
        self.server.deadline = max(self.server.deadline, time.monotonic() + IDLE)
        return path[len(prefix):]

    def do_GET(self):
        name = self.route()
        if name is None:
            return self.reply(404)
        if name == "api/data":
            try:
                return self.reply(200, self.server.store.load())
            except (OSError, ValueError) as exc:
                return self.reply(500, {"error": str(exc)})
        if name == "api/rev":
            try:
                return self.reply(200, {"rev": self.server.store.load()["rev"]})
            except (OSError, ValueError) as exc:
                return self.reply(500, {"error": str(exc)})
        if name == "api/muse":
            return self.reply(200, {"folder": muse.place(self.server.store)})
        if name.startswith("api/cover/"):
            try:
                return self.reply(200, cover(self.server.store.folder, name[10:]), "image/jpeg")
            except (OSError, ValueError):
                return self.reply(404)
        if name.startswith("api/file/"):
            return buecher.get(self, name, self.server.store.folder)
        files = {p.name: p for p in WEB.rglob("*") if p.suffix in TYPES}  # the folders only keep order; an address is just the name
        file = files.get(name or "index.html")
        if not file:
            return self.reply(404)
        self.reply(200, file.read_bytes(), TYPES[file.suffix])

    def do_POST(self):
        name = self.route()
        if name is None:
            return self.reply(404)
        length = self.headers.get("Content-Length") or "0"
        if not (length.isascii() and length.isdigit()):
            return self.reply(400)
        length = int(length[:20])
        if name.startswith("api/file"):
            return buecher.post(self, name, length, self.server.store.folder)
        if length > MAX_BODY:
            return self.reply(413)
        body = self.rfile.read(length)
        if name == "api/ping":
            return self.reply(200, {})
        if name == "api/bye":  # a reload or another window reports again within the grace period
            self.server.deadline = time.monotonic() + GRACE
            return self.reply(200, {})
        if name == "api/calendar":
            try:
                return self.reply(200, {"text": fetch_calendar(json.loads(body)["url"])})
            except (KeyError, TypeError, AttributeError, ValueError, RecursionError) as exc:
                return self.reply(400, {"error": str(exc)})
            except OSError as exc:
                return self.reply(502, {"error": str(exc)})
        if name == "api/books":
            try:
                sent = json.loads(body)
                return self.reply(200, find_books(sent["query"], str(sent.get("lang", "en"))[:2]))
            except OSError as exc:  # before ValueError: no internet
                return self.reply(502, {"error": str(exc)})
            except (KeyError, TypeError, AttributeError, ValueError, RecursionError) as exc:
                return self.reply(400, {"error": str(exc)})
        if name == "api/claude":
            try:
                open_claude(json.loads(body)["prompt"].replace("{ordner}", str(WEB)))
                return self.reply(200, {})
            except (KeyError, TypeError, AttributeError, ValueError, RecursionError) as exc:
                return self.reply(400, {"error": str(exc)})
            except OSError as exc:  # no Claude app
                return self.reply(502, {"error": str(exc)})
        if name == "api/icon":
            try:
                set_icon(json.loads(body)["file"])
                return self.reply(200, {})
            except (KeyError, TypeError, ValueError, RecursionError) as exc:
                return self.reply(400, {"error": str(exc)})
            except (OSError, subprocess.SubprocessError) as exc:
                return self.reply(502, {"error": str(exc)})
        if name not in ("api/data", "api/repair"):
            return self.reply(404)
        try:
            sent = json.loads(body)
            if not isinstance(sent["data"], dict):
                raise ValueError("data must be an object")
            if name == "api/repair":
                rev = self.server.store.repair(sent["data"])
            elif type(sent["rev"]) is not int:
                raise ValueError("rev must be a whole number")
            else:
                rev = self.server.store.save(sent["rev"], sent["data"])
        except (KeyError, TypeError, ValueError, RecursionError) as exc:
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


def running(session):
    """The address of the app if it already runs on this data. An old address may be left over from a crash."""
    try:
        url = session.read_text(encoding="utf-8").strip()
        if not url.startswith("http://127.0.0.1:"):
            return None
        direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with direct.open(url + "api/ping", data=b"", timeout=2) as res:
            return url if res.read(10) == b"{}" else None
    except (OSError, ValueError, http.client.HTTPException):
        return None


def old_token(session):
    """The token from before a crash, so that a window that is still open can save again. A normal end removes the file."""
    try:
        found = re.fullmatch(r"http://127\.0\.0\.1:\d+/([\w-]{32})/", session.read_text(encoding="utf-8").strip(), re.ASCII)
    except (OSError, ValueError):
        return None
    return found and found[1]


def start(port, store, session):
    """A server, or the address of the one that already runs."""
    if url := running(session):
        return url
    token = old_token(session) or secrets.token_urlsafe(24)
    try:
        return Server(port, store, token)
    except OSError:
        for _ in range(10):  # a double start: the other one is about to write its address
            time.sleep(.2)
            if url := running(session):
                return url
        return Server(0, store, token)  # another program has the port


def main():
    parser = argparse.ArgumentParser(description="Know What")
    parser.add_argument("--data", type=Path, default=DEFAULT_FOLDER)
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--no-window", action="store_true", help="for testing: do not open a window")
    args = parser.parse_args()
    store = Store(args.data)
    session = store.folder / "fenster.url"
    server = start(args.port, store, session)
    if isinstance(server, str):  # already running: another window on the same data
        if not args.no_window:
            open_window(server)
        return
    session.unlink(missing_ok=True)
    with open(os.open(session, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        f.write(server.url)  # only for this user: the address holds the token
    if not args.no_window:
        open_window(server.url)
        threading.Thread(target=server.watch, daemon=True).start()
    threading.Thread(target=buecher.tidy, args=(store,), daemon=True).start()
    threading.Thread(target=muse.Letterbox(store).run, daemon=True).start()
    try:
        server.serve_forever()
    finally:
        server.server_close()
        with contextlib.suppress(OSError):
            if session.read_text(encoding="utf-8") == server.url:
                session.unlink()


if __name__ == "__main__":
    try:
        main()
    except OSError as exc:
        if os.name != "nt":
            raise
        import ctypes  # without a console nobody would see the error
        ctypes.windll.user32.MessageBoxW(None, f"Know What could not start / konnte nicht starten:\n\n{exc}", "Know What", 0x10)
