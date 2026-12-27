"""Schritt 3: Ist die Liste wirklich ein Grundwortschatz oder Zufall?

Geprüft wird an Texten, die in Schritt 1 nie vorkamen. Ergebnis: TEST.md.
"""
import bisect
import bz2
import html
import json
import random
import re
import statistics as st
import tarfile
from collections import Counter

import lesen
from gemeinsam import load

HERE, one = lesen.HERE, lesen.one
T = HERE / "quellen/test"
rng = random.Random(1)
DRAWS = 5000
SAME = ("Filme (OpenSubtitles, zurückgelegter Teil)", "Chats (RealPersonaChat, zurückgelegter Teil)")
MASSIVE = "https://amazon-massive-nlu-dataset.s3.amazonaws.com/amazon-massive-dataset-1.1.tar.gz"
TRAVEL = "https://dumps.wikimedia.org/jawikivoyage/latest/jawikivoyage-latest-pages-articles.xml.bz2"
TREES = "https://raw.githubusercontent.com/UniversalDependencies/UD_Japanese-GSD/master/ja_gsd-ud-{}.conllu"


def wiki():
    """Whole paragraphs of travel articles without the markup."""
    text = bz2.open(load(TRAVEL, T / "wikivoyage.xml.bz2"), "rt", encoding="utf-8").read()
    for page in re.findall(r"<ns>0</ns>.*?<text[^>]*>(.*?)</text>", text, re.S):
        page = html.unescape(page)
        for _ in range(3):
            page = re.sub(r"\{\{[^{}]*\}\}|<ref.*?</ref>|<[^>]*>", "", page, flags=re.S)
        page = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]", r"\1", page)
        good = [l for l in page.splitlines() if l.endswith("。") and len(one.KANA.findall(l)) > 5]
        if good:
            yield "\n".join(good)


def texts():
    # The same kind of source as in step 1, but parts that were never counted
    lines = list(one.subtitles(True))
    yield SAME[0], ["".join(lines[i:i + 100]) for i in range(0, len(lines), 100)]
    yield SAME[1], ["\n".join(talk) for talk in one.chats(True)]
    with tarfile.open(load(MASSIVE, T / "massive.tar.gz")) as z:
        f = z.extractfile(next(n for n in z.getnames() if n.endswith("/ja-JP.jsonl")))
        yield "Bitten an ein Gerät (MASSIVE)", [json.loads(l)["utt"] for l in f]
    found = []
    for part in ("train", "dev", "test"):
        found += re.findall(r"^# text = (.*)$", load(TREES.format(part), T / f"gsd-{part}.conllu").read_text(encoding="utf-8"), re.M)
    yield "Webtexte und Nachrichten (UD GSD)", found
    yield "Reiseführer (Wikivoyage)", list(wiki())


def cover(counter, words):
    return sum(counter[w] for w in words) / counter.total()


def bootstrap(pairs):
    """95 % interval; whole texts are drawn, because words within one text depend on each other."""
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
    first, listed, _ = lesen.course()
    core = [r[0] for r in first + listed]
    n, reader = len(core), lesen.Reader([r[:2] for r in first + listed])
    rows = [l.split("\t") for l in (HERE / "rangliste.tsv").read_text(encoding="utf-8").splitlines()][1:]
    ranked, place, base = [r[2] for r in rows], reader.ranks(), {r[2]: r[1] for r in rows}
    train = Counter()
    for d in json.loads((HERE / "quellen/zaehlung.json").read_text(encoding="utf-8")).values():
        train.update(d["1"])
    pool = [w for w, c in train.items() if c >= 20]

    data = []
    for name, raw in texts():
        rng.shuffle(raw)
        pairs, keys, taught = [], Counter(), Counter()
        for doc in raw[:4000]:
            units, got = one.split(doc), reader.words(doc)
            if not units:
                continue
            tokens = Counter({True: 0, False: 0})
            for w, toks in got:
                tokens[w is not None] += len(toks)
                taught[w] += len(toks)
            keys.update({u[0]: 0 for u in units})
            for u in units:
                keys[u[0]] += len(u[2])
            pairs.append((tokens[True], tokens.total()))
        data.append((name, pairs, keys, taught))
    every, mine_all = Counter(), Counter()
    for name, _, c, taught in data:  # each source counts the same
        if name not in SAME:
            every.update({w: k / c.total() for w, k in c.items()})
            mine_all.update({w: k / taught.total() for w, k in taught.items()})

    out = ["# Ist das wirklich ein Grundwortschatz?", "",
           f"Geprüft wurden die {n} Wörter aus `erste225.txt` und `bedeutungen.txt` an Texten, die beim Zählen nicht dabei waren.",
           "Die Filme und Chats stammen aus denselben Sammlungen wie ein Teil der Zählung, aber aus Teilen, die nie gezählt wurden. Sie stehen deshalb getrennt und zählen in der Statistik unten nicht mit.",
           "Abdeckung heißt: So viel Prozent aller Wörter im Text gehören zu einem Wort der Liste. Partikeln und Endungen wie は, を, ます und た zählen dabei als Wörter, so wie sie auch im Kurs stehen. Das hebt die Zahlen.", "",
           "| Testtexte | Texte | Wörter | Abdeckung (95-%-Bereich) | Zufall aus allen Wörtern | Zufall aus den 4.000 häufigsten | Bestmöglich |",
           "|---|--:|--:|--:|--:|--:|--:|"]
    worst = 0
    for name, pairs, c, taught in data + [("Die drei fremden Quellen, gleich gewichtet", None, every, mine_all)]:
        mine = 1 - taught[None] / taught.total()
        easy = [cover(c, rng.sample(pool, n)) for _ in range(DRAWS)]
        hard = [cover(c, rng.sample(ranked, n)) for _ in range(DRAWS)]
        worst = max(worst, sum(x >= mine for x in easy + hard))
        best = sum(k for _, k in c.most_common(n)) / c.total()
        ci = "" if pairs is None else " ({:.1f}–{:.1f})".format(*(100 * x for x in bootstrap(pairs)))
        size = ("", "") if pairs is None else (f"{len(pairs):,}", f"{c.total():,}")
        out.append(f"| {name} | {size[0]} | {size[1]} | **{mine:.1%}**{ci} | {st.mean(easy):.1%} (höchstens {max(easy):.1%}) | {st.mean(hard):.1%} (höchstens {max(hard):.1%}) | {best:.1%} |")
    inside = {w for w in ranked if base[w] in reader.reading or (w,) in reader.by_key}
    seen = [i for i, w in enumerate(ranked) if every[w]]
    rho = spearman([-i for i in seen], [every[ranked[i]] for i in seen])
    in_list = [w for w in core if mine_all[w]]
    rho_in = spearman([-place.get(w, 4001) for w in in_list], [mine_all[w] for w in in_list])
    a, b = [every[w] for w in ranked if w in inside], sorted(every[w] for w in ranked if w not in inside)
    auc = sum(bisect.bisect_left(b, x) + (bisect.bisect_right(b, x) - bisect.bisect_left(b, x)) / 2 for x in a) / len(a) / len(b)
    missing = [w for w in core if not mine_all[w]]
    gaps = [base[w] for w, _ in every.most_common(6000) if w in base and w not in inside][:40]
    p = (worst + 1) / (DRAWS + 1)
    out += ["", "## Statistik", "",
            f"- Zufallstest: {DRAWS:,} zufällige Listen gleicher Größe je Textsorte und Vergleich. So gut wie diese Liste waren davon höchstens {worst}. p ≤ {p:.4f}.",
            f"- Ein Wort aus der Liste ist in den Testtexten in {auc:.0%} der Fälle häufiger als ein nicht gewähltes Wort aus den 4.000 häufigsten (50 % wäre Zufall).",
            f"- Die Reihenfolge stimmt mit den Testtexten überein: Spearman {rho:.2f} über die 4.000 häufigsten, {rho_in:.2f} innerhalb der Liste (0 wäre Zufall, 1 perfekt).",
            f"- {n - len(missing)} von {n} Wörtern kommen in den drei fremden Quellen vor.",
            "", "## Wie viel bringt wie viel?", "",
            "Gezählt in der Reihenfolge des Kurses: erst die 225 für die ersten Gespräche, dann nach Häufigkeit.", "",
            "| Wörter gelernt | Fremde Quellen | Filme (zurückgelegt) | Chats (zurückgelegt) |", "|--:|--:|--:|--:|"]
    order = [r[0] for r in first] + sorted((r[0] for r in listed), key=lambda w: place.get(w, 9999))
    for k in (100, 225, 500, 800, 1000, n):
        out.append(f"| {k} | " + " | ".join(f"{cover(t, order[:k]):.1%}" for t in (mine_all, data[0][3], data[1][3])) + " |")
    grammar = {w for w in core if any(k.split("|")[0] in GRAMMAR for ks, ws in reader.by_key.items() if w in ws for k in ks)} | {"ません", "ので", "なら"}
    rest = [1 - t[None] / (t.total() - sum(t[w] for w in grammar)) for t in (mine_all, data[0][3], data[1][3])]
    out += ["", "## Ohne Partikeln und Endungen", "",
            "Die kleinen Wörter wie は, が, です, ます und た machen einen großen Teil jedes Textes aus. Lässt man sie ganz weg, decken die übrigen Wörter der Liste noch so viel ab: "
            + ", ".join(f"{x} **{r:.0%}**" for x, r in zip(("fremde Quellen", "Filme", "Chats"), rest)) + "."]
    out += ["", "## Was heißt das?", "",
            "- Die Liste ist kein Zufall. Der Zufallstest allein wäre aber leicht zu bestehen, deshalb zählen vor allem der Vergleich mit den 4.000 häufigsten Wörtern und die Reihenfolge.",
            "- In Filmen und Chats hilft die Liste am meisten, denn dafür ist sie gemacht. In Reiseführern und Nachrichten fehlen viele Namen und Fachwörter.",
            "- Die Abdeckung zählt Wörter, nicht verstandene Sätze. In fast jedem längeren Satz fehlt noch etwas. Zum Unterhalten reicht das nur, wenn der andere mithilft.",
            "- Texte schreiben manches mit anderen Schriftzeichen als der Kurs. Gezählt wird trotzdem, auch wenn man die Zeichen noch nicht lesen kann.",
            "- Namen, Zählwörter mit eigener Lesung und Schimpfwörter fehlen absichtlich. Das kostet etwas Abdeckung.",
            "- `alltag_extra.txt` (Wochentage, Monate, Reise) ist von Hand ergänzt und nicht mitgetestet."]
    out += ["", "## Was fehlt", "", "Häufigste Wörter der fremden Quellen, die nicht in der Liste sind: " + "、".join(dict.fromkeys(gaps)) + ".", "",
            "Nicht in den fremden Quellen gefunden: " + ("、".join(missing) or "keins") + ".", ""]
    (HERE / "TEST.md").write_text("\n".join(out), encoding="utf-8", newline="\n")
    print("\n".join(out))


GRAMMAR = set("は が を に で と も の か ね よ へ から まで や より わ さ ぞ な し だ です ます た て ない ず たい ば れる られる せる たり ながら って けど だけ しか こそ さえ など ちゃう てる くらい ほど ばかり".split())

if __name__ == "__main__":
    main()
