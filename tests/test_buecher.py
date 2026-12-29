import http.client
import io
import json
import os
import socket
import sys
import tempfile
import threading
import time
import tracemalloc
import unittest
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import buecher  # noqa: E402
from tests.test_server import app  # noqa: E402

JPEG = b"\xff\xd8\xff\xe0picture"


def zipped(names):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, body in names.items():
            z.writestr(name, body)
    return out.getvalue()


EPUB = zipped({"mimetype": "application/epub+zip", "META-INF/container.xml": "<x/>", "a.xhtml": "x"})


class Answer(io.BytesIO):
    def __init__(self, body, status=200, headers=None, length=None):
        super().__init__(body)
        self.status, self.headers, self.total = status, headers or {}, len(body) if length is None else length

    @property
    def length(self):
        return self.total - self.tell()


class BooksTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = app.Store(tmp.name)
        self.folder = self.store.folder / "buecher"
        self.server = app.Server(0, self.store, "secret")
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def call(self, method, path, body=None, headers=None):
        con = http.client.HTTPConnection("127.0.0.1", self.server.server_address[1], timeout=20)
        try:
            con.request(method, "/secret/" + path, body, headers or {})
            res = con.getresponse()
            return res.status, res.read(), res.headers
        finally:
            con.close()

    def send(self, name, body):
        code, answer, _ = self.call("POST", "api/file?name=" + urllib.parse.quote(name), body)
        return code, json.loads(answer)

    def files(self):
        return sorted(p.name for p in self.folder.iterdir()) if self.folder.is_dir() else []

    # own files

    def test_files_are_told_apart_by_content(self):
        pdf = b"%PDF-1.4\n\x00\x01"
        for name, body, kind in (("a.zip", EPUB, "epub"), ("b.epub", zipped({"1.jpg": "x", "2.PNG": "x", "ComicInfo.xml": "x"}), "cbz"), ("c.txt", pdf, "pdf"),
                                 ("d.txt", "Übung".encode(), "txt"), ("e.txt", "吾輩は猫".encode("shift_jis"), "txt"), ("f.txt", "Hallo".encode("utf-16"), "txt"),
                                 ("g.zip", zipped({"kokoro.txt": "x"}), "cbz"), ("h.zip", zipped({"x/a.epub": "x", "readme.nfo": "x"}), "cbz"), ("i.zip", zipped({"a.pdf": "x"}), "cbz")):
            code, kept = self.send(name, body)
            self.assertEqual((code, kept.get("kind"), kept.get("name"), kept.get("size")), (200, kind, name, len(body)), name)
            self.assertRegex(kept["id"], r"^[0-9a-f]{32}$")
            self.assertEqual(self.call("GET", "api/file/" + kept["id"])[1], body)

    def test_other_files_are_refused_and_leave_nothing(self):
        word = zipped({"[Content_Types].xml": "x", "word/media/1.jpg": "x"})
        for name, body in (("a.cbr", b"Rar!\x1a\x07\x00abc"), ("a.mobi", b"x" * 60 + b"BOOKMOBI\0\0"), ("a.docx", word), ("a.zip", zipped({"a.exe": "x"})), ("a.zip", zipped({"a.txt": "x", "b.txt": "x"})),
                           ("a.epub", b"PK\x03\x04broken"), ("a.txt", b"a\0b"), ("a.html", b"<html>"), ("a.epub", zipped({"mimetype": "text/plain"}))):
            code, answer = self.send(name, body)
            self.assertEqual((code, list(answer)), (415, ["error"]), name)
        self.assertEqual(self.send("a.txt", b"")[0], 400)
        self.assertEqual(self.files(), [])

    def test_names_are_cleaned(self):
        self.assertEqual(self.send("C:\\x\\..\\Bü\u202ech\n.txt", b"x")[1]["name"], "Büch.txt")
        self.assertEqual(len(buecher.clean_name("x" * 900 + ".epub")), 200)

    def test_large_upload_needs_little_memory(self):
        size = 60_000_000

        def body():
            yield b"%PDF-1.4\n"
            left = size - 9
            while left:
                piece = bytes(min(65536, left))
                left -= len(piece)
                yield piece

        tracemalloc.start()
        try:
            code, answer, _ = self.call("POST", "api/file?name=a.pdf", body(), {"Content-Length": str(size)})
            peak = tracemalloc.get_traced_memory()[1]
        finally:
            tracemalloc.stop()
        self.assertEqual((code, json.loads(answer)["size"]), (200, size))
        self.assertLess(peak, 15_000_000)
        with mock.patch.object(buecher, "MAX_FILE", 100_000):
            self.assertEqual(self.send("a.pdf", b"%PDF-" + b"x" * 200_000)[0], 413)

    def test_broken_off_upload_leaves_nothing(self):
        def wait(there):
            for _ in range(200):
                if bool(self.files()) == there:
                    return True
                time.sleep(.02)

        with socket.create_connection(self.server.server_address) as s:
            s.sendall(b"POST /secret/api/file?name=a.pdf HTTP/1.1\r\nHost: x\r\nContent-Length: 5000000\r\n\r\n%PDF-" + b"x" * 100_000)
            self.assertTrue(wait(True))
        self.assertTrue(wait(False))

    def test_ranges(self):
        body = b"%PDF-" + bytes(range(95))
        url = "api/file/" + self.send("a.pdf", body)[1]["id"]
        for asked, code, part, shown in (("bytes=0-4", 206, body[:5], "bytes 0-4/100"), ("bytes=90-", 206, body[90:], "bytes 90-99/100"), ("bytes=-7", 206, body[-7:], "bytes 93-99/100"),
                                         ("bytes=-500", 206, body, "bytes 0-99/100"), ("bytes=95-900", 206, body[95:], "bytes 95-99/100"), ("bytes=100-", 416, b"", "bytes */100"),
                                         ("bytes=-0", 416, b"", "bytes */100"), ("bytes=5-2", 200, body, None), ("bytes=0-1,4-5", 200, body, None), ("lines=1-2", 200, body, None)):
            got = self.call("GET", url, headers={"Range": asked})
            self.assertEqual((got[0], got[1], got[2]["Content-Range"]), (code, part, shown), asked)
        self.assertEqual(self.call("GET", url)[2]["Accept-Ranges"], "bytes")
        for path in ("0" * 32, "../daten", "..%2fdaten.json", "", "A" * 32):
            self.assertEqual(self.call("GET", "api/file/" + path)[0], 404, path)

    def test_covers_of_own_files(self):
        number = self.send("a.txt", b"x")[1]["id"]
        url = "api/file/cover/" + number
        self.assertEqual(self.call("GET", url)[0], 404)
        self.assertEqual(self.call("POST", url, JPEG)[0], 200)
        self.assertEqual(self.call("GET", url)[:2], (200, JPEG))
        self.assertEqual(self.call("POST", url, b"<html>")[0], 415)
        self.assertEqual(self.call("POST", url, JPEG + b"x" * 2_000_000)[0], 413)
        self.assertEqual(self.call("POST", "api/file/cover/" + "0" * 32, JPEG)[0], 404)
        self.assertEqual(self.files(), [number + ".jpg", number + ".txt"])

    def test_clean_up_after_30_days_without_a_book(self):
        used, free = (self.send("a.txt", b"x")[1]["id"] for _ in range(2))
        self.call("POST", "api/file/cover/" + free, JPEG)
        (self.folder / "note.txt").write_text("x")
        self.store.save(0, {"books": [{"title": "without"}, {"file": {"id": used}}]})
        buecher.tidy(self.store)
        self.assertIn(free + ".txt", self.files())  # only marked
        old = time.time() - 31 * 86400
        for file in self.folder.iterdir():
            os.utime(file, (old, old))
        fine = self.store.file.read_bytes()
        for data in (b"{broken", *(json.dumps({"rev": 2, "data": d}).encode() for d in (None, {}, {"books": {}}, {"books": [1]}))):
            self.store.file.write_bytes(data)
            buecher.tidy(self.store)
            self.assertIn(free + ".txt", self.files(), data)
        self.store.file.write_bytes(fine)
        buecher.tidy(self.store)
        self.assertEqual(self.files(), sorted([used + ".txt", "note.txt"]))

    def test_a_book_that_comes_back_loses_its_mark(self):
        number = self.send("a.txt", b"x")[1]["id"]
        self.store.save(0, {"books": []})
        buecher.tidy(self.store)
        self.assertIn(number + ".frei", self.files())
        self.store.save(1, {"books": [{"file": {"id": number}}]})
        buecher.tidy(self.store)
        self.assertEqual(self.files(), [number + ".txt"])

    def test_pictures_from_memory_are_allowed_in_the_window(self):
        self.assertIn("img-src 'self' data: blob:;", self.call("GET", "")[2]["Content-Security-Policy"])


if __name__ == "__main__":
    unittest.main()
