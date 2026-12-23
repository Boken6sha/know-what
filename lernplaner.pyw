"""Know What: local study app. Standard library only.

Serves the window's files and one JSON data file on 127.0.0.1, opens the window in Edge or
Chrome, and quits shortly after the window is closed.
"""
import argparse
import difflib
import json
import os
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
from store import DEFAULT_FOLDER, Store  # noqa: E402

WEB = Path(__file__).resolve().parent / "web"
TYPES = {".html": "text/html", ".css": "text/css", ".mjs": "text/javascript", ".json": "application/json",
         ".md": "text/markdown", ".png": "image/png", ".ico": "image/x-icon", ".pdf": "application/pdf"}
PORT = 47631
MAX_BODY = 50_000_000
MAX_CALENDAR = 20_000_000
MAX_COVER = 2_000_000
BOOKS = "https://openlibrary.org/search.json?"
COVERS = "https://covers.openlibrary.org/b/id/{}-M.jpg?default=false"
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


def fetch_calendar(url):
    with urllib.request.build_opener(OnlyApple).open(apple_link(url), timeout=20) as res:
        body = res.read(MAX_CALENDAR + 1)
    if len(body) > MAX_CALENDAR:
        raise ValueError("calendar too large")
    return body.decode("utf-8", "replace")


def fetch(url, limit):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "KnowWhat"}), timeout=20) as res:
        body = res.read(limit + 1)
    if len(body) > limit:
        raise ValueError("answer too large")
    return body


def latin(name):
    return all(ord(c) < 0x250 or not c.isalpha() for c in name)


def author(doc, query):
    """The author's name in our script: a Russian one is looked up among the other spellings."""
    name = (doc.get("author_name") or [""])[0]
    others = [n for n in doc.get("author_alternative_name") or [] if latin(n) and "," not in n and 2 <= len(n.split()) <= 3 and "." not in n]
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
        edition = ((doc.get("editions") or {}).get("docs") or [{}])[0]  # the one that fits the words and the language
        books.append({"title": edition.get("title") or doc.get("title") or "", "author": author(doc, query), "year": doc.get("first_publish_year") or 0,
                      "pages": doc.get("number_of_pages_median") or 0, "cover": edition.get("cover_i") or doc.get("cover_i") or 0})
    return books


def cover(folder, number):
    """A cover picture, fetched once and then kept next to the data."""
    file = folder / "cover" / f"{int(number)}.jpg"
    if not file.is_file():
        body = fetch(COVERS.format(int(number)), MAX_COVER)
        if not body.startswith(b"\xff\xd8"):
            raise ValueError("no picture")
        file.parent.mkdir(exist_ok=True)
        file.write_bytes(body)
    return file.read_bytes()


def open_claude(prompt):
    """Open a new Claude Code chat in the Claude app. The user reads the text and sends it."""
    link = "claude://code/new?q=" + urllib.parse.quote(prompt, safe="")
    if not prompt.strip() or len(link) > MAX_LINK:
        raise ValueError("prompt is empty or too long")
    os.startfile(link)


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
                         "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data:; frame-ancestors 'none'")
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
        if name == "api/rev":
            try:
                return self.reply(200, {"rev": self.server.store.load()["rev"]})
            except (OSError, ValueError) as exc:
                return self.reply(500, {"error": str(exc)})
        if name.startswith("api/cover/"):
            try:
                return self.reply(200, cover(self.server.store.folder, name[10:]), "image/jpeg")
            except (OSError, ValueError):
                return self.reply(404)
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
        if name == "api/books":
            try:
                sent = json.loads(body)
                return self.reply(200, find_books(sent["query"], str(sent.get("lang", "en"))[:2]))
            except OSError as exc:  # before ValueError: no internet
                return self.reply(502, {"error": str(exc)})
            except (KeyError, TypeError, AttributeError, ValueError) as exc:
                return self.reply(400, {"error": str(exc)})
        if name == "api/claude":
            try:
                open_claude(json.loads(body)["prompt"].replace("{ordner}", str(WEB)))
                return self.reply(200, {})
            except (KeyError, TypeError, AttributeError, ValueError) as exc:
                return self.reply(400, {"error": str(exc)})
            except OSError as exc:  # no Claude app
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
    parser = argparse.ArgumentParser(description="Know What")
    parser.add_argument("--data", type=Path, default=DEFAULT_FOLDER)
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
