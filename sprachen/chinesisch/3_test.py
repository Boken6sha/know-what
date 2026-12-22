"""Schritt 3: Ist die Liste wirklich ein Grundwortschatz oder Zufall?

Geprüft wird an Online-Texten, die in Schritt 1 nie vorkamen. Ergebnis: TEST.md.
"""
import csv
import gzip
import html
import importlib
import io
import json
import random
import statistics as st
import zipfile
from collections import Counter
from pathlib import Path

import jieba

HERE = Path(__file__).resolve().parent
T = HERE / "quellen/test"
one, two = importlib.import_module("1_zaehlen"), importlib.import_module("2_rangliste")
rng = random.Random(1)
DRAWS = 5000
SAME = "Alltags-Chats (LCCC, zurückgelegter Teil)"


def reviews(text, column="review"):
    return [r[column] for r in csv.DictReader(io.StringIO(text)) if r.get(column)]


def texts():
    # Same kind of source as in step 1, but a separate part that was never counted
    with gzip.open(T / "lccc_test.jsonl.gz", "rt", encoding="utf-8") as f:
        yield SAME, [" ".join(json.loads(line)).replace(" ", "") for line in f]
    with zipfile.ZipFile(T / "crosswoz.zip") as z:
        talks = json.loads(z.read(z.namelist()[0]))
    yield "Gespräche (CrossWOZ)", [" ".join(m["content"] for m in d["messages"]) for d in talks.values()]
    seen = {}
    for f in T.glob("v2ex_*.json"):
        data = json.loads(f.read_text(encoding="utf-8"))
        for t in data if isinstance(data, list) else []:
            seen[t["id"]] = html.unescape(t["title"] + " " + t.get("content", ""))
    yield "Forenbeiträge (V2EX)", list(seen.values())
    yield "Hotelbewertungen", reviews((T / "hotel.csv").read_text(encoding="utf-8"))
    yield "Lieferdienst-Bewertungen", reviews((T / "lieferdienst.csv").read_text(encoding="utf-8"))
    with zipfile.ZipFile(T / "einkauf.zip") as z:
        yield "Einkaufsbewertungen", reviews(z.read(z.namelist()[0]).decode("utf-8"))


def tokens(text):
    return [p for part in one.HAN.findall(text) for w in jieba.lcut(part, HMM=False) for p in two.parts(w)]


def cover(counter, words):
    return sum(counter[w] for w in words) / counter.total()


def bootstrap(docs, words):
    """95 % interval; whole texts are drawn, because words within one text depend on each other."""
    pairs = [(sum(w in words for w in d), len(d)) for d in docs]
    vals = []
    for _ in range(1000):
        s = rng.choices(pairs, k=len(pairs))
        vals.append(sum(a for a, _ in s) / sum(b for _, b in s))
    vals.sort()
    return vals[25], vals[974]


def spearman(xs, ys):
    def ranks(v):
        order, out, i = sorted(range(len(v)), key=v.__getitem__), [0] * len(v), 0
        while i < len(v):
            j = i
            while j < len(v) and v[order[j]] == v[order[i]]:
                j += 1
            for k in order[i:j]:
                out[k] = (i + j - 1) / 2
            i = j
        return out
    return st.correlation(ranks(xs), ranks(ys))


def main():
    one.setup()
    core = [l.split("|")[0] for l in (HERE / "bedeutungen.txt").read_text(encoding="utf-8").splitlines()]
    rows = [l.split("\t") for l in (HERE / "rangliste.tsv").read_text(encoding="utf-8").splitlines()][1:]
    ranked, place = [r[1] for r in rows], {r[1]: int(r[0]) for r in rows}
    listed, n = set(core), len(core)
    train = Counter()
    for d in json.loads((HERE / "quellen/zaehlung.json").read_text(encoding="utf-8")).values():
        train.update({w: c for w, c in d["1"].items() if w in two.words})
    pool = [w for w, c in train.items() if c >= 20]
    hsk = {}
    for e in json.loads((T / "hsk.json").read_text(encoding="utf-8")):
        for lv in e["level"]:
            if lv.startswith("old-"):
                hsk[e["simplified"]] = min(int(lv[4:]), hsk.get(e["simplified"], 9))
    hsk4 = {w for w, lv in hsk.items() if lv <= 4}

    data = []
    for name, raw in texts():
        rng.shuffle(raw)
        docs = [d for d in map(tokens, raw[:4000]) if d]
        data.append((name, docs, Counter(w for d in docs for w in d)))
    every = Counter()
    for name, _, c in data:  # each source counts the same
        if name == SAME:
            continue
        every.update({w: k / c.total() for w, k in c.items()})

    out = ["# Ist das wirklich ein Grundwortschatz?", "",
           f"Geprüft wurden die {n} Wörter aus `bedeutungen.txt` an Online-Texten, die beim Zählen nicht dabei waren.",
           "Die Alltags-Chats stammen aus derselben Sammlung wie ein Teil der Zählung, aber aus einem Teil, der nie benutzt wurde. Sie stehen deshalb getrennt und zählen in der Statistik unten nicht mit.",
           "Abdeckung heißt: So viel Prozent aller Wörter im Text stehen in der Liste.", "",
           "| Testtexte | Texte | Wörter | Abdeckung (95-%-Bereich) | Zufall aus allen Wörtern | Zufall aus den 4.000 häufigsten | Bestmöglich |",
           "|---|--:|--:|--:|--:|--:|--:|"]
    worst = 0
    for name, docs, c in data + [("Die fünf fremden Quellen, gleich gewichtet", None, every)]:
        mine = cover(c, listed)
        easy = [cover(c, rng.sample(pool, n)) for _ in range(DRAWS)]
        hard = [cover(c, rng.sample(ranked, n)) for _ in range(DRAWS)]
        worst = max(worst, sum(x >= mine for x in easy + hard))
        best = sum(k for _, k in c.most_common(n)) / c.total()
        ci = "" if docs is None else " ({:.1f}–{:.1f})".format(*(100 * x for x in bootstrap(docs, listed)))
        size = ("", "") if docs is None else (f"{len(docs):,}", f"{c.total():,}")
        out.append(f"| {name} | {size[0]} | {size[1]} | **{mine:.1%}**{ci} | {st.mean(easy):.1%} (höchstens {max(easy):.1%}) | {st.mean(hard):.1%} (höchstens {max(hard):.1%}) | {best:.1%} |")
    seen = [w for w in ranked if every[w]]
    rho = spearman([-place[w] for w in seen], [every[w] for w in seen])
    rank_in = [w for w in core if every[w]]
    rho_in = spearman([-place.get(w, 4001) for w in rank_in], [every[w] for w in rank_in])
    a, b = sorted(every[w] for w in core), sorted(every[w] for w in ranked if w not in listed)
    import bisect
    auc = sum(bisect.bisect_left(b, x) + (bisect.bisect_right(b, x) - bisect.bisect_left(b, x)) / 2 for x in a) / len(a) / len(b)
    missing = [w for w in core if not every[w]]
    gaps = [w for w, _ in every.most_common(4000) if w not in listed][:40]
    p = (worst + 1) / (DRAWS + 1)
    out += ["", "## Statistik", "",
            f"- Zufallstest: {DRAWS:,} zufällige Listen gleicher Größe je Textsorte und Vergleich. So gut wie diese Liste waren davon höchstens {worst}. p ≤ {p:.4f}.",
            f"- Ein Wort aus der Liste ist in den Testtexten in {auc:.0%} der Fälle häufiger als ein nicht gewähltes Wort aus den 4.000 häufigsten (50 % wäre Zufall).",
            f"- Die Reihenfolge stimmt mit den Testtexten überein: Spearman {rho:.2f} über die 4.000 häufigsten, {rho_in:.2f} innerhalb der Liste (0 wäre Zufall, 1 perfekt).",
            f"- {n - len(missing)} von {n} Wörtern kommen in den Testtexten vor.",
            "", "## Vergleich mit der offiziellen Prüfung HSK", "",
            f"- HSK 1–4 (alt, {len(hsk4)} Wörter) deckt {cover(every, hsk4):.1%} ab, die ersten {len(hsk4)} Wörter dieser Liste {cover(every, sorted(core, key=lambda w: place.get(w, 9999))[:len(hsk4)]):.1%}.",
            f"- {len(listed & hsk4)} Wörter stehen in beiden Listen.",
            "", "## Wie viel bringt wie viel?", "", "| Wörter gelernt | Abdeckung |", "|--:|--:|"]
    order = sorted(core, key=lambda w: place.get(w, 9999))
    for k in (100, 300, 500, 800, 1000, n):
        out.append(f"| {k} | {cover(every, order[:k]):.1%} |")
    out += ["", "## Was heißt das?", "",
            "- Die Liste ist kein Zufall. Der Zufallstest allein wäre aber leicht zu bestehen, deshalb zählen vor allem der Vergleich mit den 4.000 häufigsten Wörtern, mit HSK und die Reihenfolge.",
            "- Die Abdeckung zählt Wörter, nicht verstandene Sätze. Bei rund 70 % fehlt in fast jedem längeren Satz noch etwas. Zum Unterhalten reicht das nur, wenn der andere mithilft.",
            "- Bewertungen und Reisegespräche benutzen eigene Wörter (Hotel, Preis, Lieferung). Einige davon stehen im Extra-Paket `alltag_extra.txt`. Das wurde zum Teil nach diesem Test ergänzt und ist darum nicht mitgetestet.",
            "- Namen, einzelne Silben aus Namen und Schimpfwörter fehlen absichtlich. Das kostet etwas Abdeckung."]
    out += ["", "## Was fehlt", "", "Häufigste Wörter der Testtexte, die nicht in der Liste sind: " + "、".join(gaps) + ".", "",
            "Nicht in den Testtexten gefunden: " + ("、".join(missing) or "keins") + ".", ""]
    (HERE / "TEST.md").write_text("\n".join(out), encoding="utf-8", newline="\n")
    print("\n".join(out))


if __name__ == "__main__":
    main()
