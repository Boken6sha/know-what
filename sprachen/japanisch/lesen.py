"""Texte in Kurswörter zerlegen und in Kana schreiben. Gebraucht von 3_test.py und 4_kurs.py."""
import collections
import importlib
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from gemeinsam import rows  # noqa: E402

one, two = importlib.import_module("1_zaehlen"), importlib.import_module("2_rangliste")
hira = two.hira
# The dictionary of the tokeniser sometimes knows a word under another sound than people use.
SOUND = {"わたくし": "わたし", "にっぽん": "にほん", "あす": "あした", "よん": "よん", "し": "よん"}
# The key (basic form|sound in the tokeniser) where the word alone would be read as another one, or needs more than one.
KEYS = {w: k.split() for w, k in (x.split("=") for x in """何=何|ナン 何|ナニ;四=四|ヨン 四|シ;七=七|ナナ 七|シチ;九=九|キュウ 九|ク;明日=明日|アス 明日|アシタ;日本=日本|ニッポン 日本|ニホン
て=て|テ;な=な|ナ;や=や|ヤ;よう=様|ヨウ;嫌=嫌|イヤ;時=時|トキ;年=年|トシ;間=間|アイダ;様=様|サマ;深い=深い|フカイ;開く=開く|アク;数=数|カズ;描く=描く|カク 書く|カク;箱=箱|ハコ;割る=割る|ワル
分=分|フン;歳=歳|サイ;枚=枚|マイ;角=角|カド;辛い=辛い|カライ;つらい=辛い|ツライ;明後日=明後日|アサッテ;ください=下さる|クダサル;くださる=下さる|クダサル;じゃあ=で|デ;たい=たい|タイ;ない=ない|ナイ 無い|ナイ;ば=ば|バ;何時=何時|ナンドキ 何時|イツ;円=円|エン 円-助数詞|エン;後=後|アト;し=し|シ;たち=達|タチ;わ=わ|ワ
かける=掛ける|カケル;まま=侭|ママ;森=森|モリ;千=千|セン;ご=御|ゴ;つく=付く|ツク 点く|ツク;まで=まで|マデ;取る=取る|トル;撮る=取る|トル""".replace("\n", ";").split(";"))}
# Forms that are words of their own in the course, whatever the basic form says.
SURFACE = {"よく": "よく", "良く": "よく", "多く": "多く", "遠く": "遠く", "近く": "近く", "ください": "ください", "下さい": "ください", "じゃあ": "じゃあ"}
FIXED = {"なら": ["なら", "ならば"], "なければならない": ["なければならない", "なければなりません"], "かもしれない": ["かもしれない", "かもしれません"], "ません": ["ません"], "ので": ["ので", "んで"]}
# Longer or other forms that belong to a word of the course.
ALIAS = {"ありがとうございます": "ありがとう", "ありがとうございました": "ありがとう", "おはようございます": "おはよう", "おめでとうございます": "おめでとう", "おすすめ": "すすめる", "ごちそうさまでした": "ごちそうさま", "お疲れ様でした": "お疲れ様", "何時": "何時", "私達": "私たち"}


def inflects(tok):
    return tok.feature.cType not in ("*", None, "")


def course():
    """All words of the course in order: (first 225, rest of the core by rank, extra)."""
    first, listed, extra = (rows(HERE / f) for f in ("erste225.txt", "bedeutungen.txt", "alltag_extra.txt"))
    return first, listed, extra


class Reader:
    def __init__(self, words):
        """words: (word, reading) in the order of the course"""
        one.setup()
        self.reading = dict(words)
        self.by_key, self.fixed = collections.defaultdict(list), {}
        for w, _ in words:
            units = one.split(w)
            if w in KEYS:
                for key in KEYS[w]:
                    self.by_key[key,].append(w)
            elif w in FIXED or (len(units) > 1 and not inflects(units[-1][2][-1])):
                for text in FIXED.get(w, [w]):
                    self.fixed[text] = w
            elif len(units) == 1 and len(units[0][2]) > 1 and units[0][0] == w:
                self.fixed[w] = w
            else:
                self.by_key[tuple(u[0] for u in units)].append(w)
        self.fixed.update({text: w for text, w in ALIAS.items() if w in self.reading})
        self.longest = max(map(len, self.by_key))

    def ranks(self):
        """Word -> place in rangliste.tsv, by its key, because the spelling there may be another one (分かる, わかる)."""
        table = [l.split("\t") for l in (HERE / "rangliste.tsv").read_text(encoding="utf-8").splitlines()][1:]
        place, by_key = {}, {r[2]: int(r[0]) for r in table}
        for r in table:
            place.setdefault(r[1], int(r[0]))
        for keys, words in self.by_key.items():
            for w in words:
                if len(keys) == 1 and keys[0] in by_key:
                    place.setdefault(w, by_key[keys[0]])
        return place

    def pick(self, group, units):
        """Several course words share one key (上げる, あげる; 熱い, 暑い): the spelling decides, then the sound."""
        if len(group) == 1:
            return group[0]
        base = "".join(u[1] for u in units)
        same = [w for w in group if w == base] or [w for w in group if hira(self.reading[w]) == hira(units[-1][2][-1].feature.kanaBase or "")]
        return same[0] if len(same) == 1 or same and not one.KANJI.search(base) else None

    def words(self, text):
        """The text as [(course word or None, tokens)]."""
        units, out, i = one.split(text), [], 0
        while i < len(units):
            hit = None
            for n in range(min(6, len(units) - i), 0, -1):
                part = units[i:i + n]
                s = "".join(t.surface for u in part for t in u[2])
                if n > 1 and s not in text:  # a comma in between
                    continue
                if s in self.fixed and (n > 1 or len(part[0][2]) > 1 or s in FIXED["なら"]):
                    hit = self.fixed[s]
                elif s[0] in "おご" and part[0][2][0].feature.lemma == "御" and (n == 2 and len(part[0][2]) == 1 or n == 1 and len(part[0][2]) > 1):  # お名前, ご家族
                    hit = self.words(s[1:])[0][0]
                elif n == 1 and SURFACE.get(s) in self.reading and len(part[0][2]) == 1:
                    hit = SURFACE[s]
                elif n <= self.longest and tuple(u[0] for u in part) in self.by_key:
                    hit = self.pick(self.by_key[tuple(u[0] for u in part)], part)
                if hit:
                    break
            n = n if hit else 1
            out.append((hit, [t for u in units[i:i + n] for t in u[2]]))
            i += n
        return out

    def sound(self, word, toks, after):
        """Kana of one word in its sentence, or None when tokeniser and course do not agree."""
        surface, own = "".join(t.surface for t in toks), self.reading.get(word, "")
        if word and len(toks) > 1 and toks[0].feature.lemma == "御" and word[0] not in "おご" and surface not in ALIAS:
            rest = self.sound(word, toks[1:], after)
            return rest and surface[0] + rest
        if word == "何時":
            return own
        if surface == "何":
            return "なん" if re.match("[でだとのな]", after) and not after.startswith("など") else "なに"
        if surface == word:
            heard = hira("".join(t.feature.kana or t.surface for t in toks))
            plain = own.replace(" ", "")
            kanji = one.KANJI.search(surface)
            if not kanji or hira(plain) in (heard, hira(toks[0].feature.lForm or "")) or SOUND.get(heard) == plain or len(toks) > 1:
                return own
            return None
        if not one.KANJI.search(surface):
            return surface.replace("ございま", " ございま")
        t = toks[-1]
        base = hira("".join(x.feature.kana or x.surface for x in toks[:-1]) + (t.feature.kanaBase or ""))
        heard = hira("".join(x.feature.kana or x.surface for x in toks))
        if word == "お腹が空く":  # the tokeniser reads あく
            base, heard = base.replace("があ", "がす"), heard.replace("があ", "がす")
        if word == "気に入る":  # and here はいる
            base, heard = base.replace("にはい", "にい"), heard.replace("にはい", "にい")
        if word in ("信じる", "感じる"):
            return heard
        if word == "いい" and base == "よい":
            return heard
        if not inflects(t):
            return heard if heard == hira(own) else None
        stem = hira(own.replace(" ", ""))[:-1]
        if not base.startswith(stem) and not (word == "来る" and base == "くる"):
            return None
        if " " in own:  # 気をつけて: keep the spaces of the course
            head = own.rsplit(" ", 1)[0]
            return head + " " + heard[len(head.replace(" ", "")):]
        return heard

    def kana(self, text):
        """(reading, is every word sure?). A space between words and particles; endings stay with their verb."""
        out, sure, at, last = "", True, 0, None
        found = self.words(text)
        for word, toks in found:
            surface = "".join(t.surface for t in toks)
            start = text.index(surface, at)
            signs = re.sub(r"\s+", " ", text[at:start])
            at = start + len(surface)
            said = self.sound(word, toks, text[at:])
            if said is None:
                sure, said = False, hira("".join(t.feature.kana or t.surface for t in toks))
            if signs:
                out += signs
                glue = signs[-1] in "「『（"
            else:
                glue = last is not None and self.glued(last, toks[0], surface)
            out += ("" if glue or not out else " ") + said
            last = toks[-1]
        return re.sub(r"\s+", " ", out + text[at:]).strip(), sure

    @staticmethod
    def glued(before, tok, surface):
        a, f = before.feature, tok.feature
        verbal = a.pos1 in ("動詞", "形容詞", "助動詞") and a.lemma not in ("だ", "です")
        if a.pos1 == "接頭辞" or f.pos1 == "接尾辞" and surface not in ("さん", "ちゃん", "様"):
            return True
        if f.pos1 == "助動詞":
            if f.lemma == "た" or f.lemma in ("ます", "ず"):
                return True
            return verbal and f.lemma not in ("だ", "です", "らしい", "べし", "みたい", "よう")
        if f.pos1 == "助詞" and (f.lemma in ("て", "ば", "たり", "ながら") and a.pos1 in ("動詞", "形容詞", "助動詞")) and f.pos2 != "格助詞":
            return f.lemma != "ば" or True
        return f.pos1 == "動詞" and f.lemma in ("過ぎる",) and verbal
