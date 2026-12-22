# Chinesisch

Aus rund 48 Millionen Wörtern freier Texte: die Wörter, die in Gesprächen am häufigsten vorkommen.

| Quelle | Wörter | Gewicht | Lizenz |
|---|--:|--:|---|
| [OpenSubtitles 2018](https://opus.nlpl.eu/OpenSubtitles-v2018.php), jede 5. Zeile | 16,7 Mio. | 40 % | frei ladbar über OPUS, Rechte bei den Urhebern |
| [LCCC](https://huggingface.co/datasets/silver/lccc), jedes 6. Gespräch | 24,0 Mio. | 30 % | MIT laut Datensatz; stammt aus sozialen Medien |
| [Tatoeba](https://tatoeba.org) | 0,7 Mio. | 20 % | CC BY 2.0 FR |
| [TED2020](https://opus.nlpl.eu/TED2020-v1.php) | 6,3 Mio. | 5 % | CC BY-NC-ND (TED) |
| [Project Gutenberg](https://www.gutenberg.org): 7 Bücher von Lu Xun, Zhu Ziqing und Yu Dafu | 0,2 Mio. | 5 % | gemeinfrei in den USA |

Klassische Bücher sind nicht dabei, weil ihre Sprache stark vom heutigen Chinesisch abweicht.

## Ablauf

1. `1_zaehlen.py` zählt Wörter und Wortverbindungen je Quelle.
2. `2_rangliste.py` macht daraus `rangliste.tsv`. Ein Wort muss überall häufig sein, nicht nur in einer Quelle.
3. `bedeutungen.txt`: von Claude durchgesehen und mit Bedeutungen versehen. Namensteile, Wortreste und Schimpfwörter sind raus. `alltag_extra.txt` ist von Hand ergänzt.
4. `3_test.py` prüft die Liste an fremden Online-Texten: [TEST.md](TEST.md).
5. `themen.txt` ordnet jedes Wort genau einem von 33 Themen zu, von Claude sortiert.
6. `4_kurs.py` baut `web/kurs-chinesisch.json`.

Die Skripte brauchen `jieba` und `pypinyin`. Die Quellen müssen vorher in `quellen/` liegen, die Testtexte in `quellen/test/`.

## Gut zu wissen

- Kein Muttersprachler hat den Kurs geprüft. Bedeutungen, Wendungen und Satzmuster stammen von Claude, die Beispielsätze von Tatoeba.
- Die Aussprache der Wörter kommt aus CC-CEDICT, die der Sätze wird daraus zusammengesetzt.
- LCCC hat manche Wörter ganz entfernt (中国, 爸爸, 美国). Bei solchen Wörtern zählt die Quelle nicht mit.

## Lizenz

Der Code steht unter MIT. `web/kurs-chinesisch.json` enthält Daten aus [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) und steht deshalb unter CC BY-SA 4.0. Die Beispielsätze sind von Tatoeba (CC BY 2.0 FR), die letzte Zahl jedes Satzes ist seine Nummer: `tatoeba.org/sentences/show/<Nummer>`.
