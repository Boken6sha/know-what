"""The user's own book files, kept next to the data. Standard library only."""
import contextlib
import os
import re
import secrets
import threading
import time
import unicodedata
import urllib.parse
import zipfile
import zlib
from pathlib import Path

from store import replace

KINDS = {"epub": "application/epub+zip", "cbz": "application/vnd.comicbook+zip", "pdf": "application/pdf", "txt": "application/octet-stream"}
PICTURES = (".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".bmp")
MAX_FILE = 1_000_000_000
MAX_COVER = 2_000_000
CHUNK = 1 << 20
KEEP = 30 * 86400  # backups reach back 14 days and still need their books


class Fault(Exception):
    def __init__(self, code, text):
        super().__init__(text)
        self.code = code


# ---- Files ----

def sniff(path, name=""):
    """The kind of a book file by its content, or None."""
    with open(path, "rb") as f:
        head = f.read(65536)
    if b"%PDF-" in head[:1024]:
        return "pdf"
    if head.startswith(b"PK\x03\x04"):
        return zipped(path)
    if not head or not name.lower().endswith((".txt", ".text", ".md")):
        return None
    if head.startswith((b"\xff\xfe", b"\xfe\xff")):
        return "txt"
    return None if re.search(rb"[\x00-\x08\x0e-\x19\x1c-\x1f\x7f]", head) else "txt"


def zipped(path):
    try:
        with open(path, "rb") as f:  # zipfile reads the whole list of files into memory: look at its size first
            f.seek(max(0, os.path.getsize(path) - 65557))
            end = f.read()
        at = end.rfind(b"PK\x05\x06")
        if at < 0 or int.from_bytes(end[at + 12:at + 16], "little") > 20_000_000:
            return None
        with zipfile.ZipFile(path) as z:
            names = [n for n in z.namelist() if not n.endswith("/")]
            if "META-INF/container.xml" in names:
                return "epub"
            if "mimetype" in names:
                with z.open("mimetype") as f:
                    return "epub" if f.read(64).strip() == b"application/epub+zip" else None
    except (zipfile.BadZipFile, zlib.error, RuntimeError, NotImplementedError, EOFError, ValueError, KeyError):
        return None
    if "[Content_Types].xml" in names:  # Word and friends
        return None
    names = [n.lower() for n in names if "__macosx" not in n.lower() and not n.split("/")[-1].startswith(".")]
    if sum(n.endswith((".txt", ".epub", ".pdf")) for n in names) == 1 and not any(n.endswith(PICTURES) for n in names):
        return "cbz"  # one book in a ZIP, as Aozora Bunko hands them out: ebook.mjs unpacks it
    names = [n for n in names if not n.endswith((".xml", ".txt", ".nfo", ".json", ".db", ".url", ".md", ".ini"))]
    pictures = sum(n.endswith(PICTURES) for n in names)
    return "cbz" if pictures and pictures * 2 >= len(names) else None


def shelf(folder):
    folder = Path(folder) / "buecher"
    folder.mkdir(exist_ok=True)
    return folder


def find(folder, number):
    if re.fullmatch(r"[0-9a-f]{32}", number):
        for kind in KINDS:
            file = Path(folder) / "buecher" / f"{number}.{kind}"
            if file.is_file():
                return file, kind
    raise Fault(404, "no such file")


def clean_name(name):
    name = "".join(c for c in name.replace("\\", "/").split("/")[-1] if unicodedata.category(c)[0] != "C").strip()
    return name if len(name) <= 200 else name[:190] + name[-10:]  # keeps the ending


def keep_upload(folder, name, read, length):
    """Store a file that arrives piece by piece. None if it broke off."""
    number = secrets.token_hex(16)
    tmp = shelf(folder) / f"{number}.tmp"
    try:
        left = length
        with open(tmp, "wb") as f:
            while left:
                piece = read(min(CHUNK, left))
                if not piece:
                    return None
                f.write(piece)
                left -= len(piece)
        kind = sniff(tmp, name)
        if not kind:
            raise Fault(415, "not an EPUB, CBZ, PDF or text file")
        replace(tmp, tmp.with_name(f"{number}.{kind}"))
        return {"id": number, "kind": kind, "name": name, "size": length}
    finally:
        with contextlib.suppress(OSError):
            tmp.unlink(missing_ok=True)


def write(file, body):
    """Several threads may write the same file at once; the content is the same."""
    tmp = file.with_name(f"{file.name}.{threading.get_ident()}.tmp")
    try:
        tmp.write_bytes(body)
        try:
            replace(tmp, file)
        except PermissionError:  # Windows: another thread is just reading the same picture
            if not file.is_file():
                raise
    finally:
        with contextlib.suppress(OSError):
            tmp.unlink(missing_ok=True)


def byte_range(text, size):
    """(first, last) of a Range header, None for the whole file, False if it lies outside."""
    found = re.fullmatch(r"bytes=(\d{0,18})-(\d{0,18})", (text or "").replace(" ", ""), re.ASCII)
    if not found or not (found[1] or found[2]) or (found[1] and found[2] and int(found[1]) > int(found[2])):
        return None
    if not found[1]:
        return (max(0, size - int(found[2])), size - 1) if int(found[2]) and size else False
    first, last = int(found[1]), min(int(found[2] or size), size - 1)
    return (first, last) if first < size else False


def tidy(store):
    """Delete files that no book has used for 30 days. A mark next to a file says since when."""
    folder = store.folder / "buecher"
    if not folder.is_dir():
        return
    now = time.time()
    with contextlib.suppress(OSError):
        for file in folder.glob("*.tmp"):
            if now - file.stat().st_mtime > 86400:
                file.unlink()
    try:
        books = store.load()["data"]["books"]
        if not isinstance(books, list):
            return
        used = {book["file"]["id"] for book in books if book.get("file")}
    except (OSError, ValueError, TypeError, KeyError, AttributeError):
        return  # not readable, or not what we know: better keep everything
    for file in list(folder.iterdir()):
        if not re.fullmatch(r"[0-9a-f]{32}\.(epub|cbz|pdf|txt)", file.name):
            continue
        mark = file.with_suffix(".frei")
        with contextlib.suppress(OSError):  # open in another program: next time
            if file.stem in used:
                mark.unlink(missing_ok=True)
            elif not mark.exists():
                mark.touch()
            elif now - mark.stat().st_mtime > KEEP:
                file.unlink()
                file.with_suffix(".jpg").unlink(missing_ok=True)
                mark.unlink()


# ---- Routes ----

def answering(route):
    """Errors as answers. A window that was closed in the middle gets none."""
    def wrapped(handler, *args):
        try:
            try:
                route(handler, *args)
            except Fault as exc:
                handler.reply(exc.code, {"error": str(exc)})
            except (ConnectionError, TimeoutError):
                raise
            except OSError as exc:
                handler.reply(500, {"error": str(exc)})
        except (ConnectionError, TimeoutError):
            handler.close_connection = True
    return wrapped


def send_file(handler, folder, number):
    file, kind = find(folder, number)
    with open(file, "rb") as f:
        size = os.fstat(f.fileno()).st_size
        part = byte_range(handler.headers.get("Range"), size)
        if part is False:
            return handler.head(416, KINDS[kind], 0, {"Content-Range": f"bytes */{size}"})
        first, last = part or (0, size - 1)
        extra = {"Accept-Ranges": "bytes"}
        if part:
            extra["Content-Range"] = f"bytes {first}-{last}/{size}"
        handler.head(206 if part else 200, KINDS[kind], last - first + 1, extra)
        f.seek(first)
        left = last - first + 1
        while left and (piece := f.read(min(CHUNK, left))):
            try:
                handler.wfile.write(piece)
            except OSError:  # the head is out: no second answer
                raise ConnectionError from None
            left -= len(piece)


@answering
def get(handler, name, folder):
    if name.startswith("api/file/cover/"):
        file, _ = find(folder, name[15:])
        try:
            body = file.with_suffix(".jpg").read_bytes()
        except FileNotFoundError:
            raise Fault(404, "no cover") from None
        return handler.reply(200, body, "image/jpeg")
    if name.startswith("api/file/"):
        return send_file(handler, folder, name[9:])
    raise Fault(404, "no such address")


def drain(handler, length):
    """Without this the window sees a broken connection instead of our answer."""
    while length > 0 and (piece := handler.rfile.read(min(CHUNK, length))):
        length -= len(piece)


@answering
def post(handler, name, length, folder):
    handler.connection.settimeout(60)
    if name == "api/file":
        sent = urllib.parse.parse_qs(urllib.parse.urlsplit(handler.path).query, errors="replace").get("name", [""])[0]
        if length > MAX_FILE:
            drain(handler, min(length, 4 * MAX_FILE))
            raise Fault(413, "larger than 1 GB")
        if not length:
            raise Fault(400, "the file is empty")
        left = length

        def read(count):
            nonlocal left
            piece = handler.rfile.read(count)
            left -= len(piece)
            return piece

        try:
            kept = keep_upload(folder, clean_name(sent), read, length)
        except OSError:  # disk full
            drain(handler, left)
            raise
        if not kept:
            raise ConnectionError
        return handler.reply(200, kept)
    if length > MAX_COVER:
        drain(handler, min(length, MAX_FILE))
        raise Fault(413, "too large")
    body = handler.rfile.read(length)
    if len(body) < length:
        raise ConnectionError
    if not name.startswith("api/file/cover/"):
        raise Fault(404, "no such address")
    file, _ = find(folder, name[15:])
    if not body.startswith(b"\xff\xd8\xff"):
        raise Fault(415, "not a JPEG picture")
    write(file.with_suffix(".jpg"), body)
    handler.reply(200, {})
