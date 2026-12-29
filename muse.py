"""A letterbox folder for Meta's Muse, which may read and write files on this PC but cannot start programs or reach the app.

The app puts an overview into the folder, Muse writes orders as JSON files, the app carries them out and answers.
Only runs while the app is open and switched on in the settings. It offers the same tools as the MCP server, so it never deletes an entry.
"""
import contextlib
import datetime
import json
import os
import re
import time

import lernplaner_mcp as agent
from store import replace

NAME = "Muse"
MAX_ORDER = 1_000_000
KEEP_ANSWERS = 50
EXAMPLE = {"werkzeug": "todos_eintragen", "eingaben": {"todos": [{"title": "Fahrrad reparieren", "due": "2027-01-15"}]}}


def guide(folder):
    tools = "\n\n".join(f"### {name}\n\n{desc}\n\n```json\n{json.dumps(schema, ensure_ascii=False)}\n```" for name, (_, _, desc, schema) in agent.TOOLS.items())
    return f"""# Know What für Muse

{agent.INSTRUCTIONS}

## So arbeitest du mit der App

Alles läuft über Dateien in diesem Ordner: `{folder}`

1. Lies `uebersicht.json`. Das ist die Übersicht für die nächsten 14 Tage mit allen IDs. Die App hält sie aktuell, `stand` sagt, von wann sie ist.
2. Schreib einen Auftrag als neue Datei nach `auftraege`, zum Beispiel `auftraege/todo-1.json`. Nimm jedes Mal einen neuen Namen, nur aus Buchstaben, Ziffern, `-` und `_`:

```json
{json.dumps(EXAMPLE, ensure_ascii=False)}
```

   Mehrere Aufträge auf einmal gehen als Liste `[{{…}}, {{…}}]`. Sie werden der Reihe nach ausgeführt.
3. Nach wenigen Sekunden liegt die Antwort unter demselben Namen in `antworten`, zum Beispiel `antworten/todo-1.json`. `ok` sagt, ob es geklappt hat, sonst steht der Grund in `fehler`.
4. Sag dem Nutzer erst, dass etwas eingetragen ist, wenn die Antwort `ok: true` enthält.

Kommt nach 20 Sekunden keine Antwort, ist Know What geschlossen. Bitte den Nutzer, die App zu öffnen. Der Auftrag bleibt liegen und wird dann ausgeführt, schreib ihn nicht noch einmal.
Ändere keine anderen Dateien im Ordner `Lernplaner`, sonst gehen Daten verloren. Löschen kannst du Einträge nicht, das macht der Nutzer in der App.

## Werkzeuge

{tools}
"""


def write(file, text):
    tmp = file.with_name(file.name + ".tmp")
    tmp.write_text(text, encoding="utf-8", errors="backslashreplace")
    replace(tmp, file)


def carry_out(store, order):
    if not isinstance(order, dict) or not isinstance(order.get("werkzeug"), str) or not isinstance(order.get("eingaben", {}), dict):
        return {"ok": False, "fehler": "Ein Auftrag braucht „werkzeug“ und „eingaben“, siehe ANLEITUNG.md."}
    try:
        return {"ok": True, "ergebnis": agent.call_tool(store, order["werkzeug"], order.get("eingaben", {}))}
    except agent.Bad as exc:
        return {"ok": False, "fehler": str(exc)}
    except Exception as exc:  # one bad order must not stop the letterbox
        return {"ok": False, "fehler": f"{type(exc).__name__}: {exc}"}


class Letterbox:
    def __init__(self, store):
        self.store, self.folder = store, store.folder / NAME
        self.orders, self.answers, self.overview = self.folder / "auftraege", self.folder / "antworten", self.folder / "uebersicht.json"
        self.seen = self.shown = None
        self.on = False

    def look(self):
        """One round: is it switched on, are there orders, is the overview still true?"""
        found = self.store.file.stat()
        state = (found.st_mtime_ns, found.st_size)
        if state != self.seen:
            data = self.store.load()["data"] or {}
            on = (data.get("settings") or {}).get("muse") is True
            if on and not self.on:
                self.open()
            elif not on:
                self.overview.unlink(missing_ok=True)  # what is in it is private
            self.on, self.seen = on, state
        if not self.on:
            return
        for file in sorted(self.orders.glob("*.json")):
            self.take(file)
        now = (self.store.file.stat().st_mtime_ns, datetime.date.today())
        if now != self.shown or not self.overview.exists():
            write(self.overview, json.dumps({"stand": f"{datetime.datetime.now():%Y-%m-%d %H:%M}", **agent.overview(self.store)}, ensure_ascii=False, indent=1))
            self.shown = now

    def open(self):
        for folder in (self.folder, self.orders, self.answers):
            folder.mkdir(mode=0o700, exist_ok=True)
        write(self.folder / "ANLEITUNG.md", guide(self.folder))
        for file in self.orders.glob("*.laeuft"):  # the app ended in the middle of it
            self.answer(file.stem, {"ok": False, "fehler": "Know What wurde dabei beendet. Sieh in uebersicht.json nach, was schon eingetragen ist."})
            file.unlink(missing_ok=True)

    def take(self, file):
        if file.is_symlink() or not file.is_file():
            return
        name, info = file.stem, file.stat()
        if not re.fullmatch(r"[\w-]{1,80}", name) or info.st_size > MAX_ORDER:
            order, bad = None, "Der Dateiname darf nur Buchstaben, Ziffern, - und _ haben, die Datei höchstens 1 MB."
        else:
            try:
                order, bad = json.loads(file.read_text(encoding="utf-8-sig")), None
            except (ValueError, RecursionError) as exc:
                if time.time() - info.st_mtime < 3:  # it may still be written
                    return
                order, bad = None, f"Das ist kein gültiges JSON: {exc}"
        running = file.with_suffix(".laeuft")
        replace(file, running)  # first out of the way, so that nothing is ever done twice
        if bad:
            result = {"ok": False, "fehler": bad}
        elif isinstance(order, list):
            done = [carry_out(self.store, x) for x in order[:100]]
            result = {"ok": len(order) <= 100 and all(x["ok"] for x in done), "ergebnisse": done, **({"fehler": "Höchstens 100 Aufträge auf einmal, der Rest wurde nicht ausgeführt."} if len(order) > 100 else {})}
        else:
            result = carry_out(self.store, order)
        self.answer(name, result)
        running.unlink(missing_ok=True)

    def answer(self, name, result):
        safe = re.sub(r"[^\w-]", "_", name)[:80]
        write(self.answers / f"{safe}.json", json.dumps(result, ensure_ascii=False, indent=1))
        for old in sorted(self.answers.glob("*.json"), key=lambda p: p.stat().st_mtime_ns)[:-KEEP_ANSWERS]:
            old.unlink(missing_ok=True)

    def run(self):
        while True:
            with contextlib.suppress(OSError, ValueError):  # a file is blocked or damaged for a moment: next round
                self.look()
            time.sleep(1)


def place(store):
    """The folder as Muse understands it: ~ is the user's profile folder."""
    folder, home = str(store.folder.resolve() / NAME), str(os.path.expanduser("~"))
    return "~" + folder[len(home):] if folder.lower().startswith(home.lower() + os.sep) else folder
