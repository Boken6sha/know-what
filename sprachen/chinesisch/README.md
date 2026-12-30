# Chinesisch

Aus rund 48 Millionen Wörtern verschiedener Textsammlungen: die Wörter, die in Gesprächen am häufigsten vorkommen.

[Hinweise zur Auswertung und Aufbewahrung der Rohdaten](../README.md#umgang-mit-den-quellen)

| Quelle | Wörter | Gewicht | Lizenz |
|---|--:|--:|---|
| [OpenSubtitles 2018](https://opus.nlpl.eu/datasets/OpenSubtitles), jede 5. Zeile | 16,7 Mio. | 40 % | frei ladbar über OPUS, Rechte bei den Urhebern |
| [LCCC](https://huggingface.co/datasets/silver/lccc), jedes 6. Gespräch | 24,0 Mio. | 30 % | MIT laut Datensatz; stammt aus sozialen Medien |
| [Tatoeba](https://tatoeba.org) | 0,7 Mio. | 20 % | CC BY 2.0 FR |
| [TED2020](https://opus.nlpl.eu/datasets/TED2020) | 6,3 Mio. | 5 % | CC BY-NC-ND (TED) |
| [Project Gutenberg](https://www.gutenberg.org): 7 Bücher von Lu Xun, Zhu Ziqing und Yu Dafu | 0,2 Mio. | 5 % | gemeinfrei in den USA |

Klassische Bücher sind nicht dabei, weil ihre Sprache stark vom heutigen Chinesisch abweicht.

## Ablauf

1. `1_zaehlen.py` zählt Wörter und Wortverbindungen je Quelle.
2. `2_rangliste.py` macht daraus `rangliste.tsv`. Ein Wort muss überall häufig sein, nicht nur in einer Quelle.
3. `bedeutungen.txt`: von Claude durchgesehen und mit Bedeutungen versehen. Namensteile, Wortreste und Schimpfwörter sind raus. `alltag_extra.txt` ist von Hand ergänzt.
4. `3_test.py` prüft die Liste an fremden Online-Texten: [TEST.md](TEST.md).
5. `themen.txt` ordnet jedes Wort genau einem von 33 Themen zu, von Claude sortiert.
6. `4_kurs.py` baut `web/kurs-chinesisch.json` und `tatoeba-autoren.tsv`. Dafür braucht es die Tatoeba-Dateien `*_sentences_detailed`, nur in ihnen stehen die Autoren.

Die Skripte brauchen `jieba` und `pypinyin`. Die Quellen müssen vorher in `quellen/` liegen, die Testtexte in `quellen/test/`.

## Gut zu wissen

- Kein Muttersprachler hat den Kurs geprüft. Bedeutungen, Wendungen und Satzmuster stammen von Claude, die Beispielsätze von Tatoeba.
- Die Aussprache der Wörter kommt aus CC-CEDICT, die der Sätze wird daraus zusammengesetzt.
- LCCC hat manche Wörter ganz entfernt (中国, 爸爸, 美国). Bei solchen Wörtern zählt die Quelle nicht mit.

## Lizenz

Der Code (`*.py`) steht unter MIT.

`web/kurs-chinesisch.json` und alle Wortlisten hier (`*.txt`, `rangliste.tsv`) stehen unter [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Sie enthalten oder nutzen Daten aus [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict), veröffentlicht von MDBG; CEDICT © 1997, 1998 Paul Andrew Denisowski. Die Daten wurden verändert: Wörter ausgewählt, Bedeutungen gekürzt und ins Deutsche übertragen, Aussprache mit Tonzeichen geschrieben. Ohne Gewähr.

Die Beispielsätze und ihre Übersetzungen sind von [Tatoeba](https://tatoeba.org), Lizenz [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/), unverändert. Wer jeden Satz und jede Übersetzung geschrieben hat, steht mit den Satznummern in [tatoeba-autoren.tsv](tatoeba-autoren.tsv). Die letzte Zahl jedes Satzes im Kurs ist seine Nummer: `tatoeba.org/sentences/show/<Nummer>`.
