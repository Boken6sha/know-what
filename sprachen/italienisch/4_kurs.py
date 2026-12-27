"""Schritt 4: aus Wortliste, Wendungen, Mustern, Formen und Tatoeba-Sätzen den Kurs für die App bauen.

Ergebnis: web/kurs-italienisch.json und tatoeba-autoren.tsv (die Lizenz der Sätze verlangt die Namen)
"""
import collections
import importlib
import json
import re
import sys
import tarfile
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import gemeinsam as g  # noqa: E402

one, two = importlib.import_module("1_zaehlen"), importlib.import_module("2_rangliste")
FIRST = "erste225.txt"  # fixed order: the dialogs of the game are built on it
ARTICLE = re.compile(r"(?:il|lo|la|i|gli|le) (?=\S+$)|l'(?=\S+$)")
PERSONS = [("ich", "I", "yo"), ("du", "you", "tú"), ("er, sie", "he, she", "él, ella"), ("wir", "we", "nosotros"), ("ihr", "you (several people)", "vosotros"), ("sie (Mehrzahl)", "they", "ellos")]
IT = [("es", "it", "ello"), ("sie (Mehrzahl)", "they", "ellos")]
PAST = ("Vergangenheit", "past", "pasado")
PLURAL = ("Mehrzahl", "plural", "plural")
ADJECTIVE = [("weiblich", "feminine", "femenino"), ("Mehrzahl männlich", "masculine plural", "plural masculino"), ("Mehrzahl weiblich", "feminine plural", "plural femenino")]
BEFORE = ("vor einem Namen", "before a name", "delante de un nombre")
# Forms the course would explain in the wrong place, and words that are easy to misread without context
UNCLEAR = {"dai", "sole", "danno", "mondo", "esse", "ne", "essi", "egli", "ella"}
HARSH = re.compile(r"\b(uccid|ucci|sucid|suicid|mort[oaie]\b|mori|muoi|muor|odi[oa]|sangu|guerr|polizi|ladr|rub[aoi]|pistol|armi?\b|nud|sess|let+o con|stupid|idiot|brutt|grass[oae]|schif|ubriac|fum[aoi]|sigarett|picchi|prigion|dio\b|chiesa|malat|dolore|sepolt|incint|bast[ao]rd|cazz|merd|matt[oa]\b|pazz)", re.I)
SKIP = set(json.loads((HERE / "weglassen.json").read_text(encoding="utf-8"))) if (HERE / "weglassen.json").exists() else set()


settled = {f: tuple(b) for f, b in json.loads((HERE / "quellen/grundformen.json").read_text(encoding="utf-8")).items()}


def lemmas(front):
    """l'amico, l'amica -> amico, amica;  alzarsi -> alzare;  i capelli -> capello;  per favore stays one piece."""
    if front.startswith(("i ", "gli ", "le ")) or front == "incinta":
        return [settled[ARTICLE.sub("", front)][0]]
    return [two.active(ARTICLE.sub("", p).lower()) for p in front.rstrip("?").split(", ")]


def words():
    """All words in the order of the course: the fixed first ones, then by frequency, then the extra ones."""
    first, listed, more = (g.rows(HERE / f) for f in (FIRST, "bedeutungen.txt", "alltag_extra.txt"))
    place = {l.split("\t")[1]: i for i, l in enumerate((HERE / "rangliste.tsv").read_text(encoding="utf-8").splitlines())}
    listed.sort(key=lambda r: place.get(lemmas(r[0])[0], 9999))
    return first + listed, more


def natives():
    """Who says on Tatoeba that Italian is their mother tongue (level 5)."""
    file = g.load("https://downloads.tatoeba.org/exports/user_languages.tar.bz2", HERE / "quellen/user_languages.tar.bz2")
    with tarfile.open(file) as t:
        f = next(t.extractfile(m) for m in t if m.isfile())
        rows = (l.decode("utf-8", "ignore").rstrip("\n").split("\t") for l in f)
        return {r[2] for r in rows if len(r) > 2 and r[0] == "ita" and r[1] == "5"}


def tenses():
    """From the verb tables: forms of the written past (andò), forms that can only mean "du" or only "ihr", and in which lesson a tense may start."""
    kinds, start = collections.defaultdict(set), {}
    moods = {"participle": 8, "gerund": 6, "future": 16, "conditional": 16, "subjunctive": 34, "formal": 16}
    for w in two.verbs:
        for e in two.book["eintraege"][w]:
            if e["art"] == "verb":
                for f, tags in e["formen"]:
                    m = max((n for t, n in moods.items() if t in tags), default=12 if "imperfect" in tags else 0)
                    start[f] = min(start.get(f, 99), m)
                    if "historic" in tags or ("subjunctive" in tags and "imperfect" in tags):
                        kinds[f].add("alt")
                    elif "second-person" in tags and "imperative" not in tags and "subjunctive" not in tags:
                        kinds[f].add("du" if "singular" in tags else "ihr")
                    elif "infinitive" not in tags and "auxiliary" not in tags:
                        kinds[f].add("sonst")
    return {f: k.copy().pop() for f, k in kinds.items() if len(k) == 1}, start


def fits(tokens, de, en, tense):
    """Italian, German and English have to speak to and about the same person."""
    has = lambda pattern, text: re.search(rf"\b({pattern})\b", text, re.I)
    he, she = has("he|him|his|he's", en), has("she|her|hers|she's", en)
    if he and not she and not has(r"er|ihn|ihm|sein\w*|der|dem|den", de) or she and not he and not has(r"sie|ihr\w*|die|der", de) or he and not she and has("sie", de) and not has("er|ihn|ihm", de):
        return False
    if has("you|your", en) and not has(r"du|dich|dir|dein\w*|ihr|euch|eue?r\w*|sie|ihnen|ihr\w*|man", de) and not re.match(r"\w+[et]? ", de):
        return False
    du = {tense.get(t) for t in tokens}
    one_person = "du" in du or {"ti", "tu", "te", "tuo", "tua", "tuoi", "tue", "t'"} & set(tokens)
    several = "ihr" in du or {"vi", "voi", "vostro", "vostra", "vostri", "vostre"} & set(tokens)
    says_du = re.search(r"\b(du|dich|dir|dein\w*)\b", de, re.I)
    says_ihr = re.search(r"\b(euch|euer|eure\w*)\b|\bihr (?=\w+t\b)|\bIhr \w+t\b|t ihr\b", de)
    says_sie = re.search(r"(?<!^)(?<![.!?] )\b(Sie|Ihnen|Ihr(e\w*)?)\b", de)
    if "lei" in tokens and re.search(r"\b(er|ihn|ihm)\b", de, re.I) and not re.search(r"\b(sie|ihr\w*)\b", de, re.I) or "lui" in tokens and not re.search(r"\b(er|ihn|ihm|sein\w*|der|dem)\b", de, re.I):
        return False
    if says_sie and not {"lei", "la", "le", "l'", "suo", "sua", "suoi", "sue", "si"} & set(tokens):
        return False
    if one_person:
        return not says_ihr and not says_sie
    if several:
        return not says_du and not says_sie
    return not says_du and not says_ihr


def main():
    core, extra = words()
    entries = [[w, "", de, en] for w, _, de, en in core + extra]
    fronts = [e[0] for e in entries]
    cuts, basic = g.cuts(len(core), len(entries))
    lesson_of = {fronts[i]: n for n, (a, b) in enumerate(cuts) for i in range(a, b)}
    of = {}
    for w in fronts:
        for l in lemmas(w):
            of.setdefault(l, w)  # la cosa comes after cosa, sedersi after sedere
    chunks = sorted((w.rstrip("?") for w in fronts if " " in w and not ARTICLE.match(w)), key=len, reverse=True)
    names = {w.split("'")[-1].split()[-1] for w in fronts if re.search(r"(^|[ '])[A-Z]", w)}

    def split(text):
        """Course words of a sentence, and all words its forms could belong to; None if one is missing."""
        got, maybe, text = [], [], " " + text.replace("’", "'") + " "
        for c in chunks:
            text, n = re.subn(rf"(?<=[ '])({re.escape(c)})(?=[ ,.!?;:])", " ", text, flags=re.I)
            got += [next(w for w in fronts if w.rstrip("?") == c)] * bool(n)
        tokens = one.tokens(text)
        for i, t in enumerate(tokens):
            before, after = tokens[i - 1] if i else "", tokens[i + 1] if i + 1 < len(tokens) else ""
            if t == "c'" and after.startswith(("è", "era", "er", "sar")) and "c'è" in of:
                got.append("c'è")
                continue
            if t in ("cosa", "cose") and (t == "cose" or before in {"la", "una", "questa", "quella", "qualche", "ogni", "stessa", "altra", "prima", "bella", "sola"}):
                got.append("la cosa")
                continue
            base = two.bases(t)
            best = settled.get(t) or (base[0] if len(base) == 1 else None)
            if not best or any(b not in of for b in best):
                return None
            if best == ("chiamare",) and before in {"mi", "ti", "si", "ci", "vi"} and re.search(r"\b(chiamo|chiami|chiama|chiamate|chiamano)\b", t):
                got.append("chiamarsi")
                continue
            got += [of[b] for b in best]
            if len(t) > 3:
                maybe += [of[b] for b in two.known.get(t, []) if b in of]
        return got, maybe

    level = lambda found: max(lesson_of[w] for w in found[0])
    lessons = [{"von": a, "bis": b, "wendungen": [], "muster": [], "saetze": [], "formen": []} for a, b in cuts]
    unplaced = []
    for text, de, en in g.rows(HERE / "wendungen.txt"):
        found = split(text)
        unplaced += [] if found else [text]
        lessons[level(found) if found else basic - 1]["wendungen"].append([text, "", de, en])
    for form, de, en, text, tde, ten in g.rows(HERE / "muster.txt"):  # one a lesson, as soon as the example is readable
        found = split(text)
        unplaced += [] if found else [text]
        n = next(i for i in range(level(found) if found else basic - 1, len(lessons)) if not lessons[i]["muster"])
        lessons[n]["muster"].append([form, de, en, text, "", tde, ten])
    for word, kind, *f in g.rows(HERE / "formen.txt"):
        assert word in lesson_of, word
        forms = [x.strip() for x in f[0].split(", ")]
        if kind == "verb":
            table = list(zip(PERSONS if len(forms) == 6 else IT, forms)) + ([(PAST, f[1])] if f[1] else [])
        else:
            table = {"mehrzahl": [(PLURAL, f[0])], "kurz": [(BEFORE, f[0])], "form": list(zip(ADJECTIVE, f))}[kind]
        lessons[lesson_of[word]]["formen"].append([word, [[*name, x, ""] for name, x in table]])

    (tense, start), native = tenses(), natives()
    keep = lambda text: 8 <= len(text) <= 60 and re.fullmatch(r"[A-ZÈÀ][A-Za-zàèéìòù' ,]+[.?!]", text) and not HARSH.search(text) and text not in SKIP and not text.lower().startswith("tom ")
    found, credit = g.tatoeba("ita", HERE / "quellen", keep)
    done = {r[0] for r in g.rows(HERE / "wendungen.txt")}
    candidates = []
    for sid, text, de, en in found:
        tokens = one.tokens(text)
        capital = re.findall(r"(?<=[ '])[A-ZÈ]\w+", text)
        if sid in SKIP or credit[sid][1] not in native or text in done or not 2 <= len(tokens) <= 11 or HARSH.search(de) or re.search(r"\b(daß|muß|wuß|laß|bißchen|gewiß|läßt|eßt|ißt|\w+(üß|äß|aß|iß|uß)t)", de, re.I) or set(capital) - names:
            continue
        if UNCLEAR & set(tokens) or any(tense.get(t) == "alt" for t in tokens) or not fits(tokens, de, en, tense) or ("sei" in tokens and re.search(r"\b(six|sechs)\b", en + de)):
            continue
        if re.search(r"\b(Tom|Mary|Maria|John|Boston)\b", en + de):
            continue
        got = split(text)
        if got and got[0] and level(got) + 1 >= max(start.get(t, 0) for t in tokens if t != "vorrei"):
            done.add(text)
            row = [text, "", de, en, sid]
            # a form with two readings waits until both words were taught
            candidates.append((got[0], row) if not got[1] else (got[0] + [w for w in got[1] if lesson_of[w] > level(got)], row))
    for les, chosen in zip(lessons, g.choose(candidates, lesson_of, len(lessons), 28)):
        les["saetze"] = chosen
    cover = json.loads((HERE / "quellen.json").read_text(encoding="utf-8"))
    course = {"id": "italienisch", "sprache": "it-IT", "grund": basic, "quellen": cover, "woerter": entries,
              "themen": g.topics(HERE / "themen.txt", fronts), "lektionen": lessons}
    g.write(HERE, course, credit)
    print("ohne Platz:", unplaced, "| Kandidaten:", len(candidates))
    shown = {w for l in lessons for s in l["saetze"] for w in split(s[0])[0]}
    print("Wörter in Beispielsätzen:", len(shown))


if __name__ == "__main__":
    main()
