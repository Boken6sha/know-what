"""Schritt 4: aus Wortliste, Wendungen, Mustern und Tatoeba-Sätzen den Kurs für die App bauen.

Ergebnis: web/kurs-chinesisch.json und tatoeba-autoren.tsv (die Lizenz der Sätze verlangt die Namen)
"""
import bz2
import importlib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

import jieba
from pypinyin import Style, lazy_pinyin

HERE = Path(__file__).resolve().parent
one, two = importlib.import_module("1_zaehlen"), importlib.import_module("2_rangliste")
PER_LESSON, SENTENCES = 15, 4
# Words with several readings: the one that belongs to the meaning in the list
READING = dict(x.split(":") for x in """教授:jiao4_shou4 的:de5 了:le5 好:hao3 这:zhe4 都:dou1 要:yao4 说:shuo1 那:na4 吗:ma5 会:hui4 和:he2 吧:ba5
看:kan4 啊:a5 还:hai2 得:de5 没:mei2 给:gei3 不是:bu4_shi4 把:ba3 过:guo4 着:zhe5 呢:ne5 大:da4 别:bie2 只:zhi3 更:geng4 比:bi3 打:da3
哪:na3 听:ting1 告诉:gao4_su5 为:wei4 东西:dong1_xi5 哦:o4 起来:qi3_lai5 见:jian4 当:dang1 地方:di4_fang5 行:xing2 喝:he1 长:chang2
出来:chu1_lai5 拉:la1 车:che1 哈:ha1 跑:pao3 多少:duo1_shao5 女人:nü3_ren2 少:shao3 分:fen1 过来:guo4_lai5 几:ji3 号:hao4 过去:guo4_qu5
发:fa1 难:nan2 弄:nong4 教:jiao1 倒:dao3 头:tou2 远:yuan3 故事:gu4_shi5 喂:wei2 片:pian4 重:zhong4 哇:wa1 累:lei4 结果:jie2_guo3 读:du2
差:cha4 离:li2 假:jia3 当时:dang1_shi2 好吃:hao3_chi1 度:du4 空:kong1 胖:pang4 强:qiang2 脚:jiao3 约:yue1 人家:ren2_jia5 转:zhuan3 雨:yu3
追:zhui1 精神:jing1_shen2 吓:xia4 背:bei4 汤:tang1 便宜:pian2_yi5 抢:qiang3 臭:chou4 省:sheng3 好玩:hao3_wan2 骑:qi2 高中:gao1_zhong1
中:zhong1 地:de5 啦:la5 呀:ya5 嗯:en5 们:men5 讲:jiang3 西:xi1 定:ding4 第:di4 总:zong3 靠:kao4 一会儿:yi1_hui4_r5 哪儿:na3_r5 这儿:zhe4_r5 那儿:na4_r5
差点:cha4_dian3 大人:da4_ren5 大声:da4_sheng1""".split())
# The first lesson is not ranked by frequency: with these words you get through a first talk.
START = "你好 你 好 我 是 谢谢 对不起 没关系 再见 请问 在 哪里 听不懂 再说一遍 多少".split()
MARKS = {"a": "āáǎà", "e": "ēéěè", "i": "īíǐì", "o": "ōóǒò", "u": "ūúǔù", "ü": "ǖǘǚǜ"}
NAMES = "汤姆 玛丽 玛莉 约翰 杰克 肯 鲍勃 比尔 吉姆 露西 莎莉 爱丽丝 迈克".split()
SKIP = {"我是你。", "我在学校什么也没学到。", "你是我的。"} | {l.split("|")[0] for l in (HERE / "wendungen.txt").read_text(encoding="utf-8").splitlines()}
HARSH = re.compile("[死杀血鬼恨骂枪]|自杀|监狱|强奸|妓|上床|战争|上帝|共产|台湾")


def mark(syllable):
    s = syllable.lower().replace("u:", "ü").replace("v", "ü")
    m = re.fullmatch(r"([a-zü]+)([1-5])", s)
    if not m:
        return s
    body, tone = m[1], int(m[2])
    if tone == 5:
        return body
    vowels = [i for i, c in enumerate(body) if c in MARKS]
    at = next((i for c in "ae" for i in vowels if body[i] == c), None)
    if at is None:
        at = body.index("o") if "ou" in body else vowels[-1]
    return body[:at] + MARKS[body[at]][tone - 1] + body[at + 1:]


def pinyin(numbered, name=False):
    out = ""
    for syl in map(mark, numbered.replace("_", " ").split()):
        out += "r" if syl == "r" and out else ("'" if out and syl[0] in "aeoāáǎàēéěèōóǒò" else "") + syl
    return out[0].upper() + out[1:] if name else out


def reading(word, words):
    if word in READING:
        return pinyin(READING[word]), READING[word]
    found = []
    for py, en, _ in words.get(word, []):
        if en.startswith(("variant of", "old variant", "surname", "used in", "archaic")):
            continue
        found.append(py)
    lower = [p for p in found if not p[0].isupper()]
    found = lower or found
    # neutral tone at the end is what people say (东西, 告诉)
    found.sort(key=lambda p: not p.endswith("5"))
    if not found:  # not in the dictionary: put it together from its parts
        parts = two.parts(word) if len(word) > 1 else []
        assert parts and all(p in words for p in parts), word
        found = [" ".join(reading(p, words)[1].replace("_", " ") for p in parts)]
    return pinyin(found[0], found[0][0].isupper() and not word.startswith("星期")), found[0]


def topics(entries):
    """themen.txt: every word belongs to exactly one topic. Words are kept as their place in the list."""
    at = {e[0]: i for i, e in enumerate(entries)}
    out, seen = [], Counter()
    for de, en, es, words in (l.split("|") for l in (HERE / "themen.txt").read_text(encoding="utf-8").splitlines() if l):
        seen.update(words.split())
        out.append([de, en, es, [at[w] for w in words.split()]])
    assert set(seen) == set(at) and max(seen.values()) == 1, (set(at) - set(seen), [w for w in seen if seen[w] > 1])
    return out


def main():
    one.setup()
    words = two.words
    place = {l.split("\t")[1]: i for i, l in enumerate((HERE / "rangliste.tsv").read_text(encoding="utf-8").splitlines())}
    read = lambda f: [l.split("|") for l in (HERE / f).read_text(encoding="utf-8").splitlines() if l]
    listed, more = read("bedeutungen.txt"), read("alltag_extra.txt")
    first = [next(r for r in listed + more if r[0] == w) for w in START]
    core = first + sorted((r for r in listed if r[0] not in START), key=lambda r: place.get(r[0], 9999))
    extra = [r for r in more if r[0] not in {c[0] for c in core}]
    entries = [(w, *reading(w, words), de, en) for w, de, en in core + extra]
    says = {w: num.replace("_", " ") for w, _, num, _, _ in entries}
    shown = {w: py for w, py, *_ in entries}
    for w in says:
        jieba.add_word(w)
    cuts = [(i, min(i + PER_LESSON, len(core))) for i in range(0, len(core), PER_LESSON)]
    if cuts[-1][1] - cuts[-1][0] < 8:
        cuts[-2:] = [(cuts[-2][0], cuts[-1][1])]
    extra_cuts = [(i, min(i + PER_LESSON, len(entries))) for i in range(len(core), len(entries), PER_LESSON)]
    lesson_of = {entries[i][0]: n for n, (a, b) in enumerate(cuts + extra_cuts) for i in range(a, b)}
    single = {w for w in lesson_of if len(w) == 1}

    def split(text):
        """Course words of a sentence, or None if one is missing."""
        out = []
        for part in one.HAN.findall(text):
            for w in jieba.lcut(part, HMM=False):
                todo = [w] if w in lesson_of else two.parts(w) if w not in words else list(w)
                if any(x not in lesson_of for x in todo) or (len(todo) > 1 and w in words and not all(x in single for x in todo)):
                    return None
                out += todo
        return out

    def spoken(text):
        """Pinyin for a sentence, and whether every word sounds as the course teaches it."""
        parts, sure = [], True
        for piece in re.findall(r"[\u4e00-\u9fff]+|[^\u4e00-\u9fff\s]+", text):
            if not one.HAN.fullmatch(piece):
                parts.append(("", {"，": ",", "。": ".", "？": "?", "！": "!", "、": ",", "：": ":", "……": "…"}.get(piece, piece)))
                continue
            segs = split(piece) or jieba.lcut(piece, HMM=False)
            guess = lazy_pinyin(piece, style=Style.TONE3, neutral_tone_with_five=True)
            at = 0
            for w in segs:
                g = [x.replace("v", "ü").replace("u:", "ü") for x in guess[at:at + len(w)]]
                at += len(w)
                own = says.get(w, " ".join(g)).lower().replace("u:", "ü").split()
                sure &= len(own) == len(g) and all(a[:-1] == b[:-1] and (a == b or "5" in (a[-1], b[-1])) for a, b in zip(own, g)) or w.endswith("儿")
                parts.append((" ", shown.get(w) or pinyin(" ".join(own))))
            # 赢得, 用不着: together these are other words, with another sound
            pairs = {a + b for a, b in zip(segs, segs[1:]) if b in ("得", "着", "了", "地") and len(a) == 1}
            sure &= not any(x in words for x in pairs) and "不着" not in piece and "着的" not in piece
        s = "".join(a + b for a, b in parts).strip()
        s = s.replace("nǐhǎo ma", "nǐ hǎo ma")
        return s[:1].upper() + s[1:], sure

    def level(text):
        got = split(text)
        return None if got is None else max((lesson_of[w] for w in got), default=0)

    lessons = [{"von": a, "bis": b, "wendungen": [], "muster": [], "saetze": []} for a, b in cuts + extra_cuts]
    unplaced = []
    for zh, de, en in read("wendungen.txt"):
        n = level(zh)
        unplaced += [zh] if n is None else []
        n = min(n if n is not None else len(cuts) - 1, len(lessons) - 1)
        lessons[n]["wendungen"].append([zh, spoken(zh)[0], de, en])
    for i, (form, de, en, zh, zde, zen) in enumerate(read("muster.txt")):  # one a lesson, right from the start
        lessons[i]["muster"].append([form, de, en, zh, spoken(zh)[0], zde, zen])

    def table(name):
        with bz2.open(HERE / f"quellen/tatoeba_{name}.tsv.bz2", "rt", encoding="utf-8") as f:
            yield from (l.rstrip("\n").split("\t") for l in f)
    names = {}  # number of a sentence -> who wrote it

    def sentences(lang, keep):
        out = {}
        for sid, _, text, name, *_ in table(f"{lang}_sentences_detailed"):
            if keep(sid, text):
                out[sid], names[sid] = text, name if name != "\\N" else "(ohne Autor)"
        return out
    chinese = sentences("cmn", lambda _, text: 4 <= len(one.HAN.sub(lambda m: m[0], text)) <= 18)
    links = {lang: defaultdict(list) for lang in ("deu", "eng")}
    for lang, d in links.items():
        for a, b, *_ in table(f"cmn-{lang}_links"):
            if a in chinese:
                d[a].append(b)
    need = {lang: {b for a, bs in d.items() if a in links["deu"] and a in links["eng"] for b in bs} for lang, d in links.items()}
    foreign = {lang: sentences(lang, lambda sid, _, lang=lang: sid in need[lang]) for lang in links}
    by_lesson, texts, credit = defaultdict(list), set(), {}
    for sid, zh in chinese.items():
        if zh in texts or zh in SKIP or HARSH.search(zh) or any(n in zh for n in NAMES) or not re.fullmatch(r"[\u4e00-\u9fff，。？！、]+", zh):
            continue
        de = [b for b in links["deu"].get(sid, []) if b in foreign["deu"]]
        en = [b for b in links["eng"].get(sid, []) if b in foreign["eng"]]
        got = split(zh) if de and en else None
        if not got:
            continue
        py, sure = spoken(zh)
        if sure:
            texts.add(zh)
            de, en = min(de, key=lambda b: len(foreign["deu"][b])), min(en, key=lambda b: len(foreign["eng"][b]))
            credit[sid] = [sid, names[sid], de, names[de], en, names[en]]
            by_lesson[max(lesson_of[w] for w in got)].append((got, [zh, py, foreign["deu"][de], foreign["eng"][en], int(sid)]))
    used = Counter()
    for n, les in enumerate(lessons):
        cands = list(by_lesson[n])
        while cands and len(les["saetze"]) < SENTENCES:  # prefer new words that no sentence has shown yet
            best = max(cands, key=lambda c: (sum(1 / (1 + 3 * used[w]) for w in set(c[0]) if lesson_of[w] == n), -abs(len(c[1][0]) - 9)))
            cands.remove(best)
            used.update(set(best[0]))
            les["saetze"].append(best[1])
    out = {"id": "chinesisch", "sprache": "zh-CN", "grund": len(cuts), "woerter": [[w, py, de, en] for w, py, _, de, en in entries], "themen": topics(entries), "lektionen": lessons}
    target = HERE.parents[1] / "web/kurs-chinesisch.json"
    target.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    rows = [["satz", "autor", "deutsch", "autor_deutsch", "englisch", "autor_englisch"], *(credit[str(s[4])] for l in lessons for s in l["saetze"])]
    (HERE / "tatoeba-autoren.tsv").write_text("".join("\t".join(r) + "\n" for r in rows), encoding="utf-8", newline="\n")
    print(len(entries), "Wörter,", len(cuts), "+", len(extra_cuts), "Lektionen,", sum(len(l["saetze"]) for l in lessons), "Sätze,", target.stat().st_size // 1024, "KB")
    print("ohne Platz:", unplaced, "| Lektionen ohne Satz:", [i + 1 for i, l in enumerate(lessons) if not l["saetze"]])
    print("Kandidaten:", sum(map(len, by_lesson.values())))
    return out


if __name__ == "__main__":
    main()
