import datetime
import io
import json
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import lernplaner_mcp as mcp  # noqa: E402
from store import Store  # noqa: E402


def day(n):
    return (datetime.date.today() + datetime.timedelta(n)).isoformat()


class McpTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = Store(tmp.name)

    def call(self, name, **args):
        return mcp.call_tool(self.store, name, args)

    def data(self):
        return self.store.load()["data"]

    def test_work_mode_is_told_and_checked(self):
        monday = next(day(n) for n in range(1, 8) if (datetime.date.today() + datetime.timedelta(n)).weekday() == 0)
        termine = [{"title": "A", "date": monday, "time": "10:00", "minutes": 30}, {"title": "B", "date": monday, "time": "17:00", "minutes": 30}]
        self.assertNotIn("in_der_arbeitszeit", mcp.make_plan(self.store, termine))
        self.assertFalse(any("arbeit" in t for t in mcp.overview(self.store)["tage"]))
        mcp.update(self.store, lambda d: d.setdefault("settings", {}).update(work=True))
        self.assertEqual(mcp.make_plan(self.store, termine)["in_der_arbeitszeit"], [f"{monday} 10:00"])
        self.assertEqual(sum(t.get("arbeit") == "08:00–16:30" for t in mcp.overview(self.store)["tage"]), 10)

    def test_entries_have_all_fields_the_app_needs(self):
        self.call("todos_eintragen", todos=[{"title": "Mail"}, {"title": "Buch", "due": day(2)}])
        self.call("deadlines_eintragen", deadlines=[{"title": "Mathe", "due": day(5), "effort": 3}])
        self.call("ideen_eintragen", ideen=[{"title": "Podcast"}])
        d = self.data()
        self.assertEqual({**d["todos"][0], "id": ""}, {"id": "", "title": "Mail", "due": "", "done": False})
        self.assertEqual({**d["deadlines"][0], "id": ""},
                         {"id": "", "title": "Mathe", "due": day(5), "effort": 3, "area": "", "note": "", "done": None})
        self.assertEqual({**d["ideas"][0], "id": ""}, {"id": "", "title": "Podcast", "note": "", "plan": "", "done": False})

    def test_plan_belongs_to_deadline_and_reports_full_days(self):
        ident = self.call("deadlines_eintragen", deadlines=[{"title": "Mathe", "due": day(3)}])[0]["id"]
        out = self.call("lernplan_erstellen", deadline_id=ident, termine=[
            {"title": "Kapitel 1", "date": day(1), "minutes": 60}, {"title": "Kapitel 2", "date": day(2), "minutes": 150, "time": "14:00"}])
        self.assertEqual(out["ueber_dem_tageslimit"], [f"{day(2)}: 150 Min."])
        self.assertEqual([b["deadlineId"] for b in self.data()["blocks"]], [ident, ident])
        view = self.call("uebersicht", tage=3)
        self.assertEqual([t["frei"] for t in view["tage"]], [120, 60, 0])

    def test_mistakes_are_refused_and_nothing_is_saved(self):
        good = {"title": "x", "date": day(1), "minutes": 30}
        for name, args in (
            ("lernplan_erstellen", {"termine": [good, {**good, "date": day(-1)}]}),
            ("lernplan_erstellen", {"termine": [good, {**good, "time": "25:00"}]}),
            ("lernplan_erstellen", {"termine": [{**good, "minutes": 1}]}),
            ("lernplan_erstellen", {"termine": [good], "deadline_id": "nix"}),
            ("todos_eintragen", {"todos": [{"title": " "}]}),
            ("todos_eintragen", {"todos": []}),
            ("deadlines_eintragen", {"deadlines": [{"title": "x", "due": "2026-02-30"}]}),
            ("deadlines_eintragen", {"deadlines": [{"title": "x", "due": "20260203"}]}),
            ("aendern", {"art": "todo", "id": "x", "felder": {"minutes": 5}}),
            ("aendern", {"art": "nix", "id": "x", "felder": {"title": "y"}}),
            ("uebersicht", {"tage": True}), ("nix", {}),
        ):
            with self.subTest(name=name, args=args), self.assertRaises(mcp.Bad):
                self.call(name, **args)
        self.assertEqual(self.store.load()["rev"], 0)

    def test_plan_on_the_wall(self):
        idea = self.call("ideen_eintragen", ideen=[{"title": "Podcast"}])[0]["id"]
        first = self.call("plan_zeichnen", idee_id=idea, schritte=[
            {"schluessel": "a", "title": "Thema"}, {"schluessel": "b", "title": "Mikro", "nach": ["a"], "minutes": 30}, {"schluessel": "c", "title": "Gast", "nach": ["a"]}])
        a, b, _ = (s["id"] for s in first["schritte"])
        again = self.call("plan_zeichnen", idee_id=idea, schritte=[{"schluessel": b, "title": "Mikrofon", "done": True}, {"schluessel": "d", "title": "Aufnahme", "nach": [b, "c2"]}, {"schluessel": "c2", "title": "Raum"}])
        self.assertEqual(again["plan_id"], first["plan_id"])
        plan, = self.data()["plans"]
        self.assertEqual((plan["title"], plan["ideaId"], len(plan["notes"]), len(plan["links"])), ("Podcast", idea, 5, 4))
        self.assertEqual({**plan["notes"][1], "id": ""}, {"id": "", "title": "Mikrofon", "note": "", "minutes": 30, "color": "gelb", "done": True})
        self.assertEqual(self.call("uebersicht")["plaene"][0]["schritte"][1]["nach"], [a])
        self.call("plan_zeichnen", idee_id=idea, form="mindmap", schritte=[{"schluessel": a, "title": "Thema"}])
        plan, = self.data()["plans"]
        self.assertEqual((plan["form"], len(plan["notes"])), ("mindmap", 5))
        self.call("plan_zeichnen", idee_id=idea, zettel=[{"text": "Jingle selbst machen", "color": "rosa"}])
        plan, = self.data()["plans"]
        self.assertEqual([(s["text"], s["color"]) for s in plan["stickies"]], [("Jingle selbst machen", "rosa")])
        self.assertEqual(self.call("uebersicht")["plaene"][0]["zettel"], ["Jingle selbst machen"])
        for bad in ({"schritte": [{"schluessel": a, "title": "Thema", "nach": [b]}], "idee_id": idea}, {"schritte": [{"schluessel": "x", "title": "X", "nach": ["y"]}], "titel": "Z"},
                    {"schritte": [{"schluessel": "x", "title": "X"}]}, {"titel": "Leer"}, {"schritte": [{"schluessel": "x", "title": "X"}] * 2, "titel": "Z"}):
            with self.subTest(bad=bad), self.assertRaises(mcp.Bad):
                self.call("plan_zeichnen", **bad)
        self.assertEqual(self.data()["plans"], [plan])

    def test_change(self):
        d = self.call("deadlines_eintragen", deadlines=[{"title": "Mathe", "due": day(3)}])[0]["id"]
        i = self.call("ideen_eintragen", ideen=[{"title": "Podcast"}])[0]["id"]
        self.call("aendern", art="deadline", id=d, felder={"done": True})
        self.call("aendern", art="idee", id=i, felder={"plan": "1. Mikro"})
        self.assertEqual(self.data()["deadlines"][0]["done"], day(0))
        self.assertEqual(self.data()["ideas"][0]["plan"], "1. Mikro")
        with self.assertRaises(mcp.Bad):
            self.call("aendern", art="deadline", id=d, felder={"due": ""})

    def wall(self, **args):
        """A new plan with two steps: its ID and the IDs of the steps."""
        out = self.call("plan_zeichnen", schritte=[{"schluessel": "a", "title": "Thema"}, {"schluessel": "b", "title": "Mikro"}], **args)
        return out["plan_id"], *(s["id"] for s in out["schritte"])

    def links(self, listname):
        return [{k: x[k] for k in ("planId", "stepId", "ideaId") if k in x} for x in self.data()[listname]]

    def test_entries_are_linked(self):
        idea, lone = (x["id"] for x in self.call("ideen_eintragen", ideen=[{"title": "Podcast"}, {"title": "Blog"}]))
        plan, a, _ = self.wall(idee_id=idea)
        free, c, _ = self.wall(titel="Umzug")
        both = {"planId": plan, "ideaId": idea}
        for name, listname, key, entry in (("todos_eintragen", "todos", "todos", {"title": "x"}),
                                           ("deadlines_eintragen", "deadlines", "deadlines", {"title": "x", "due": day(3)}),
                                           ("lernplan_erstellen", "blocks", "termine", {"title": "x", "date": day(1), "minutes": 10})):
            with self.subTest(name=name):
                step = {**entry, "schritt_id": a}
                self.call(name, plan_id=plan, **{key: [entry, step]})
                for args in ({"idee_id": idea}, {"idee_id": lone}, {"plan_id": free}, {"plan_id": free, "idee_id": lone}, {}):
                    self.call(name, **args, **{key: [entry]})
                self.call(name, **{key: [step]})
                self.assertEqual(self.links(listname), [both, {**both, "stepId": a}, both, {"ideaId": lone}, {"planId": free},
                                                        {"planId": free, "ideaId": lone}, {}, {**both, "stepId": a}])
                self.assertFalse(any("schritt_id" in x for x in self.data()[listname]))
                rev = self.store.load()["rev"]
                for bad in ({"plan_id": "nix"}, {"idee_id": "nix"}, {"plan_id": plan, "idee_id": lone}):
                    with self.assertRaises(mcp.Bad):
                        self.call(name, **bad, **{key: [entry]})
                for bad in ("nix", c):
                    with self.assertRaises(mcp.Bad):
                        self.call(name, plan_id=plan, **{key: [entry, {**entry, "schritt_id": bad}]})
                self.assertEqual(self.store.load()["rev"], rev)
        view = self.call("uebersicht")
        for name in ("todos", "deadlines", "lerntermine"):
            self.assertEqual([(x.get("planId"), x.get("stepId")) for x in view[name][:2]], [(plan, None), (plan, a)])
            self.assertNotIn("planId", view[name][6])

    def test_sessions_inherit_links_of_the_deadline(self):
        idea = self.call("ideen_eintragen", ideen=[{"title": "Podcast"}])[0]["id"]
        plan, a, _ = self.wall(idee_id=idea)
        other, c, _ = self.wall(titel="Umzug")
        due = self.call("deadlines_eintragen", deadlines=[{"title": "x", "due": day(3), "schritt_id": a}])[0]["id"]
        entry = {"title": "x", "date": day(1), "minutes": 10}
        self.call("lernplan_erstellen", deadline_id=due, termine=[entry, {**entry, "schritt_id": c}])
        self.call("lernplan_erstellen", deadline_id=due, plan_id=other, termine=[entry])
        self.assertEqual(self.links("blocks"), [{"planId": plan, "ideaId": idea}, {"planId": other, "stepId": c}, {"planId": other}])

    def test_new_plan_takes_over_entries_of_its_idea(self):
        idea, lone = (x["id"] for x in self.call("ideen_eintragen", ideen=[{"title": "Podcast"}, {"title": "Blog"}]))
        old, *_ = self.wall(titel="Alt")
        self.call("todos_eintragen", idee_id=idea, todos=[{"title": "x"}])
        self.call("todos_eintragen", idee_id=idea, plan_id=old, todos=[{"title": "x"}])
        self.call("todos_eintragen", idee_id=lone, todos=[{"title": "x"}])
        self.call("todos_eintragen", todos=[{"title": "x"}])
        self.call("deadlines_eintragen", idee_id=idea, deadlines=[{"title": "x", "due": day(3)}])
        self.call("lernplan_erstellen", idee_id=idea, termine=[{"title": "x", "date": day(1), "minutes": 10}])
        self.wall(titel="Ohne Idee")
        self.assertEqual(self.links("todos")[3], {})
        plan, *_ = self.wall(idee_id=idea)
        both = {"planId": plan, "ideaId": idea}
        self.assertEqual(self.links("todos"), [both, {"planId": old, "ideaId": idea}, {"ideaId": lone}, {}])
        self.assertEqual((self.links("deadlines"), self.links("blocks")), ([both], [both]))

    def test_change_of_plan(self):
        idea = self.call("ideen_eintragen", ideen=[{"title": "Podcast"}])[0]["id"]
        plan, a, _ = self.wall(idee_id=idea)
        other, *_ = self.wall(titel="Umzug")
        self.call("todos_eintragen", todos=[{"title": "x", "schritt_id": a}])
        self.call("deadlines_eintragen", deadlines=[{"title": "x", "due": day(3), "schritt_id": a}])
        self.call("lernplan_erstellen", termine=[{"title": "x", "date": day(1), "minutes": 10, "schritt_id": a}])
        for art, listname in (("todo", "todos"), ("deadline", "deadlines"), ("lerntermin", "blocks")):
            with self.subTest(art=art):
                ident = self.data()[listname][0]["id"]
                with self.assertRaises(mcp.Bad):
                    self.call("aendern", art=art, id=ident, felder={"planId": "nix"})
                for target, want in ((plan, {"planId": plan, "stepId": a, "ideaId": idea}), (other, {"planId": other}),
                                     (plan, {"planId": plan, "ideaId": idea}), ("", {}), ("", {})):
                    self.call("aendern", art=art, id=ident, felder={"planId": target})
                    self.assertEqual(self.links(listname), [want])
        with self.assertRaises(mcp.Bad):
            self.call("aendern", art="idee", id=idea, felder={"planId": plan})

    def test_step_is_done_when_all_its_entries_are(self):
        _, a, _ = self.wall(titel="Podcast")
        self.call("todos_eintragen", todos=[{"title": "x", "schritt_id": a}, {"title": "ohne Schritt"}])
        self.call("deadlines_eintragen", deadlines=[{"title": "x", "due": day(3), "schritt_id": a}])
        self.call("lernplan_erstellen", termine=[{"title": "x", "date": day(1), "minutes": 10, "schritt_id": a}])
        for art, listname, done, want in (("todo", "todos", True, False), ("deadline", "deadlines", True, False), ("lerntermin", "blocks", True, True),
                                          ("deadline", "deadlines", False, False), ("deadline", "deadlines", True, True)):
            self.call("aendern", art=art, id=self.data()[listname][0]["id"], felder={"done": done})
            self.assertEqual([n["done"] for n in self.data()["plans"][0]["notes"]], [want, False])

    def test_many_writers_lose_nothing(self):
        def work():
            other = Store(self.store.folder)  # like a second program
            for _ in range(5):
                mcp.add_todos(other, [{"title": "x"}])
        threads = [threading.Thread(target=work) for _ in range(3)]
        [t.start() for t in threads]
        [t.join() for t in threads]
        self.assertEqual(len(self.data()["todos"]), 15)

    def test_real_process(self):
        lines = [
            {"id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}},
            {"method": "notifications/initialized"},
            {"id": 2, "method": "tools/list"},
            {"id": 3, "method": "tools/call", "params": {"name": "todos_eintragen", "arguments": {"todos": [{"title": "Übung ✓"}]}}},
            {"id": 4, "method": "tools/call", "params": {"name": "todos_eintragen", "arguments": {}}},
            {"id": 5, "method": "nix"},
        ]
        text = "".join(json.dumps({"jsonrpc": "2.0", **m}, ensure_ascii=False) + "\n" for m in lines) + "kaputt\n"
        run = subprocess.run([sys.executable, str(ROOT / "lernplaner_mcp.py"), "--data", str(self.store.folder)],
                             input=text.encode(), capture_output=True, timeout=30)
        out = [json.loads(x) for x in run.stdout.decode("utf-8").splitlines()]
        self.assertEqual([m["id"] for m in out], [1, 2, 3, 4, 5, None], run.stderr)
        self.assertEqual(out[0]["result"]["protocolVersion"], "2025-06-18")
        self.assertEqual(len(out[1]["result"]["tools"]), len(mcp.TOOLS))
        self.assertEqual([out[2]["result"]["isError"], out[3]["result"]["isError"]], [False, True])
        self.assertEqual(self.data()["todos"][0]["title"], "Übung ✓")

    def test_broken_input_does_not_end_the_connection(self):
        ping = b'{"id":%d,"method":"ping"}\n'
        text = (b"\xff\n" + ping % 1 + b"[" * 200_000 + b"\n" + b'{"id":"\\ud83d","method":"ping"}\n' + b'{"id":2,"method":"ping","params":[]}\n'
                + b'{"id":3,"method":"tools/call","params":{"name":5}}\n' + b'[{"id":4,"method":"ping"},{"method":"x"},{"id":5,"method":"ping"}]\n' + ping % 6)
        run = subprocess.run([sys.executable, str(ROOT / "lernplaner_mcp.py"), "--data", str(self.store.folder)], input=text, capture_output=True, timeout=30)
        out = [json.loads(x) for x in run.stdout.decode("utf-8").splitlines()]
        self.assertEqual([[x["id"] for x in m] if isinstance(m, list) else m["error"]["code"] if "error" in m else m["id"] for m in out],
                         [-32700, 1, -32700, "\ud83d", -32602, -32602, [4, 5], 6], run.stderr)

    def test_plan_and_idea_must_fit(self):
        plan, _, _ = self.wall(titel="A")
        idea, other = [x["id"] for x in self.call("ideen_eintragen", ideen=[{"title": "I"}, {"title": "J"}])]
        more = {"zettel": [{"text": "x"}]}
        with self.assertRaises(mcp.Bad):
            self.call("plan_zeichnen", plan_id=plan, idee_id="nix", **more)
        self.call("plan_zeichnen", plan_id=plan, idee_id=idea, **more)
        self.assertEqual(self.data()["plans"][0]["ideaId"], idea)
        with self.assertRaises(mcp.Bad):
            self.call("plan_zeichnen", plan_id=plan, idee_id=other, **more)
        with self.assertRaises(mcp.Bad):
            self.call("plan_zeichnen", plan_id=plan, zettel=[{"text": "  "}])

    def test_entries_follow_their_step(self):
        plan, a, _ = self.wall(titel="A")
        self.call("todos_eintragen", todos=[{"title": "x", "schritt_id": a}])
        self.call("deadlines_eintragen", deadlines=[{"title": "x", "due": day(3), "schritt_id": a}])
        for done, want in ((True, [True, day(0)]), (False, [False, None])):
            self.call("plan_zeichnen", plan_id=plan, schritte=[{"schluessel": a, "title": "a", "done": done}])
            self.assertEqual([self.data()["todos"][0]["done"], self.data()["deadlines"][0]["done"]], want)

    def test_odd_dates_and_times_are_refused(self):
        for item in ({"date": "9999-12-31"}, {"time": "1٢:3٠"}):
            with self.assertRaises(mcp.Bad):
                self.call("lernplan_erstellen", termine=[{"title": "x", "date": day(1), "minutes": 30, **item}])

    def test_damaged_file_is_reported(self):
        self.store.file.write_text("{kaputt", encoding="utf-8")
        out = io.StringIO()
        mcp.serve(self.store, ['{"id":1,"method":"tools/call","params":{"name":"uebersicht"}}'], out)
        self.assertTrue(json.loads(out.getvalue())["result"]["isError"])


    def test_a_finished_deadline_keeps_its_day(self):
        ident = self.call("deadlines_eintragen", deadlines=[{"title": "Mathe", "due": day(3)}])[0]["id"]
        self.store.update(lambda d: d["deadlines"][0].update(done="2026-01-02"))
        self.call("aendern", art="deadline", id=ident, felder={"done": True})
        self.assertEqual(self.data()["deadlines"][0]["done"], "2026-01-02")
        self.call("aendern", art="deadline", id=ident, felder={"done": False})
        self.assertIsNone(self.data()["deadlines"][0]["done"])

    def test_ticking_a_step_leaves_finished_deadlines_alone(self):
        self.store.save(0, {"plans": [{"id": "p", "title": "P", "notes": [{"id": "s", "title": "S", "done": False}], "links": []}],
                            "deadlines": [{"id": "a", "title": "A", "due": day(1), "stepId": "s", "done": "2026-01-02"}, {"id": "b", "title": "B", "due": day(1), "stepId": "s", "done": None}]})
        self.call("plan_zeichnen", plan_id="p", schritte=[{"schluessel": "s", "title": "S", "done": True}])
        self.assertEqual([x["done"] for x in self.data()["deadlines"]], ["2026-01-02", day(0)])

    def test_gaps_in_the_file_are_filled_in(self):
        self.store.save(0, {"blocks": [{"id": "b", "title": "x", "date": day(0)}], "plans": [{"id": "p", "title": "P"}], "events": [{"title": "e"}]})
        self.assertEqual(self.call("uebersicht")["plaene"][0]["schritte"], [])
        self.call("lernplan_erstellen", termine=[{"title": "x", "date": day(1), "minutes": 30}])


if __name__ == "__main__":
    unittest.main()
