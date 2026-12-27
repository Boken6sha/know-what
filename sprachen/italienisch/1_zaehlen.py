"""Schritt 1: Wortformen in den freien Texten zählen.

Ergebnis: quellen/zaehlung.json. Jede Quelle wird für sich gezählt, damit eine große die anderen nicht überdeckt.
"""
import bz2
import collections
import gzip
import json
import re
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
Q = HERE / "quellen"
OPUS = "https://object.pouta.csc.fi/OPUS-"
STEP = 8  # every 8th subtitle line, spread over the whole file, so no film dominates
BOOKS = (42347, 43226, 47786, 52484, 54178, 56775, 64291, 64680, 65713, 67417, 69997)
# il, l' and dell' are words of their own; po' and gli keep what belongs to them
TOKEN = re.compile(r"\b(?:po|mo|di|fa|va|da|sta)'(?![a-zà-ú])|[a-zà-ú]+'(?=[a-zà-ú])|[a-zà-ú]+")
WRONG = {"perchè": "perché", "poichè": "poiché", "finchè": "finché", "nè": "né", "sè": "sé", "benchè": "benché", "affinchè": "affinché", "anzichè": "anziché",
         "purchè": "purché", "e'": "è", "pò": "po'", "qual'": "qual", "quì": "qui", "quà": "qua", "stà": "sta", "fà": "fa", "sò": "so"}


def tokens(text):
    text = text.lower().replace("’", "'").replace("`", "'").replace("´", "'")
    text = re.sub(r"\b(perch|poich|finch|bench|cos|citt|pi|gi|pu|ci|s|n|sar|far|e|lunedi|mercoledi)'(?=[\s.,;:!?]|$)", lambda m: FIX.get(m[1], m[0]), text)
    return [WRONG.get(t, t) for t in TOKEN.findall(text)]


FIX = {"perch": "perché", "poich": "poiché", "finch": "finché", "bench": "benché", "cos": "così", "citt": "città", "pi": "più", "gi": "già", "pu": "può", "ci": "ciò",
       "s": "sì", "n": "né", "sar": "sarà", "far": "farà", "e": "è"}


def fetch():
    """Download what is missing. Of the films (976 MB) only every 8th line is kept."""
    Q.mkdir(exist_ok=True)
    if not (Q / "ted.txt.gz").exists():
        urllib.request.urlretrieve(OPUS + "TED2020/v1/mono/it.txt.gz", Q / "ted.txt.gz")
    if not (Q / "filme.txt.gz").exists():
        with urllib.request.urlopen(OPUS + "OpenSubtitles/v2018/mono/it.txt.gz") as res, gzip.open(res) as f, gzip.open(Q / "filme.teil", "wb") as out:
            out.writelines(line for i, line in enumerate(f) if i % STEP == 0)
        (Q / "filme.teil").replace(Q / "filme.txt.gz")
    for n in BOOKS:
        if not (Q / f"buch_{n}.txt").exists():
            urllib.request.urlretrieve(f"https://www.gutenberg.org/cache/epub/{n}/pg{n}.txt", Q / f"buch_{n}.txt")
    if not (Q / "tatoeba_ita.tsv.bz2").exists():
        urllib.request.urlretrieve("https://downloads.tatoeba.org/exports/per_language/ita/ita_sentences.tsv.bz2", Q / "tatoeba_ita.tsv.bz2")


def lines(name):
    if name == "filme":
        with gzip.open(Q / "filme.txt.gz", "rt", encoding="utf-8", errors="ignore") as f:
            yield from f
    elif name == "chats":  # the test part stays out
        for part in ("train_corrected", "split_valid_human_annotated"):
            for talk in json.loads((Q / f"xpersona/It_persona_{part}.json").read_text(encoding="utf-8")):
                for pair in talk["dialogue"]:
                    yield from pair
    elif name == "saetze":
        with bz2.open(Q / "tatoeba_ita.tsv.bz2", "rt", encoding="utf-8") as f:
            for line in f:
                yield line.rstrip("\n").split("\t")[2]
    elif name == "vortraege":
        with gzip.open(Q / "ted.txt.gz", "rt", encoding="utf-8") as f:
            yield from f
    elif name == "buecher":
        for file in sorted(Q.glob("buch_*.txt")):
            text = file.read_text(encoding="utf-8")
            yield from text.split("*** START OF", 1)[-1].split("*** END OF", 1)[0].splitlines()


def main():
    fetch()
    out = {}
    for name in ("filme", "chats", "saetze", "vortraege", "buecher"):
        c = collections.Counter()
        for line in lines(name):
            c.update(tokens(line))
        size = c.total()
        out[name] = {"woerter": size, "1": {w: k for w, k in c.items() if k > 1 or size < 5e6}}
        print(f"{name}: {size:,} Wörter, {len(c):,} verschiedene", flush=True)
    (Q / "zaehlung.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
