import http.client
import http.server
import importlib.machinery
import importlib.util
import json
import socket
import tempfile
import threading
import time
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

    def test_closing_one_window_leaves_time_for_the_other(self):
        self.call("api/bye", {})
        self.assertGreater(self.server.deadline - time.monotonic(), 60)
        self.call("api/rev")  # what every open window asks all the time
        self.assertGreater(self.server.deadline - time.monotonic(), 3600)

    def test_half_an_emoji_does_not_block_saving(self):
        broken = json.loads('"x \\ud83d"')
        self.assertEqual(self.call("api/data", {"rev": 0, "data": {"x": broken}})[0], 200)
        self.assertEqual(json.loads(self.call("api/data")[1]), {"rev": 1, "data": {"x": broken}})

    def test_many_files_at_once_are_not_refused(self):
        with app.Server(0, self.store, "secret") as busy:  # it does not answer yet, so all of them wait
            for _ in range(60):
                self.addCleanup(socket.create_connection(busy.server_address, timeout=5).close)

    def test_odd_requests_get_an_answer(self):
        for body in (b'{"rev": 1e999, "data": {}}', b'{"rev": 0, "data": {"x": NaN}}', b'{"rev": true, "data": {}}',
                     b'{"rev": 0.5, "data": {}}', b'\xff', b'{"data": ' + b"[" * 200_000):
            with self.assertRaises(urllib.error.HTTPError) as got:
                urllib.request.urlopen(self.server.url + "api/data", body, timeout=5)
            self.assertEqual(got.exception.code, 400)
            got.exception.close()
        self.assertFalse(self.store.file.exists())
        for length in ("abc", "-1"):
            con = http.client.HTTPConnection("127.0.0.1", self.server.server_address[1], timeout=5)
            con.putrequest("POST", "/secret/api/data")
            con.putheader("Content-Length", length)
            con.endheaders()
            self.assertEqual(con.getresponse().status, 400)
            con.close()

    def test_backup_put_there_by_hand_opens(self):
        backup = {"deadlines": [], "cards": [], "todos": [{"title": "Ü"}]}
        self.store.file.write_text(json.dumps(backup), encoding="utf-8-sig")
        self.assertEqual(json.loads(self.call("api/data")[1]), {"rev": 0, "data": backup})
        for text in ("null", "[]", "{}", '{"rev": 1}{', ""):
            self.store.file.write_text(text, encoding="utf-8")
            self.assertEqual([self.call("api/data")[0], self.call("api/rev")[0]], [500, 500], text)

    def test_damaged_file_can_be_replaced_and_is_kept(self):
        self.store.file.write_text("{kaputt", encoding="utf-8")
        self.assertEqual(self.call("api/repair", {"data": {"x": 1}})[0], 200)
        self.assertEqual(self.store.load(), {"rev": 1, "data": {"x": 1}})
        self.assertEqual([p.read_text() for p in self.store.folder.glob("daten-defekt-*.json")], ["{kaputt"])
        self.assertEqual(self.call("api/repair", {"data": {"x": 2}})[0], 409)
        self.assertEqual(self.store.load()["data"], {"x": 1})

    def test_half_a_backup_is_not_kept(self):
        self.store.save(0, {"x": 1})
        def full(_, target):
            Path(target).write_text("{ha")
            raise OSError("disk full")
        with mock.patch.object(store.shutil, "copy2", full), self.assertRaises(OSError):
            self.store.save(1, {"x": 2})
        self.assertEqual(self.store.load(), {"rev": 1, "data": {"x": 1}})
        self.store.save(1, {"x": 2})
        self.assertEqual([json.loads(p.read_text())["data"] for p in (self.store.folder / "sicherungen").glob("daten-*.json")], [{"x": 1}])

    def test_blocked_file_does_not_look_empty(self):
        self.store.save(0, {"x": 1})
        with mock.patch.object(Path, "read_text", side_effect=PermissionError), self.assertRaises(PermissionError):
            self.store.update(lambda d: d.update(y=1))
        self.assertEqual(self.store.load()["data"], {"x": 1})

    def test_half_an_answer_is_an_error(self):
        class Half(http.server.BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                self.send_response(200)
                self.send_header("Content-Length", "999")
                self.end_headers()
                self.wfile.write(b"BEGIN:VCALENDAR")
        other = http.server.HTTPServer(("127.0.0.1", 0), Half)
        threading.Thread(target=other.serve_forever, daemon=True).start()
        self.addCleanup(other.server_close)
        self.addCleanup(other.shutdown)
        direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with self.assertRaises(OSError):
            app.download(direct, f"http://127.0.0.1:{other.server_address[1]}/", 5000)

    def test_one_odd_book_does_not_hide_the_others(self):
        docs = [{"title": "A", "author_name": [None], "author_alternative_name": [None], "editions": {"docs": [None]}, "cover_i": -1},
                {"title": "B", "author_name": ["Я"], "author_alternative_name": [None]}]
        with mock.patch.object(app, "fetch", return_value=json.dumps({"docs": docs}).encode()):
            code, found = self.call("api/books", {"query": "x"})
        self.assertEqual((code, [(b["title"], b["author"], b["cover"]) for b in json.loads(found)]), (200, [("A", "", 0), ("B", "Я", 0)]))

    def test_second_start_finds_the_first_and_ignores_leftovers(self):
        session = self.store.folder / "fenster.url"
        port = self.server.server_address[1]
        session.write_text(self.server.url)
        self.assertEqual(app.start(port, self.store, session), self.server.url)
        session.write_text(self.server.url.replace("secret", "old"))  # left over, and the port belongs to someone else
        with mock.patch.object(app.time, "sleep"):
            other = app.start(port, self.store, session)
        self.addCleanup(other.server_close)
        self.assertNotEqual(other.server_address[1], port)

    def test_port_is_not_shared(self):
        with self.assertRaises(OSError):
            app.Server(self.server.server_address[1], self.store, "other")


    def test_a_wrong_token_opens_nothing(self):
        for path in ("api/data", "api/rev", ""):
            self.assertEqual(self.call(path, base=self.server.url.replace("secret", "wrong!"))[0], 404)
        self.assertEqual(self.call("api/data", {"rev": 0, "data": {}}, base=self.server.url.replace("secret", "wrong!"))[0], 404)
        self.assertEqual(self.store.load()["rev"], 0)

    def test_every_file_of_the_window_is_served_with_the_rules(self):
        for file in app.WEB.rglob("*"):
            if file.is_file() and file.name != "flags-LICENSE.txt":
                self.assertEqual(self.call(urllib.parse.quote(file.name))[0], 200, file.name)
        with urllib.request.urlopen(self.server.url) as res:
            rules = [x.strip() for x in res.headers["Content-Security-Policy"].split(";")]
        self.assertIn("default-src 'self'", rules)
        self.assertIn("script-src 'self' 'wasm-unsafe-eval'", rules)
        self.assertIn("frame-ancestors 'none'", rules)
        self.assertIn("media-src 'self' blob:", rules)  # the songs of the lo-fi player are kept in memory

    def test_only_real_apple_hosts(self):
        self.assertEqual(self.call("api/calendar", {"url": "https://evilicloud.com/x"})[0], 400)

    def test_a_repair_that_fails_changes_nothing_and_can_be_repeated(self):
        self.store.file.write_text("{kaputt", encoding="utf-8")
        with mock.patch.object(store.os, "fsync", side_effect=OSError("disk full")):
            self.assertEqual(self.call("api/repair", {"data": {"x": 1}})[0], 500)
        self.assertEqual(self.store.file.read_text(encoding="utf-8"), "{kaputt")
        self.assertEqual(self.call("api/repair", {"data": {"x": 1}})[0], 200)
        self.assertEqual(self.store.load()["data"], {"x": 1})
        self.assertFalse((self.store.folder / "sicherungen").exists())  # the damaged file is no backup

    def test_an_old_backup_that_is_in_use_does_not_stop_saving(self):
        folder = self.store.folder / "sicherungen"
        folder.mkdir()
        for day in range(1, 21):
            (folder / f"daten-2020-01-{day:02}.json").write_text("{}")
        self.store.save(0, {})
        with mock.patch.object(store.Path, "unlink", side_effect=PermissionError):
            self.assertEqual(self.store.save(1, {"x": 1}), 2)

    @unittest.skipIf(app.os.name == "nt", "Windows has no such rights")
    def test_data_is_only_for_this_user(self):
        self.store.save(0, {})
        self.store.save(1, {})
        for file in (self.store.file, *(self.store.folder / "sicherungen").iterdir()):
            self.assertEqual(file.stat().st_mode & 0o077, 0, file.name)

    def test_icon_for_the_shortcuts(self):
        with mock.patch.object(app.subprocess, "run") as run:
            for bad in ({}, {"file": "nope.ico"}, {"file": "../web/denker.ico"}, {"file": "app.mjs"}, {"file": None}, []):
                self.assertEqual(self.call("api/icon", bad)[0], 400)
            run.assert_not_called()
            for name in ("icon-linol", "icon-schwarz", "icon-gips", "icon-terrakotta", "denker"):
                self.assertEqual(self.call("api/icon", {"file": f"{name}.ico"})[0], 200)
                self.assertEqual(self.call(f"{name}.ico")[0], 200)
            if app.os.name == "nt":
                self.assertTrue(run.call_args.kwargs["env"]["KNOWWHAT_ICON"].endswith("denker.ico"))

    def test_after_a_crash_an_open_window_can_go_on(self):
        session = self.store.folder / "fenster.url"
        self.assertIsNone(app.old_token(session))
        token = app.secrets.token_urlsafe(24)
        session.write_text(f"http://127.0.0.1:1/{token}/", encoding="utf-8")
        server = app.start(0, self.store, session)
        self.addCleanup(server.server_close)
        self.assertEqual(server.token, token)
        for bad in ("", "http://127.0.0.1:1//", "http://127.0.0.1:1/short/", f"http://evil.com:1/{token}/"):
            session.write_text(bad, encoding="utf-8")
            self.assertIsNone(app.old_token(session))


if __name__ == "__main__":
    unittest.main()
