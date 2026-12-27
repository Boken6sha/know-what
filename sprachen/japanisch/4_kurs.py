"""Schritt 4: aus Wortliste, Wendungen, Mustern, Formen und Tatoeba-Sätzen den Kurs für die App bauen.

Ergebnis: web/kurs-japanisch.json und tatoeba-autoren.tsv (die Lizenz der Sätze verlangt die Namen)
"""
import re
from pathlib import Path

import lesen
from gemeinsam import SENTENCES, choose, cuts, rows, tatoeba, topics, write

HERE = Path(__file__).resolve().parent
HARSH = re.compile("[死殺血銃爆酔妊裸尻胸]|戦争|自殺|地獄|キス|セックス|ばか|バカ|馬鹿|タバコ|たばこ|盗|泥棒|警察|神|お前|おまえ|てめ|貴様|奴|やつ|太っ|デブ|ブス|離婚|浮気|中国|韓国|朝鮮|女のくせ|薬")
FOREIGN = re.compile(r"\b(Tom|Mary|Maria|John|Marie|Bob|Ken|Jim|Mike|Bill|Jack|Nancy|Emi|Taro)\b|tot\b|töte|dumm|idiot|stupid|Gott|\bGod\b|\bkill|\bdie\b.*\bdied|sexy|betrunken|drunk", re.I)
# Checked by hand: odd without context, translated freely or not suitable for a course.
SKIP = {int(x[0]) for x in rows(HERE / "ohne.txt")}
NAMES = [("höflich", "polite", "cortés"), ("nicht (locker)", "not (casual)", "no (informal)"), ("Vergangenheit (locker)", "past (casual)", "pasado (informal)"), ("て-Form (und, bitte tun)", "て form (and, please do)", "forma て (y, por favor)")]


def forms(file, own):
    """formen.txt: word|polite|negative|past|て, each with its reading after a space."""
    out = {}
    for word, *found in rows(file):
        assert word in own and len(found) == 4, word
        out[word] = [word, [[*name, *f.split(" ")] for name, f in zip(NAMES, found)]]
        assert all(len(f) == 5 for f in out[word][1]), word
    return out


def early(toks, n):
    """Grammar that comes later than its word: imperative, でしょう, たら, 行ける."""
    for t in toks:
        f = t.feature
        if f.cForm.startswith("命令") and f.lemma not in ("下さる", "為さる"):
            return True
        if n < 7 and f.cForm.startswith(("意志", "仮定")) or n < 16 and (f.cForm.startswith("仮定") or f.pos1 == "動詞" and lesen.hira(f.kanaBase or "") != lesen.hira(f.lForm or "") and f.lemma not in ("言う", "良い")):
            return True
    return False


def main():
    first, listed, extra = lesen.course()
    place = lesen.Reader([r[:2] for r in first + listed]).ranks()
    # Words of several parts (何か, 気をつける) have no place of their own, numbers belong together.
    place.update({"もう一度": 230, "何か": 240, "について": 245, "とか": 260, "かな": 270, "なら": 280, "それとも": 290, "のに": 300, "ので": 250, "誰か": 380, "どこか": 385, "何も": 390, "誰も": 395,
                  "なければならない": 430, "かもしれない": 450, "気をつける": 460, "気にする": 500, "上げる": 700, "描く": 850, "お前": 700} | {w: 300 for w in "四 五 六 七 八 九 十 百 千 万".split()})
    free = [r[0] for r in listed if r[0] not in place]
    place.update({w: 600 + 40 * i for i, w in enumerate(free)})
    entries = first + sorted(listed, key=lambda r: place[r[0]]) + extra
    words = [r[0] for r in entries]
    lessons_at, core = cuts(len(first) + len(listed), len(entries))
    lesson_of = {w: n for n, (a, b) in enumerate(lessons_at) for w in words[a:b]}
    reader = lesen.Reader([r[:2] for r in entries])
    lessons = [{"von": a, "bis": b, "wendungen": [], "muster": [], "saetze": [], "formen": []} for a, b in lessons_at]

    def level(text):
        """The lesson after which every word of a text is known, or None."""
        got = [w for w, _ in reader.words(text)]
        return None if not got or None in got else max(lesson_of[w] for w in got)

    def check(text, reading):
        mine, _ = reader.kana(text)
        if mine.replace(" ", "") != reading.replace(" ", ""):
            print("Lesung prüfen:", text, "|", reading, "|", mine)

    for text, reading, de, en in rows(HERE / "wendungen.txt"):
        check(text, reading)
        n = level(text)
        if n is None:
            print("Wendung mit fremdem Wort:", text, [t[0].surface for w, t in reader.words(text) if w is None])
        lessons[core - 1 if n is None else n]["wendungen"].append([text, reading, de, en])
    for i, (form, de, en, text, reading, tde, ten) in enumerate(rows(HERE / "muster.txt")):  # one a lesson, right from the start
        check(text, reading)
        if level(text) is None or level(text) > i:
            print("Muster zu früh:", i + 1, text, [(w, lesson_of.get(w, 99) + 1) for w, _ in reader.words(text) if lesson_of.get(w, 99) > i])
        lessons[i]["muster"].append([form, de, en, text, reading, tde, ten])
    for word, row in forms(HERE / "formen.txt", lesson_of).items():
        lessons[lesson_of[word]]["formen"].append(row)

    phrases = {t.strip("。！？") for l in lessons for t, *_ in l["wendungen"]}
    found, credit = tatoeba("jpn", HERE / "quellen", lambda t: 4 <= len(t) <= 24)
    good, polite, seen = [], [], set()
    for number, text, de, en in found:
        text = text.strip()
        bare = text.strip("。！？")
        if number in SKIP or bare in seen or bare in phrases or HARSH.search(text) or FOREIGN.search(de + " " + en) or not re.fullmatch(r"[ぁ-ゖァ-ヺー\u4e00-\u9fff々、]+[。？！]", text):
            continue
        got = reader.words(text)
        if len(got) < 3 or any(w is None for w, _ in got):
            continue
        # The spelling has to be the one of the course: no kanji the word was not taught with.
        if any(set(lesen.one.KANJI.findall("".join(t.surface for t in toks))) - set(w) for w, toks in got):
            continue
        # イヌ for 犬; 何駅 (nobody told us how to read it); だけど at the start
        # お家 is おうち, 猫嫌い ねこぎらい, 注意深い ちゅういぶかい,
        # and numbers that change the sound of the word behind them (三匹 さんびき)
        if text.startswith("だけど") or re.search("その後|お家|[猫犬]嫌い|注意深", text) or re.search("[一三四六八十百千何](匹|分|回|歳|百|千)", text) and "何歳" not in text or any(re.fullmatch("[ァ-ヺー]+", toks[0].surface) and not re.search("[ァ-ヺ]", w) for w, toks in got) or re.search("何[\u4e00-\u9fff]", text) and not re.search("何[時人度歳]", text):
            continue
        n = max(lesson_of[w] for w, _ in got)
        reading, sure = reader.kana(text)
        if not sure or reading.replace('？', '。') in seen or early([t for _, toks in got for t in toks], n):
            continue
        seen |= {bare, reading, reading.replace('？', '。')}
        good.append(([w for w, _ in got], [text, reading, de.strip(), en.strip(), number]))
        polite.append(bool(re.search("です|ます|ません|まし|ください", text)))
    # The first lessons teach the polite way to speak: casual sentences only where there are too few polite ones.
    enough = [sum(p and max(lesson_of[w] for w in g[0]) == n for g, p in zip(good, polite)) >= SENTENCES for n in range(len(lessons))]
    use = [g for g, p in zip(good, polite) if p or not enough[max(lesson_of[w] for w in g[0])]]
    for les, sentences in zip(lessons, choose(use, lesson_of, len(lessons), 12)):
        les["saetze"] = sentences
    for les in lessons:
        if not les["formen"]:
            del les["formen"]
    share = re.search(r"\*\*([\d.]+)%\*\* \|[^|]*\|[^|]*\|[^|]*\|\n\n", (HERE / "TEST.md").read_text(encoding="utf-8")) if (HERE / "TEST.md").exists() else None
    share = round(float(share[1])) if share else 0
    write(HERE, {
        "id": "japanisch", "sprache": "ja-JP", "grund": core,
        "quellen": {
            "de": f"Gezählt in rund 23 Millionen Wörtern aus Filmen, Chats, Alltagssätzen, Vorträgen und Büchern. In fremden Testtexten decken die Wörter etwa {share} % ab.",
            "en": f"Counted in about 23 million words from films, chats, everyday sentences, talks and books. In texts not used for counting, the words cover about {share}%.",
            "es": f"Contado en unos 23 millones de palabras de películas, chats, frases cotidianas, charlas y libros. En textos de prueba ajenos, las palabras cubren cerca del {share} %."},
        "woerter": entries, "themen": topics(HERE / "themen.txt", words), "lektionen": lessons, "schrift": script()}, credit)
    print("Kandidaten:", len(good))


def script():
    """Hiragana and katakana in groups to learn, with Hepburn romaji."""
    out = []
    for kind, shift in (("Hiragana", 0), ("Katakana", 96)):
        for de, en, es, signs in rows(HERE / "schrift.txt"):
            pairs = [s.split() for s in signs.split(",")]
            out.append([f"{kind}: {de}", f"{kind}: {en}", f"{kind}: {es}", [["".join(chr(ord(c) + shift) for c in k), r] for k, r in pairs]])
    # Only katakana has these, for words from other languages.
    out.append(["Katakana: für Fremdwörter", "Katakana: for foreign words", "Katakana: para palabras extranjeras", [s.split() for s in
                "ファ fa, フィ fi, フェ fe, フォ fo, ティ ti, ディ di, ウィ wi, ウェ we, シェ she, チェ che, ジェ je".split(", ")]])
    return out


if __name__ == "__main__":
    main()
