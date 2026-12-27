"""Schritt 0: das Wörterbuch (Wiktionary über kaikki.org, 780 MB) durchlesen und nur das Nötige behalten.

Ergebnis: quellen/woerterbuch.json mit formen (Form -> Grundformen) und eintraege (Grundform -> Wortart, Geschlecht, Formen, Englisch).
"""
import collections
import json
import re
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
URL = "https://kaikki.org/dictionary/Italian/kaikki.org-dictionary-Italian.jsonl"
WORD = re.compile(r"[a-zàèéìíòóùú']+")
KINDS = {"noun", "verb", "adj", "adv", "pron", "prep", "conj", "det", "intj", "num", "article", "contraction", "particle", "phrase", "prep_phrase"}
DEAD = {"alt-of", "misspelling"}  # "archaic" says little here: one old sense marks the whole entry
ACCENTS = str.maketrans("àèéìíòóùú", "aeeiioouu")


def plain(form):
    """The tables mark the stress everywhere (andàre). In writing only the last letter keeps its accent."""
    return form[:-1].translate(ACCENTS) + form[-1:]


def main():
    forms, entries = collections.defaultdict(set), collections.defaultdict(list)
    with urllib.request.urlopen(URL, timeout=120) as res:
        for line in res:
            d = json.loads(line)
            word, kind = d["word"], d["pos"]
            if kind not in KINDS or not WORD.fullmatch(word):
                continue
            glosses, tags = [], set()
            for s in d["senses"]:
                bases = [b["word"] for b in s.get("form_of", [])]
                dead = DEAD & set(s.get("tags", []))
                if bases and not dead:
                    forms[word].update((plain(b), kind) for b in bases if WORD.fullmatch(plain(b)))
                elif s.get("glosses") and not dead and not re.match(r"(compound|apocopic form|alternative|obsolete|archaic|elided)", s["glosses"][-1], re.I):
                    glosses.append(s["glosses"][-1][:160])
                    tags |= set(s.get("tags", [])) & {"masculine", "feminine", "invariable", "plural-only"}
            if not glosses:
                continue
            forms[word].add((word, kind))
            head = " ".join(h.get("expansion", "") for h in d.get("head_templates", []))[:200]
            table = [[plain(f["form"]), f.get("tags", [])] for f in d.get("forms", []) if WORD.fullmatch(f["form"]) and "inflection-template" not in f.get("tags", [])]
            if kind != "verb":
                for f, t in table:
                    if {"plural", "feminine"} & set(t) and not {"obsolete", "archaic", "diminutive", "augmentative"} & set(t):
                        forms[f].add((word, kind))
            entries[word].append({"art": kind, "kopf": head, "tags": sorted(tags), "formen": table if kind != "verb" or len(word) < 14 else [], "en": glosses[:8]})
    out = {"formen": {f: sorted(map(list, b)) for f, b in forms.items()}, "eintraege": entries}
    (HERE / "quellen/woerterbuch.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    print(len(forms), "Formen,", len(entries), "Grundformen")


if __name__ == "__main__":
    main()
