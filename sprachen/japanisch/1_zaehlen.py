"""Schritt 1: Wörter in den freien Texten zählen, immer in der Grundform (食べました zählt als 食べる).

Ergebnis: quellen/zaehlung.json. Jede Quelle wird für sich gezählt, damit eine große die anderen nicht überdeckt.
"""
import bz2
import collections
import csv
import gzip
import io
import itertools
import json
import multiprocessing as mp
import re
import sys
import zipfile
from pathlib import Path

import fugashi

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from gemeinsam import load  # noqa: E402

Q = HERE / "quellen"
OPUS = "https://object.pouta.csc.fi/OPUS-"
KANA, KANJI = re.compile(r"[ぁ-ゖ]"), re.compile(r"[\u4e00-\u9fff々]")
WORD = re.compile(r"[ぁ-ゖァ-ヺー\u4e00-\u9fff々〆ヶ]+")
# One file in Shift-JIS per book; the authors died before 1956, the texts use modern spelling.
BOOKS = "斜陽 人間失格 ヴィヨンの妻 走れメロス 夫婦善哉 檸檬 ごん狐 手袋を買いに 風の又三郎 銀河鉄道の夜 注文の多い料理店 セロ弾きのゴーシュ 桜の森の満開の下 風立ちぬ".split()
BLOCK, HELD = 20000, 7  # every 20th block of subtitles and every 10th chat is kept for the test (step 3)
# At the start of a sentence these are one word, the tokeniser splits them.
OPENERS = "でも だから ですから それから それで それに それでも では じゃ なので だって".split()


def jmdict():
    """spelling -> list of (readings, english, common?, parts of speech)"""
    out = collections.defaultdict(list)
    text = gzip.open(load("https://www.edrdg.org/pub/Nihongo/JMdict_e.gz", Q / "JMdict_e.gz"), "rt", encoding="utf-8").read()
    for e in text.split("<entry>")[1:]:
        kanji, kana = re.findall(r"<keb>(.*?)</keb>", e), re.findall(r"<reb>(.*?)</reb>", e)
        entry = (kana, [" / ".join(re.findall(r"<gloss[^>]*>(.*?)</gloss>", s)) for s in e.split("<sense>")[1:]], "_pri>" in e, re.findall(r"<pos>&(.*?);", e))
        for w in kanji + kana:
            out[w].append(entry)
    return out


def subtitles(held):
    with gzip.open(load(OPUS + "OpenSubtitles/v2018/mono/ja.txt.gz", Q / "opensubtitles.txt.gz"), "rt", encoding="utf-8", errors="ignore") as f:
        for i, line in enumerate(f):
            if (i // BLOCK % 20 == HELD) == held and i % 2 == 0:
                yield line


def chats(held):
    with zipfile.ZipFile(load("https://github.com/nu-dialogue/real-persona-chat/archive/refs/tags/v1.0.0.zip", Q / "realpersonachat.zip")) as z:
        files = sorted(n for n in z.namelist() if re.search(r"/dialogues/.*\.json$", n))
        for i, n in enumerate(files):
            if (i % 10 == HELD) == held:
                yield [u["text"] for u in json.loads(z.read(n))["utterances"]]


def books():
    with zipfile.ZipFile(load("https://www.aozora.gr.jp/index_pages/list_person_all_extended_utf8.zip", Q / "aozora.zip")) as listed, listed.open(listed.namelist()[0]) as f:
        left = set(BOOKS)  # some books are there in two versions
        for r in csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig")):
            if r["作品名"] in left and r["役割フラグ"] == "著者" and r["文字遣い種別"] == "新字新仮名" and r["人物著作権フラグ"] == "なし":
                left.remove(r["作品名"])
                url = r["テキストファイルURL"]
                with zipfile.ZipFile(load(url, Q / ("buch_" + url.rsplit("/", 1)[1]))) as z:
                    text = z.read(next(n for n in z.namelist() if n.endswith(".txt"))).decode("cp932", "ignore")
                text = text.split("底本：")[0].rsplit("-" * 40, 1)[-1]
                yield from re.sub(r"《.*?》|［＃.*?］|[｜|]", "", text).splitlines()


def lines(name):
    if name == "filme":
        yield from subtitles(False)
    elif name == "chats":
        for talk in chats(False):
            yield from talk
    elif name == "saetze":
        with bz2.open(load("https://downloads.tatoeba.org/exports/per_language/jpn/jpn_sentences_detailed.tsv.bz2", Q / "tatoeba_jpn_sentences_detailed.tsv.bz2"), "rt", encoding="utf-8") as f:
            for line in f:
                yield line.split("\t")[2]
    elif name == "vortraege":
        with gzip.open(load(OPUS + "TED2020/v1/mono/ja.txt.gz", Q / "ted.txt.gz"), "rt", encoding="utf-8") as f:
            yield from f
    elif name == "buecher":
        yield from books()


tagger, common = None, set()


def setup():
    global tagger, common
    tagger = fugashi.Tagger()
    common = {w for w, es in jmdict().items() if len(w) > 1 and not re.fullmatch(r"[ぁ-ゖー]+", w) and any(e[2] for e in es)}


def split(text):
    """Tokens of a text as (key, surface, token). Nouns the tokeniser splits (お金, 誕生日) are joined again."""
    toks = list(tagger(text))
    out, i, start = [], 0, True
    while i < len(toks):
        t = toks[i]
        if not WORD.fullmatch(t.surface):
            i, start = i + 1, True
            continue
        n = 0
        if t.feature.pos1 in ("名詞", "接頭辞", "形状詞", "代名詞"):
            for k in range(min(5, len(toks) - i), 1, -1):
                s = "".join(x.surface for x in toks[i:i + k])
                if s in common and all(x.feature.pos1 in ("名詞", "接尾辞", "形状詞") for x in toks[i + 1:i + k]):
                    n, key = k, s
                    break
        if not n and start:
            for k in (2, 3):
                s = "".join(x.surface for x in toks[i:i + k])
                if s in OPENERS and len(toks) >= i + k:
                    n, key = k, s
        if n:
            out.append((key, key, toks[i:i + n]))
        else:
            f = t.feature
            key = f"{f.lemma}|{f.lForm}" if f.lemma else t.surface
            out.append((key, f.orthBase or t.surface, [t]))
        i, start = i + max(n, 1), False
    return out


def name(toks):
    return any(t.feature.pos3 == "人名" or t.feature.pos2 == "固有名詞" for t in toks) and len(toks) == 1


def count(job):
    source, chunk = job
    got = collections.Counter()
    for line in chunk:
        if KANA.search(line) or source != "vortraege":
            for key, base, toks in split(line):
                got[key, base, name(toks)] += 1
    return source, got


def jobs():
    for source in ("filme", "chats", "saetze", "vortraege", "buecher"):
        it = lines(source)
        while chunk := list(itertools.islice(it, 20000)):
            yield source, chunk


def main():
    total = collections.defaultdict(collections.Counter)
    with mp.Pool(2, setup) as pool:
        for source, got in pool.imap_unordered(count, jobs()):
            total[source].update(got)
    out = {}
    for source, got in total.items():
        words, forms, names = collections.Counter(), collections.defaultdict(collections.Counter), collections.Counter()
        for (key, base, is_name), c in got.items():
            words[key] += c
            forms[key][base] += c
            names[key] += c * is_name
        out[source] = {"woerter": sum(words.values()), "1": words, "formen": {k: f.most_common(3) for k, f in forms.items()}, "namen": [k for k in words if names[k] * 2 > words[k]]}
        print(f"{source}: {out[source]['woerter']:,} Wörter, {len(words):,} verschiedene")
    (Q / "zaehlung.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
