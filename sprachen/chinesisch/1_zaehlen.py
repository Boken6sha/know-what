"""Schritt 1: Wörter und Wortverbindungen in den freien Texten zählen.

Ergebnis: quellen/zaehlung.json. Jede Quelle wird für sich gezählt, damit eine große die anderen nicht überdeckt.
"""
import bz2
import collections
import gzip
import itertools
import json
import multiprocessing as mp
import re
from pathlib import Path

import jieba

HERE = Path(__file__).resolve().parent
Q = HERE / "quellen"
HAN = re.compile(r"[\u4e00-\u9fff]+")
# Every n-th line, spread over the whole file, so no film or topic dominates.
STEP = {"filme": 5, "chats": 6}


def cedict():
    """simplified word -> list of (pinyin, english, traditional)"""
    out = collections.defaultdict(list)
    with gzip.open(Q / "cedict.txt.gz", "rt", encoding="utf-8") as f:
        for line in f:
            m = re.match(r"(\S+) (\S+) \[([^\]]*)\] /(.*)/", line)
            if m:
                out[m[2]].append((m[3], m[4], m[1]))
    return out


def simplifier():
    table = {}
    for simp, entries in cedict().items():
        for _, _, trad in entries:
            if len(trad) == len(simp) == 1 and trad != simp:
                table.setdefault(ord(trad), simp)
    for keep in "着乾著后里面只了么":  # characters that also exist in simplified text
        table.pop(ord(keep), None)
    table[ord("著")] = "着"
    return table


def lines(name):
    if name == "filme":
        with gzip.open(Q / "opensubtitles.txt.gz", "rt", encoding="utf-8", errors="ignore") as f:
            yield from itertools.islice(f, 0, None, STEP[name])
    elif name == "chats":
        with gzip.open(Q / "lccc.jsonl.gz", "rt", encoding="utf-8") as f:
            for line in itertools.islice(f, 0, None, STEP[name]):
                for turn in json.loads(line):
                    yield turn.replace(" ", "")
    elif name == "saetze":
        with bz2.open(Q / "tatoeba_cmn_sentences.tsv.bz2", "rt", encoding="utf-8") as f:
            for line in f:
                yield line.rstrip("\n").split("\t")[2]
    elif name == "vortraege":
        with gzip.open(Q / "ted.txt.gz", "rt", encoding="utf-8") as f:
            for line in f:
                yield line.replace(" ", "")
    elif name == "buecher":
        table = simplifier()
        for file in sorted(Q.glob("buch_*.txt")):
            text = file.read_text(encoding="utf-8")
            text = text.split("*** START OF", 1)[-1].split("*** END OF", 1)[0]
            yield from text.translate(table).splitlines()


def setup():
    jieba.setLogLevel(60)
    jieba.initialize()


def count(job):
    name, chunk = job
    grams = [collections.Counter() for _ in range(4)]
    for line in chunk:
        for part in HAN.findall(line):
            words = jieba.lcut(part, HMM=False)
            for n in range(1, 5):
                grams[n - 1].update(zip(*(words[i:] for i in range(n))) if n > 1 else words)
    # rare combinations are noise and would only fill the memory
    return name, [grams[0]] + [collections.Counter({k: v for k, v in g.items() if v > 1}) for g in grams[1:]]


def jobs():
    for name in ("filme", "chats", "saetze", "vortraege", "buecher"):
        it = lines(name)
        while chunk := list(itertools.islice(it, 60000)):
            yield name, chunk


def main():
    total = collections.defaultdict(lambda: [collections.Counter() for _ in range(4)])
    with mp.Pool(min(8, mp.cpu_count() - 2), setup) as pool:
        for name, grams in pool.imap_unordered(count, jobs()):
            for mine, new in zip(total[name], grams):
                mine.update(new)
    out = {}
    for name, grams in total.items():
        size = sum(grams[0].values())
        out[name] = {"woerter": size, "1": dict(grams[0])}
        for n in (2, 3, 4):
            out[name][str(n)] = {"|".join(k): v for k, v in grams[n - 1].items() if v >= 5}
        print(f"{name}: {size:,} Wörter, {len(grams[0]):,} verschiedene")
    (Q / "zaehlung.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
