"""Schritt 3: Ist die Liste wirklich ein Grundwortschatz oder Zufall?

Geprüft wird an Texten, die in Schritt 1 nie vorkamen. Ergebnis: TEST.md.
"""
import bisect
import importlib
import json
import random
import re
import statistics as st
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
T = HERE / "quellen/test"
one, kurs = importlib.import_module("1_zaehlen"), importlib.import_module("4_kurs")
rng = random.Random(1)
DRAWS = 5000
SAME = "Plauder-Chats (XPersona, zurückgelegter Teil)"


def treebank(*names, size=1):
    """Sentences of a treebank; several in a row form one text."""
    lines = [l[9:].strip() for n in names for l in (T / f"{n}.conllu").read_text(encoding="utf-8").splitlines() if l.startswith("# text = ")]
    return [" ".join(lines[i:i + size]) for i in range(0, len(lines), size)]


def texts():
    talks = json.loads((HERE / "quellen/xpersona/It_persona_split_test_human_annotated.json").read_text(encoding="utf-8"))
    yield SAME, [" ".join(x for pair in t["dialogue"] for x in pair) for t in talks]
    yield "Echte Gespräche (KIParla)", treebank(*(f"it_kiparlaforest-{x}" for x in ("train", "dev", "test")), size=20)
    yield "Bitten an ein Sprachgerät (MASSIVE)", [json.loads(l)["utt"] for l in open(T / "massive_it.jsonl", encoding="utf-8")]
    yield "Kurznachrichten (TWITTIRÒ)", [re.sub(r"(@|#|https?:)\S+", " ", x) for x in treebank(*(f"it_twittiro-{x}" for x in ("train", "dev", "test")))]
    asked = (json.loads(l) for l in open(T / "oasst_it.jsonl", encoding="utf-8"))
    yield "Fragen an einen Chatbot (OASST2)", [re.sub(r"```.*?```|https?:\S+", " ", m["text"], flags=re.S) for m in asked if m["role"] == "prompter"]
    yield "Nachrichten und Wikipedia (PUD)", treebank("it_pud-test")


def tokens(text):
    """Dictionary forms; della counts as di and la. What is unknown (names) stays and counts as not covered."""
    return [b for t in one.tokens(text) for b in (kurs.settled.get(t) or (kurs.two.bases(t) or [("?" + t,)])[0])]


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
    fronts = [r[0] for r in kurs.words()[0]]
    order = list(dict.fromkeys("po'" if w == "un po'" else kurs.settled.get(l, (l,))[0] for w in fronts for l in kurs.lemmas(w) if (" " not in l or w == "un po'") and l != "c'è"))
    rows = [l.split("\t") for l in (HERE / "rangliste.tsv").read_text(encoding="utf-8").splitlines()][1:]
    ranked, place = [r[1] for r in rows], {r[1]: int(r[0]) for r in rows}
    listed, n = set(order), len(order)
    train = Counter()
    for d in json.loads((HERE / "quellen/zaehlung.json").read_text(encoding="utf-8")).values():
        for w, c in d["1"].items():
            for b in kurs.settled.get(w, ()):
                train[b] += c
    pool = [w for w, c in train.items() if c >= 20]

    data = []
    for name, raw in texts():
        rng.shuffle(raw)
        docs = [d for d in map(tokens, raw[:4000]) if d]
        data.append((name, docs, Counter(w for d in docs for w in d)))
    every = Counter()
    for name, _, c in data:  # each source counts the same
        if name != SAME:
            every.update({w: k / c.total() for w, k in c.items()})

    out = ["# Ist das wirklich ein Grundwortschatz?", "",
           f"Geprüft wurden die {len(fronts)} Wörter aus `erste225.txt` und `bedeutungen.txt` an Texten, die beim Zählen nicht dabei waren. Das sind {n} Grundformen, denn manche Karten sind feste Verbindungen oder Formen desselben Wortes.",
           "Die Plauder-Chats stammen aus derselben Sammlung wie ein Teil der Zählung, aber aus einem Teil, der nie benutzt wurde. Sie stehen deshalb getrennt und zählen in der Statistik unten nicht mit.",
           "Abdeckung heißt: So viel Prozent aller Wörter im Text gehören zu einem Wort der Liste. Gebeugte Formen zählen zur Grundform (`andiamo` zu `andare`), `della` zählt als `di` und `la`.", "",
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
    inside = [w for w in order if every[w]]
    rho_in = spearman([-place.get(w, 4001) for w in inside], [every[w] for w in inside])
    a, b = sorted(every[w] for w in order), sorted(every[w] for w in ranked if w not in listed)
    auc = sum(bisect.bisect_left(b, x) + (bisect.bisect_right(b, x) - bisect.bisect_left(b, x)) / 2 for x in a) / len(a) / len(b)
    missing = [w for w in order if not every[w]]
    gaps = [w for w, _ in every.most_common(4000) if w not in listed and w[0] != "?" and len(w) > 1][:50]
    p = (worst + 1) / (2 * DRAWS + 1)
    short = Counter({w: k for w, k in every.items() if w not in set(ranked[:60])})
    out += ["", "## Statistik", "",
            f"- Zufallstest: 2 × {DRAWS:,} zufällige Listen gleicher Größe je Textsorte. So gut wie diese Liste waren davon höchstens {worst}. p ≤ {p:.4f}.",
            f"- Die 60 häufigsten kleinen Wörter (il, di, essere …) machen einen großen Teil jedes Textes aus. Ohne sie deckt die Liste noch {cover(short, listed):.1%} ab.",
            f"- Ein Wort aus der Liste ist in den Testtexten in {auc:.0%} der Fälle häufiger als ein nicht gewähltes Wort aus den 4.000 häufigsten (50 % wäre Zufall).",
            f"- Die Reihenfolge stimmt mit den Testtexten überein: Spearman {rho:.2f} über die 4.000 häufigsten, {rho_in:.2f} innerhalb der Liste (0 wäre Zufall, 1 perfekt).",
            f"- {n - len(missing)} von {n} Grundformen kommen in den Testtexten vor.",
            "", "## Wie viel bringt wie viel?", "", "In der Reihenfolge des Kurses:", "", "| Grundformen gelernt | Abdeckung |", "|--:|--:|"]
    for k in (100, 220, 500, 800, 1000, n):
        out.append(f"| {k} | {cover(every, order[:k]):.1%} |")
    out += ["", "## Was heißt das?", "",
            "- Die Liste ist kein Zufall. Der Zufallstest allein wäre aber leicht zu bestehen, deshalb zählen vor allem der Vergleich mit den 4.000 häufigsten Wörtern, die Abdeckung ohne die kleinen Wörter und die Reihenfolge.",
            "- Die Abdeckung zählt Wörter, nicht verstandene Sätze. Auch bei 80 % fehlt in fast jedem längeren Satz noch etwas. Zum Unterhalten reicht das nur, wenn der andere mithilft.",
            "- Italienische Zahlen sind höher als chinesische, weil Artikel und Verhältniswörter ständig vorkommen. Die beiden Tests lassen sich nicht direkt vergleichen.",
            "- Die Grundform wird nach Wörterbuch und Häufigkeit bestimmt, nicht nach dem Satz. Bei Wörtern mit zwei Bedeutungen (`porta`: Tür oder trägt) kann das falsch sein. Verglichen mit von Menschen geprüften Grundformen stimmten Haupt-, Tätigkeits-, Eigenschafts- und Umstandswörter " + gold() + ". Beim Verbessern dieser Zuordnung haben wir auch in diese beiden Texte geschaut, ihre Zahlen können deshalb etwas zu gut sein. Die Wörter selbst standen vor dem Test fest.",
            "- „Bestmöglich“ sind die gleich vielen häufigsten Wörter genau dieses Textes. Beim Chatbot kommen insgesamt weniger verschiedene Wörter vor, darum stehen dort 100 %.",
            "- Die Nachrichten schneiden am schlechtesten ab: Der Kurs ist für Gespräche gemacht, nicht zum Zeitunglesen.",
            "- Ein Vergleich mit einer offiziellen Wortliste, wie beim Chinesischen mit HSK, fehlt.",
            "- Die Extra-Wörter (`alltag_extra.txt`: Monate, Zahlen, Einkaufen, Reisen) sind von Hand ergänzt und nicht mitgetestet.",
            "- Namen, Schimpfwörter und die meisten Wörter zu Gewalt (`guerra`, `uccidere`) fehlen absichtlich. Das kostet etwas Abdeckung.",
            "", "## Was fehlt", "", "Häufigste Wörter der Testtexte, die nicht in der Liste sind: " + ", ".join(gaps) + ".", "",
            "Nicht in den Testtexten gefunden: " + (", ".join(missing) or "keins") + ".", ""]
    (HERE / "TEST.md").write_text("\n".join(out), encoding="utf-8", newline="\n")
    print("\n".join(out))


def gold():
    """How often our dictionary form agrees with the one people gave in the treebanks."""
    share = []
    for name, files in (("in echten Gesprächen (KIParla)", ("it_kiparlaforest-train", "it_kiparlaforest-test")), ("in Kurznachrichten (TWITTIRÒ)", ("it_twittiro-train",))):
        good = total = 0
        for f in files:
            for l in (T / f"{f}.conllu").read_text(encoding="utf-8").splitlines():
                c = l.split("\t")
                if len(c) > 4 and c[0].isdigit() and c[3] in ("NOUN", "VERB", "AUX", "ADJ", "ADV"):
                    total += 1
                    good += kurs.settled.get(c[1].lower(), ("",))[0] in (c[2].lower(), kurs.two.active(c[2].lower()))
        share.append(f"zu {good / total:.0%} {name}")
    return " und ".join(share) + " überein"


if __name__ == "__main__":
    main()
