# Ist das wirklich ein Grundwortschatz?

Geprüft wurden die 1343 Wörter aus `bedeutungen.txt` an Online-Texten, die beim Zählen nicht dabei waren.
Die Alltags-Chats stammen aus derselben Sammlung wie ein Teil der Zählung, aber aus einem Teil, der nie benutzt wurde. Sie stehen deshalb getrennt und zählen in der Statistik unten nicht mit.
Abdeckung heißt: So viel Prozent aller Wörter im Text stehen in der Liste.

| Testtexte | Texte | Wörter | Abdeckung (95-%-Bereich) | Zufall aus allen Wörtern | Zufall aus den 4.000 häufigsten | Bestmöglich |
|---|--:|--:|--:|--:|--:|--:|
| Alltags-Chats (LCCC, zurückgelegter Teil) | 4,000 | 89,870 | **78.6%** (78.2–78.9) | 3.8% (höchstens 14.0%) | 30.2% (höchstens 43.6%) | 84.1% |
| Gespräche (CrossWOZ) | 500 | 116,541 | **67.2%** (66.6–67.7) | 3.7% (höchstens 16.1%) | 26.6% (höchstens 41.8%) | 96.5% |
| Forenbeiträge (V2EX) | 140 | 23,117 | **58.3%** (54.4–62.1) | 3.8% (höchstens 11.2%) | 25.7% (höchstens 36.7%) | 78.8% |
| Hotelbewertungen | 4,000 | 291,504 | **68.9%** (68.5–69.2) | 3.8% (höchstens 13.1%) | 27.9% (höchstens 40.7%) | 85.5% |
| Lieferdienst-Bewertungen | 4,000 | 62,231 | **73.8%** (73.4–74.2) | 3.8% (höchstens 15.9%) | 29.3% (höchstens 46.9%) | 93.7% |
| Einkaufsbewertungen | 4,000 | 127,958 | **70.2%** (69.8–70.7) | 3.8% (höchstens 15.8%) | 28.1% (höchstens 40.2%) | 84.1% |
| Die fünf fremden Quellen, gleich gewichtet |  |  | **67.6%** | 3.8% (höchstens 13.1%) | 27.5% (höchstens 39.4%) | 81.2% |

## Statistik

- Zufallstest: 5,000 zufällige Listen gleicher Größe je Textsorte und Vergleich. So gut wie diese Liste waren davon höchstens 0. p ≤ 0.0002.
- Ein Wort aus der Liste ist in den Testtexten in 81% der Fälle häufiger als ein nicht gewähltes Wort aus den 4.000 häufigsten (50 % wäre Zufall).
- Die Reihenfolge stimmt mit den Testtexten überein: Spearman 0.60 über die 4.000 häufigsten, 0.60 innerhalb der Liste (0 wäre Zufall, 1 perfekt).
- 1335 von 1343 Wörtern kommen in den Testtexten vor.

## Vergleich mit der offiziellen Prüfung HSK

- HSK 1–4 (alt, 1193 Wörter) deckt 57.1% ab, die ersten 1193 Wörter dieser Liste 65.7%.
- 769 Wörter stehen in beiden Listen.

## Wie viel bringt wie viel?

| Wörter gelernt | Abdeckung |
|--:|--:|
| 100 | 36.0% |
| 300 | 48.7% |
| 500 | 53.7% |
| 800 | 60.3% |
| 1000 | 63.3% |
| 1343 | 67.6% |

## Was heißt das?

- Die Liste ist kein Zufall. Der Zufallstest allein wäre aber leicht zu bestehen, deshalb zählen vor allem der Vergleich mit den 4.000 häufigsten Wörtern, mit HSK und die Reihenfolge.
- Die Abdeckung zählt Wörter, nicht verstandene Sätze. Bei rund 70 % fehlt in fast jedem längeren Satz noch etwas. Zum Unterhalten reicht das nur, wenn der andere mithilft.
- Bewertungen und Reisegespräche benutzen eigene Wörter (Hotel, Preis, Lieferung). Einige davon stehen im Extra-Paket `alltag_extra.txt`. Das wurde zum Teil nach diesem Test ergänzt und ist darum nicht mitgetestet.
- Namen, einzelne Silben aus Namen und Schimpfwörter fehlen absichtlich. Das kostet etwas Abdeckung.

## Was fehlt

Häufigste Wörter der Testtexte, die nicht in der Liste sind: 餐馆、周边、服务、景点、餐、元、评分、价格、以上、与、入住、房、游玩、订、消费、一家、人均、前台、京东、宾馆、全、日、可、设施、餐厅、饼、及、难吃、外卖、员、质量、服务员、凉、地铁站、星、携程、赞、哪些、快递、单.

Nicht in den Testtexten gefunden: 亲爱、跳舞、分手、死亡、法国、玩笑、反对、早上好.
