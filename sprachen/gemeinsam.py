"""Was jeder Kurs braucht: Quellen laden, Sätze von Tatoeba, Lektionen, Themen und die fertige Datei."""
import bz2
import json
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"
PER_LESSON, SENTENCES = 15, 4


def load(url, file):
    """Download once. A broken download leaves no half file behind."""
    file.parent.mkdir(parents=True, exist_ok=True)
    if not file.exists():
        part = file.with_name(file.name + ".teil")
        with urllib.request.urlopen(url, timeout=60) as res, open(part, "wb") as out:
            while block := res.read(1 << 20):
                out.write(block)
        part.replace(file)
    return file


def rows(file):
    """Lines of a text file as fields; empty lines and lines with # are left out."""
    return [[x.strip() for x in l.split("|")] for l in file.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]


def tatoeba(lang, folder, keep):
    """Sentences with a German and an English translation: (number, text, German, English), and who wrote what."""
    base = "https://downloads.tatoeba.org/exports/per_language"

    def table(name, code):
        with bz2.open(load(f"{base}/{code}/{name}.tsv.bz2", folder / f"tatoeba_{name}.tsv.bz2"), "rt", encoding="utf-8") as f:
            yield from (l.rstrip("\n").split("\t") for l in f)
    names = {}

    def sentences(code, wanted):
        out = {}
        for sid, _, text, name, *_ in table(f"{code}_sentences_detailed", code):
            if wanted(sid, text):
                out[sid], names[sid] = text, name if name != "\\N" else "(ohne Autor)"
        return out
    own = sentences(lang, lambda _, text: keep(text))
    links = {}
    for code in ("deu", "eng"):
        links[code] = defaultdict(list)
        for a, b, *_ in table(f"{lang}-{code}_links", lang):
            if a in own:
                links[code][a].append(b)
    both = [a for a in own if a in links["deu"] and a in links["eng"]]
    texts = {}
    for code, d in links.items():
        need = {b for a in both for b in d[a]}
        texts[code] = sentences(code, lambda sid, _, need=need: sid in need)
    found, credit = [], {}
    for a in both:
        de, en = ([b for b in links[code][a] if b in texts[code]] for code in ("deu", "eng"))
        if de and en:
            de, en = min(de, key=lambda b: (len(texts["deu"][b]), int(b))), min(en, key=lambda b: (len(texts["eng"][b]), int(b)))
            found.append((int(a), own[a], texts["deu"][de], texts["eng"][en]))
            credit[int(a)] = [a, names[a], de, names[de], en, names[en]]
    return found, credit


def cuts(core, whole):
    """Lessons as (from, to): the core words first, then the extra ones. No lesson is tiny."""
    out = []
    for start, end in ((0, core), (core, whole)):
        part = [(i, min(i + PER_LESSON, end)) for i in range(start, end, PER_LESSON)]
        if len(part) > 1 and part[-1][1] - part[-1][0] < 8:
            part[-2:] = [(part[-2][0], part[-1][1])]
        out.append(part)
    return out[0] + out[1], len(out[0])


def choose(candidates, lesson_of, lessons, length):
    """A few sentences per lesson. candidates: (course words in it, row). New words nobody has seen in a sentence come first."""
    by_lesson, used, out = defaultdict(list), Counter(), [[] for _ in range(lessons)]
    for words, row in candidates:
        by_lesson[max(lesson_of[w] for w in words)].append((words, row))
    for n in range(lessons):
        left = by_lesson[n]
        while left and len(out[n]) < SENTENCES:
            best = max(left, key=lambda c: (sum(1 / (1 + 3 * used[w]) for w in set(c[0]) if lesson_of[w] == n), -abs(len(c[1][0]) - length)))
            left.remove(best)
            used.update(set(best[0]))
            out[n].append(best[1])
    return out


def topics(file, words):
    """themen.txt: German|English|Spanish|word; word; … Every word belongs to exactly one topic."""
    at, seen, out = {w: i for i, w in enumerate(words)}, Counter(), []
    for de, en, es, listed in rows(file):
        listed = [w.strip() for w in listed.split(";") if w.strip()]
        seen.update(listed)
        out.append([de, en, es, [at[w] for w in listed if w in at]])
    problems = {"ohne Thema": sorted(set(at) - set(seen)), "unbekannt": sorted(set(seen) - set(at)), "doppelt": sorted(w for w in seen if seen[w] > 1)}
    assert not any(problems.values()), problems
    return out


def write(folder, course, credit):
    target = WEB / f"kurs-{course['id']}.json"
    target.write_text(json.dumps(course, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    table = [["satz", "autor", "deutsch", "autor_deutsch", "englisch", "autor_englisch"], *(credit[s[4]] for l in course["lektionen"] for s in l["saetze"])]
    (folder / "tatoeba-autoren.tsv").write_text("".join("\t".join(r) + "\n" for r in table), encoding="utf-8", newline="\n")
    print(len(course["woerter"]), "Wörter,", len(course["lektionen"]), "Lektionen,", len(table) - 1, "Sätze,", target.stat().st_size // 1024, "KB")
    print("Lektionen ohne Satz:", [i + 1 for i, l in enumerate(course["lektionen"]) if not l["saetze"]])
