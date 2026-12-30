# Italienisch

Aus rund 87 Millionen Wörtern verschiedener Textsammlungen: die Wörter, die in Gesprächen am häufigsten vorkommen.

[Hinweise zur Auswertung und Aufbewahrung der Rohdaten](../README.md#umgang-mit-den-quellen)

| Quelle | Wörter | Gewicht | Lizenz |
|---|--:|--:|---|
| [OpenSubtitles 2018](https://opus.nlpl.eu/datasets/OpenSubtitles), jede 8. Zeile | 72,8 Mio. | 50 % | frei ladbar über OPUS, Rechte bei den Urhebern |
| [Tatoeba](https://tatoeba.org) | 6,1 Mio. | 20 % | CC BY 2.0 FR |
| [XPersona](https://github.com/HLTCHKUST/Xpersona), Plaudern zu zweit | 2,2 Mio. | 15 % | MIT laut Repository |
| [TED2020](https://opus.nlpl.eu/datasets/TED2020) | 6,0 Mio. | 10 % | CC BY-NC-ND (TED) |
| [Project Gutenberg](https://www.gutenberg.org): 11 Bücher von Pirandello, Deledda, Aleramo, Bontempelli, Panzini und Collodi | 0,4 Mio. | 5 % | gemeinfrei in den USA, in der EU sind Aleramo und Bontempelli bis Ende 2030 geschützt |

Aus den Texten wird nur gezählt. Kein Satz aus Filmen, Vorträgen, Chats oder Büchern steht im Kurs.

## Ablauf

0. `0_woerterbuch.py` liest das englische Wiktionary (über [kaikki.org](https://kaikki.org/dictionary/Italian/)) und behält Formen, Geschlecht und Bedeutungen.
1. `1_zaehlen.py` zählt Wortformen je Quelle.
2. `2_rangliste.py` bringt jede Form auf ihre Grundform (`andiamo` zu `andare`, `della` zu `di` und `la`) und macht daraus `rangliste.tsv`. Ein Wort muss überall häufig sein, nicht nur in einer Quelle.
3. Wörter und Bedeutungen, von Claude ausgewählt und geschrieben:
   - `erste225.txt`: die ersten 15 Lektionen von Hand geordnet, für einfache Gespräche. Die Reihenfolge bleibt fest, denn die Dialoge im Spiel bauen darauf auf.
   - `bedeutungen.txt`: der übrige Grundwortschatz. Die Reihenfolge kommt aus der Rangliste.
   - `alltag_extra.txt`: Monate, Zahlen, Einkaufen und Reisen, von Hand ergänzt.
4. `3_test.py` prüft die Liste an fremden Texten: [TEST.md](TEST.md).
5. `themen.txt` ordnet jedes Wort genau einem Thema zu. `wendungen.txt`, `muster.txt` und `formen.txt` kommen in die Lektion, in der alle Wörter bekannt sind.
6. `4_kurs.py` baut `web/kurs-italienisch.json` und `tatoeba-autoren.tsv`. `weglassen.json` nennt Tatoeba-Sätze, die beim Durchlesen aussortiert wurden. `quellen.json` ist der Satz zur Herkunft in der App.

Die Skripte brauchen nur Python. Filme, Bücher, Tatoeba und Wörterbuch laden sie selbst nach `quellen/`. Von Hand dorthin gehören die italienischen Dateien von XPersona (`quellen/xpersona/`) und die Testtexte (`quellen/test/`).

## Gut zu wissen

- Kein Muttersprachler hat den Kurs oder das Spiel geprüft. Bedeutungen, Wendungen, Satzmuster und die Dialoge im Spiel stammen von Claude, die Beispielsätze von Tatoeba.
- Bedeutungen und Artikel wurden mit einem Skript gegen Wiktionary verglichen, Auffälliges wurde einzeln angesehen. Danach hat ein zweiter Claude alles noch einmal gelesen und verbessert: [PRUEFUNG.md](PRUEFUNG.md).
- Beispielsätze kommen nur von Tatoeba-Mitgliedern, die Italienisch als Muttersprache angeben.
- Hauptwörter stehen mit Artikel. Wo `l'` das Geschlecht versteckt, steht (m.) oder (f.) dabei.
- `tu` ist der Normalfall. `Lei` ist erklärt und als höflich markiert.
- Die geschriebene Vergangenheit (`andò`) kommt nicht vor, weil man in Gesprächen meist `è andato` sagt.
- XPersona ist aus dem Englischen maschinell übersetzt und nur zum Teil von Menschen verbessert. Darum zählt es weniger als Filme.
- Die Grundform wird ohne den Satz bestimmt. Bei Formen mit zwei Bedeutungen entscheidet, was häufiger ist.

## Lizenz

Der Code (`*.py`) steht unter MIT.

`web/kurs-italienisch.json` und alle Wortlisten hier (`*.txt`, `rangliste.tsv`) stehen unter [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Formen und Geschlecht kommen aus dem englischen [Wiktionary](https://en.wiktionary.org) (CC BY-SA 4.0), aufbereitet von [kaikki.org](https://kaikki.org), die Bedeutungen wurden damit geprüft. Die Daten wurden verändert: Wörter ausgewählt, Bedeutungen neu geschrieben, veraltete Formen weggelassen. Ohne Gewähr.

Die Beispielsätze und ihre Übersetzungen sind von [Tatoeba](https://tatoeba.org), Lizenz [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/), unverändert. Wer jeden Satz und jede Übersetzung geschrieben hat, steht mit den Satznummern in [tatoeba-autoren.tsv](tatoeba-autoren.tsv). Die letzte Zahl jedes Satzes im Kurs ist seine Nummer: `tatoeba.org/sentences/show/<Nummer>`.

Nur zum Messen in TEST.md benutzt, nichts davon ist im Repo: [KIParla Forest](https://github.com/UniversalDependencies/UD_Italian-KIParlaForest) (CC BY-NC-SA 4.0), [TWITTIRÒ](https://github.com/UniversalDependencies/UD_Italian-TWITTIRO) (CC BY-SA 4.0), [PUD](https://github.com/UniversalDependencies/UD_Italian-PUD) (CC BY-SA 3.0), [MASSIVE](https://github.com/alexa/massive) (CC BY 4.0), [OASST2](https://huggingface.co/datasets/OpenAssistant/oasst2) (Apache 2.0).
