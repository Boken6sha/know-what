# Japanisch

Aus rund 23 Millionen Wörtern verschiedener Textsammlungen: die Wörter, die in Gesprächen am häufigsten vorkommen.

[Hinweise zur Auswertung und Aufbewahrung der Rohdaten](../README.md#umgang-mit-den-quellen)

| Quelle | Wörter | Gewicht | Lizenz |
|---|--:|--:|---|
| [OpenSubtitles 2018](https://opus.nlpl.eu/datasets/OpenSubtitles), jede 2. Zeile | 8,6 Mio. | 35 % | frei ladbar über OPUS, Rechte bei den Urhebern; Untertitel von [opensubtitles.org](http://www.opensubtitles.org/) |
| [RealPersonaChat](https://github.com/nu-dialogue/real-persona-chat), Chats zwischen Freiwilligen | 4,4 Mio. | 30 % | CC BY-SA 4.0 |
| [Tatoeba](https://tatoeba.org) | 2,5 Mio. | 20 % | CC BY 2.0 FR |
| [TED2020](https://opus.nlpl.eu/datasets/TED2020) | 7,5 Mio. | 10 % | CC BY-NC-ND 4.0 (TED) |
| [Aozora Bunko](https://www.aozora.gr.jp): 14 Texte von Dazai, Miyazawa, Niimi, Sakaguchi, Oda, Kajii und Hori | 0,2 Mio. | 5 % | gemeinfrei in Japan (gestorben 1932 bis 1955) |

Aus Untertiteln, Vorträgen, Chats und Büchern steht nichts im Repo, nur wie oft ein Wort vorkommt.

## Ablauf

1. `1_zaehlen.py` lädt die Quellen und zählt jedes Wort in seiner Grundform: 食べました zählt als 食べる.
2. `2_rangliste.py` macht daraus `rangliste.tsv`. Ein Wort muss überall häufig sein, nicht nur in einer Quelle.
3. Die Wörter, von Claude durchgesehen und mit Lesung und Bedeutungen versehen. Namen, Wortreste und Schimpfwörter sind raus.
   - `erste225.txt`: die ersten 15 Lektionen in fester Reihenfolge, von Hand für einfache Gespräche ausgesucht. Die Dialoge des Spiels bauen darauf auf, deshalb bleibt diese Reihenfolge, wie sie ist.
   - `bedeutungen.txt`: der Rest des Grundwortschatzes, im Kurs nach Häufigkeit geordnet.
   - `alltag_extra.txt`: Wochentage, Monate, Reise und Essen, von Hand ergänzt.
4. `3_test.py` prüft die Liste an fremden Texten: [TEST.md](TEST.md).
5. `themen.txt` ordnet jedes Wort genau einem Thema zu. `wendungen.txt`, `muster.txt`, `formen.txt` und `schrift.txt` sind von Claude geschrieben.
6. `4_kurs.py` baut `web/kurs-japanisch.json` und `tatoeba-autoren.tsv`. In `ohne.txt` stehen Sätze, die beim Durchlesen aussortiert wurden.

`lesen.py` zerlegt Sätze in Kurswörter und schreibt sie in Kana. Die Skripte brauchen `fugashi` und `unidic-lite`. Die Quellen laden sie selbst nach `quellen/`.

## Gut zu wissen

- Kein Muttersprachler hat den Kurs geprüft. Bedeutungen, Wendungen und Satzmuster stammen von Claude, die Beispielsätze von Tatoeba. Gegengelesen hat ihn ein zweiter Durchgang mit Claude: [PRUEFUNG.md](PRUEFUNG.md).
- Jede Lesung der Wörter steht so in JMdict. Die Bedeutungen wurden mit den englischen aus JMdict verglichen.
- In den Sätzen muss die Lesung des Zerlegers zu der im Kurs passen, sonst fällt der Satz weg. Sätze mit Ziffern und mit Zahlen, die den Laut dahinter ändern (三匹 さんびき), sind deshalb nicht dabei.
- Der Kurs bringt zuerst die höfliche Sprache mit です und ます. Lockere und sehr höfliche Wörter sind gekennzeichnet.
- Manche Wörter stehen im Beispielsatz in Kana, obwohl der Kurs sie mit Kanji zeigt. Beides ist üblich.
- Die Formen stehen nur bei Verben und bei Eigenschaftswörtern auf い, und nur bei denen aus den ersten 55 Lektionen. Endungen wie たい haben keine.
- Einige Wörter haben noch andere Lesungen (後 auch ご, 開く auch ひらく). Der Kurs zeigt die, die zur Bedeutung gehört.
- Nur der englische Teil von JMdict wurde benutzt, weil die deutschen Einträge anderen gehören.

## Lizenz

Der Code (`*.py`) steht unter MIT.

`web/kurs-japanisch.json` und alle Wortlisten hier (`*.txt`, `rangliste.tsv`) stehen unter [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Sie nutzen Daten aus [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project), Eigentum der [Electronic Dictionary Research and Development Group](https://www.edrdg.org/), verwendet nach deren [Lizenz](https://www.edrdg.org/edrdg/licence.html). Die Daten wurden verändert: Wörter ausgewählt, Lesungen übernommen, Bedeutungen neu geschrieben und damit verglichen. Ohne Gewähr.

Benutzt ist JMdict vom 25. Dezember 2026. Zu jeder neuen Version des Kurses wird es neu geholt: `quellen/JMdict_e.gz` löschen, dann die Skripte 1 bis 4 laufen lassen.

Die Beispielsätze und ihre Übersetzungen sind von [Tatoeba](https://tatoeba.org), Lizenz [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/), unverändert; die Kana sind ergänzt. Wer jeden Satz und jede Übersetzung geschrieben hat, steht mit den Satznummern in [tatoeba-autoren.tsv](tatoeba-autoren.tsv). Die letzte Zahl jedes Satzes im Kurs ist seine Nummer: `tatoeba.org/sentences/show/<Nummer>`.

Testtexte, die nur für [TEST.md](TEST.md) gelesen wurden: [MASSIVE](https://github.com/alexa/massive) (CC BY 4.0), [UD Japanese GSD](https://github.com/UniversalDependencies/UD_Japanese-GSD) (CC BY-SA 4.0), [Wikivoyage](https://ja.wikivoyage.org) (CC BY-SA 4.0).
