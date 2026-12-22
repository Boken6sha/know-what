"""Schritt 2: aus der Zählung eine Rangliste für Gespräche machen.

Ergebnis: rangliste.tsv und quellen/verbindungen.tsv. Gesprochene Quellen zählen am meisten.
"""
import collections
import importlib
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEIGHT = {"filme": .40, "chats": .30, "saetze": .20, "vortraege": .05, "buecher": .05}
words = importlib.import_module("1_zaehlen").cedict()


def parts(word):
    """Split what is not in the dictionary (这是 -> 这 是) into its longest known parts."""
    if word in words:
        return [word]
    out, i = [], 0
    while i < len(word):
        n = next((n for n in range(min(4, len(word) - i), 0, -1) if word[i:i + n] in words and n < len(word)), 1)
        out.append(word[i:i + n])
        i += n
    return out


def main():
    data = json.loads((HERE / "quellen/zaehlung.json").read_text(encoding="utf-8"))
    rate, grams = {}, collections.defaultdict(dict)
    for name, d in data.items():
        single = collections.Counter()
        for w, c in d["1"].items():
            for p in parts(w):
                single[p] += c
        size = sum(single.values())
        rate[name] = {w: c / size * 1e6 for w, c in single.items()}
        for n in "234":
            for g, c in d[n].items():
                grams[g][name] = c / d["woerter"] * 1e6

    def score(per):
        """Weighted mean of the logarithms: a word must be common everywhere, not only in one source.

        The makers of the chat corpus removed some words completely (中国, 爸爸, 美国). A word that films use
        often but chats never is a gap in that corpus, so the chats do not vote on it.
        """
        votes = {n: w for n, w in WEIGHT.items() if not (n == "chats" and not per.get(n) and per.get("filme", 0) > 5)}
        return sum(w * math.log10(per.get(n, 0) + .5) for n, w in votes.items()) / sum(votes.values())

    every = {w for r in rate.values() for w in r if w in words}
    table = sorted(((score({n: r.get(w, 0) for n, r in rate.items()}), w) for w in every), reverse=True)[:4000]
    with open(HERE / "rangliste.tsv", "w", encoding="utf-8", newline="\n") as f:
        f.write("rang\twort\tpunkte\t" + "\t".join(f"{n}_pro_mio" for n in WEIGHT) + "\n")
        for i, (s, w) in enumerate(table, 1):
            f.write(f"{i}\t{w}\t{s:.3f}\t" + "\t".join(f"{rate[n].get(w, 0):.1f}" for n in WEIGHT) + "\n")

    # Combinations: common in films and chats, and words that attract each other
    best = []
    for g, per in grams.items():
        ws = g.split("|")
        talk = min(per.get("filme", 0), per.get("chats", 0) * 2)
        if talk < 6:
            continue
        expect = math.prod(rate["filme"].get(w, .1) / 1e6 for w in ws) * 1e6
        pull = math.log2(per["filme"] / expect) / (len(ws) - 1)
        best.append((math.log10(talk) * 1.2 + min(pull, 8) / 4, g, talk, pull))
    best.sort(reverse=True)
    with open(HERE / "quellen/verbindungen.tsv", "w", encoding="utf-8", newline="\n") as f:
        for s, g, talk, pull in best:
            f.write(f"{g.replace('|', ' ')}\t{s:.2f}\t{talk:.1f}\t{pull:.1f}\n")
    print(len(best), "Verbindungen")


if __name__ == "__main__":
    main()
