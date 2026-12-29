import json
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import muse  # noqa: E402
from store import Store  # noqa: E402

TODO = {"werkzeug": "todos_eintragen", "eingaben": {"todos": [{"title": "Üben"}]}}


class MuseTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = Store(tmp.name)
        self.switch(True)
        self.box = muse.Letterbox(self.store)
        self.box.look()

    def switch(self, on):
        self.store.update(lambda d: d.setdefault("settings", {}).update(muse=on))

    def order(self, name, what, old=False):
        file = self.box.orders / name
        file.write_text(what if isinstance(what, str) else json.dumps(what), encoding="utf-8")
        if old:
            os.utime(file, (time.time() - 10,) * 2)
        self.box.look()
        answer = self.box.answers / name
        return json.loads(answer.read_text(encoding="utf-8")) if answer.exists() else None

    def todos(self):
        return [t["title"] for t in self.store.load()["data"].get("todos", [])]

    def test_order_is_done_once_and_shown(self):
        self.assertTrue(self.order("a-1.json", TODO)["ok"])
        self.box.look()
        self.assertEqual(self.todos(), ["Üben"])
        self.assertEqual(list(self.box.orders.iterdir()), [])
        seen = json.loads(self.box.overview.read_text(encoding="utf-8"))
        self.assertEqual([t["title"] for t in seen["todos"]], ["Üben"])
        self.assertIn("todos_eintragen", (self.box.folder / "ANLEITUNG.md").read_text(encoding="utf-8"))

    def test_the_example_of_the_guide_works(self):
        self.assertTrue(self.order("b.json", muse.EXAMPLE)["ok"])

    def test_several_orders(self):
        got = self.order("c.json", [TODO, {"werkzeug": "loeschen", "eingaben": {}}])
        self.assertEqual((got["ok"], [x["ok"] for x in got["ergebnisse"]]), (False, [True, False]))

    def test_bad_orders_are_explained(self):
        for what in ("{", "[1]", "5", '{"werkzeug": 3}', {"werkzeug": "aendern", "eingaben": []}, {"werkzeug": "todos_eintragen", "eingaben": {"todos": []}}):
            self.assertFalse(self.order("d.json", what, old=True)["ok"])
        self.assertEqual(self.todos(), [])
        (self.box.orders / "so nicht!.json").write_text("{}", encoding="utf-8")
        self.box.look()
        self.assertTrue((self.box.answers / "so_nicht_.json").exists())

    def test_half_written_order_waits(self):
        self.assertIsNone(self.order("e.json", "{"))
        self.assertTrue(self.order("e.json", TODO)["ok"])

    def test_switched_off_nothing_is_read_or_shown(self):
        self.switch(False)
        self.assertIsNone(self.order("f.json", TODO))
        self.assertFalse(self.box.overview.exists())
        self.assertEqual(self.todos(), [])
        fresh = tempfile.TemporaryDirectory()
        self.addCleanup(fresh.cleanup)
        other = Store(fresh.name)
        other.update(lambda d: d.update(todos=[]))
        muse.Letterbox(other).look()
        self.assertFalse((other.folder / "Muse").exists())

    def test_order_cut_off_by_a_crash_is_not_repeated(self):
        (self.box.orders / "g.laeuft").write_text(json.dumps(TODO), encoding="utf-8")
        muse.Letterbox(self.store).look()
        self.assertEqual(self.todos(), [])
        self.assertFalse(json.loads((self.box.answers / "g.json").read_text(encoding="utf-8"))["ok"])

    def test_old_answers_go(self):
        for n in range(muse.KEEP_ANSWERS + 5):
            self.box.answer(f"n{n}", {})
        self.assertEqual(len(list(self.box.answers.iterdir())), muse.KEEP_ANSWERS)


if __name__ == "__main__":
    unittest.main()
