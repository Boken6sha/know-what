"""Schritt 2: aus der Zählung eine Rangliste für Gespräche machen.

Ergebnis: rangliste.tsv. Gesprochene Quellen zählen am meisten.
"""
import collections
import importlib
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEIGHT = {"filme": .35, "chats": .30, "saetze": .20, "vortraege": .10, "buecher": .05}
one = importlib.import_module("1_zaehlen")


def hira(text):
    return "".join(chr(ord(c) - 96) if "ァ" <= c <= "ヶ" else c for c in text)


def main():
    data, dic = json.loads((HERE / "quellen/zaehlung.json").read_text(encoding="utf-8")), one.jmdict()
    rate = {n: {w: c / d["woerter"] * 1e6 for w, c in d["1"].items()} for n, d in data.items()}
    shape, names = collections.defaultdict(collections.Counter), collections.Counter()
    for n, d in data.items():
        for key, forms in d["formen"].items():
            for form, c in forms:
                shape[key][form] += WEIGHT[n] * c / d["woerter"]
        names.update({key: WEIGHT[n] for key in d["namen"]})
    # A word must be common everywhere, not only in one source: weighted mean of the logarithms.
    score = {w: sum(k * math.log10(rate[n].get(w, 0) + .5) for n, k in WEIGHT.items()) for w in shape}
    table = []
    for w in sorted(score, key=lambda w: (-score[w], w)):
        word = shape[w].most_common(1)[0][0]
        if names[w] >= .5 or word not in dic:  # names and scraps of words
            continue
        table.append((word, w, hira(w.split("|")[1]) if "|" in w else dic[word][0][0][0], f"{score[w]:.3f}", *(f"{rate[n].get(w, 0):.1f}" for n in WEIGHT)))
        if len(table) == 4000:
            break
    rows = [("rang", "wort", "schluessel", "lesung", "punkte", *(f"{n}_pro_mio" for n in WEIGHT))] + [(i, *r) for i, r in enumerate(table, 1)]
    (HERE / "rangliste.tsv").write_text("".join("\t".join(map(str, r)) + "\n" for r in rows), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
