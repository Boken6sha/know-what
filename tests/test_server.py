import importlib.machinery
import importlib.util
import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from unittest import mock

loader = importlib.machinery.SourceFileLoader(
    "lernplaner", str(Path(__file__).resolve().parents[1] / "lernplaner.pyw"))
app = importlib.util.module_from_spec(importlib.util.spec_from_loader("lernplaner", loader))
loader.exec_module(app)
import store  # noqa: E402  (the app puts its folder on the path)


class ServerTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = app.Store(tmp.name)
        self.server = app.Server(0, self.store, "secret")
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def call(self, path, body=None, base=None):
        data = None if body is None else json.dumps(body).encode()
        try:
            with urllib.request.urlopen((base or self.server.url) + path, data, timeout=5) as res:
                return res.status, res.read()
        except urllib.error.HTTPError as exc:
            with exc:
                return exc.code, exc.read()

    def test_save_and_load(self):
        self.assertEqual(json.loads(self.call("api/data")[1]), {"rev": 0, "data": None})
        self.assertEqual(self.call("api/data", {"rev": 0, "data": {"x": "Übung"}})[0], 200)
        self.assertEqual(json.loads(self.call("api/data")[1]), {"rev": 1, "data": {"x": "Übung"}})

    def test_second_window_cannot_overwrite(self):
        self.call("api/data", {"rev": 0, "data": {"x": 1}})
        self.assertEqual(self.call("api/data", {"rev": 0, "data": {"x": 2}})[0], 409)
        self.assertEqual(self.store.load()["data"], {"x": 1})

    def test_bad_data_is_refused(self):
        for body in ({}, {"rev": 0, "data": []}, [1]):
            self.assertEqual(self.call("api/data", body)[0], 400)

    def test_damaged_file_is_reported_and_kept(self):
        self.store.file.write_text("{kaputt", encoding="utf-8")
        self.assertEqual(self.call("api/data")[0], 500)
        self.assertEqual(self.call("api/data", {"rev": 0, "data": {}})[0], 400)
        self.assertEqual(self.store.file.read_text(encoding="utf-8"), "{kaputt")

    def test_needs_token_and_serves_only_web_files(self):
        base = self.server.url.replace("secret/", "")
        self.assertEqual(self.call("api/data", base=base)[0], 404)
        self.assertEqual(self.call("")[0], 200)
        for path in ("../lernplaner.pyw", "..%2flernplaner.pyw", "nix.html"):
            self.assertEqual(self.call(path)[0], 404)

    def test_backups_are_limited(self):
        folder = self.store.folder / "sicherungen"
        folder.mkdir()
        for day in range(1, 21):
            (folder / f"daten-2020-01-{day:02}.json").write_text("{}")
        self.store.save(0, {})
        self.store.save(1, {})
        self.assertEqual(len(list(folder.iterdir())), store.KEEP_BACKUPS)

    def test_calendar_link_only_from_apple(self):
        self.assertEqual(app.apple_link("webcal://p01-caldav.icloud.com/published/2/x"),
                         "https://p01-caldav.icloud.com/published/2/x")
        for url in ("http://a.icloud.com/x", "https://evil.com/.icloud.com", "file:///C:/x",
                    "https://icloud.com.evil.com/", "https://x@127.0.0.1/", "https://a.icloud.com:81/", ""):
            self.assertEqual(self.call("api/calendar", {"url": url})[0], 400, url)

    def test_books_are_found_in_our_script_and_covers_are_kept(self):
        doc = {"title": "Преступление", "author_name": ["Фёдор Достоевский"], "author_alternative_name": ["Dostoevsky, F.", "Fyodor Dostoevsky", "Theodor Meyer"],
               "first_publish_year": 1866, "number_of_pages_median": 520, "cover_i": 1, "editions": {"docs": [{"title": "Crime and punishment", "cover_i": 2}]}}
        with mock.patch.object(app, "fetch", return_value=json.dumps({"docs": [doc, {"title": "Bare"}]}).encode()) as fetch:
            code, found = self.call("api/books", {"query": " Dostoevski  crime ", "lang": "en-GB"})
            found = json.loads(found)
            self.assertEqual((code, found[0]), (200, {"title": "Crime and punishment", "author": "Fyodor Dostoevsky", "year": 1866, "pages": 520, "cover": 2}))
            self.assertEqual(found[1], {"title": "Bare", "author": "", "year": 0, "pages": 0, "cover": 0})
            self.assertTrue(fetch.call_args.args[0].startswith("https://openlibrary.org/search.json?q=Dostoevski+crime&lang=en&"))
            for body in ({}, {"query": " "}, {"query": 1}, []):
                self.assertEqual(self.call("api/books", body)[0], 400)
            fetch.side_effect = OSError("offline")
            self.assertEqual(self.call("api/books", {"query": "x"})[0], 502)
        folder = self.store.folder
        with mock.patch.object(app, "fetch", return_value=b"\xff\xd8picture") as fetch:
            self.assertEqual([app.cover(folder, "7"), app.cover(folder, "7"), fetch.call_count], [b"\xff\xd8picture"] * 2 + [1])
            self.assertRaises(ValueError, app.cover, folder, "../daten")
            fetch.return_value = b"<html>"
            self.assertRaises(ValueError, app.cover, folder, "8")

    def test_claude_gets_the_prompt_and_nothing_else(self):
        with mock.patch.object(app.os, "startfile", create=True) as start:
            self.assertEqual(self.call("api/claude", {"prompt": "Idee: „Ä&folder=C“\nZeile"})[0], 200)
            link = urllib.parse.urlsplit(start.call_args.args[0])
            self.assertEqual((link.scheme, link.netloc, link.path), ("claude", "code", "/new"))
            self.assertEqual(urllib.parse.parse_qs(link.query), {"q": ["Idee: „Ä&folder=C“\nZeile"]})
            for body in ({}, {"prompt": " "}, {"prompt": "x" * 3000}, {"prompt": 1}, []):
                self.assertEqual(self.call("api/claude", body)[0], 400)
            start.side_effect = OSError("no app")
            self.assertEqual(self.call("api/claude", {"prompt": "x"})[0], 502)
            self.assertEqual(start.call_count, 2)

    def test_port_is_not_shared(self):
        with self.assertRaises(OSError):
            app.Server(self.server.server_address[1], self.store, "other")


if __name__ == "__main__":
    unittest.main()
