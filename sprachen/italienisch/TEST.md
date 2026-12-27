# Ist das wirklich ein Grundwortschatz?

Geprüft wurden die 1370 Wörter aus `erste225.txt` und `bedeutungen.txt` an Texten, die beim Zählen nicht dabei waren. Das sind 1359 Grundformen, denn manche Karten sind feste Verbindungen oder Formen desselben Wortes.
Die Plauder-Chats stammen aus derselben Sammlung wie ein Teil der Zählung, aber aus einem Teil, der nie benutzt wurde. Sie stehen deshalb getrennt und zählen in der Statistik unten nicht mit.
Abdeckung heißt: So viel Prozent aller Wörter im Text gehören zu einem Wort der Liste. Gebeugte Formen zählen zur Grundform (`andiamo` zu `andare`), `della` zählt als `di` und `la`.

| Testtexte | Texte | Wörter | Abdeckung (95-%-Bereich) | Zufall aus allen Wörtern | Zufall aus den 4.000 häufigsten | Bestmöglich |
|---|--:|--:|--:|--:|--:|--:|
| Plauder-Chats (XPersona, zurückgelegter Teil) | 140 | 20,941 | **88.5%** (87.9–89.1) | 5.8% (höchstens 18.3%) | 32.1% (höchstens 50.2%) | 96.4% |
| Echte Gespräche (KIParla) | 125 | 24,804 | **84.7%** (83.8–85.7) | 5.6% (höchstens 18.3%) | 30.4% (höchstens 48.1%) | 95.8% |
| Bitten an ein Sprachgerät (MASSIVE) | 4,000 | 29,048 | **80.6%** (80.1–81.1) | 5.7% (höchstens 19.4%) | 30.2% (höchstens 50.6%) | 96.1% |
| Kurznachrichten (TWITTIRÒ) | 1,424 | 22,557 | **75.7%** (75.1–76.2) | 5.5% (höchstens 18.7%) | 28.8% (höchstens 48.4%) | 87.8% |
| Fragen an einen Chatbot (OASST2) | 329 | 5,356 | **78.2%** (76.4–79.9) | 5.7% (höchstens 18.1%) | 30.2% (höchstens 52.6%) | 100.0% |
| Nachrichten und Wikipedia (PUD) | 1,000 | 21,125 | **70.8%** (70.2–71.5) | 5.6% (höchstens 23.2%) | 28.9% (höchstens 49.3%) | 83.4% |
| Die fünf fremden Quellen, gleich gewichtet |  |  | **78.0%** | 5.6% (höchstens 19.3%) | 29.8% (höchstens 46.4%) | 85.9% |

## Statistik

- Zufallstest: 2 × 5,000 zufällige Listen gleicher Größe je Textsorte. So gut wie diese Liste waren davon höchstens 0. p ≤ 0.0001.
- Die 60 häufigsten kleinen Wörter (il, di, essere …) machen einen großen Teil jedes Textes aus. Ohne sie deckt die Liste noch 55.7% ab.
- Ein Wort aus der Liste ist in den Testtexten in 81% der Fälle häufiger als ein nicht gewähltes Wort aus den 4.000 häufigsten (50 % wäre Zufall).
- Die Reihenfolge stimmt mit den Testtexten überein: Spearman 0.61 über die 4.000 häufigsten, 0.69 innerhalb der Liste (0 wäre Zufall, 1 perfekt).
- 1294 von 1359 Grundformen kommen in den Testtexten vor.

## Wie viel bringt wie viel?

In der Reihenfolge des Kurses:

| Grundformen gelernt | Abdeckung |
|--:|--:|
| 100 | 51.6% |
| 220 | 58.7% |
| 500 | 69.1% |
| 800 | 74.0% |
| 1000 | 75.7% |
| 1359 | 78.0% |

## Was heißt das?

- Die Liste ist kein Zufall. Der Zufallstest allein wäre aber leicht zu bestehen, deshalb zählen vor allem der Vergleich mit den 4.000 häufigsten Wörtern, die Abdeckung ohne die kleinen Wörter und die Reihenfolge.
- Die Abdeckung zählt Wörter, nicht verstandene Sätze. Auch bei 80 % fehlt in fast jedem längeren Satz noch etwas. Zum Unterhalten reicht das nur, wenn der andere mithilft.
- Italienische Zahlen sind höher als chinesische, weil Artikel und Verhältniswörter ständig vorkommen. Die beiden Tests lassen sich nicht direkt vergleichen.
- Die Grundform wird nach Wörterbuch und Häufigkeit bestimmt, nicht nach dem Satz. Bei Wörtern mit zwei Bedeutungen (`porta`: Tür oder trägt) kann das falsch sein. Verglichen mit von Menschen geprüften Grundformen stimmten Haupt-, Tätigkeits-, Eigenschafts- und Umstandswörter zu 93% in echten Gesprächen (KIParla) und zu 89% in Kurznachrichten (TWITTIRÒ) überein. Beim Verbessern dieser Zuordnung haben wir auch in diese beiden Texte geschaut, ihre Zahlen können deshalb etwas zu gut sein. Die Wörter selbst standen vor dem Test fest.
- „Bestmöglich“ sind die gleich vielen häufigsten Wörter genau dieses Textes. Beim Chatbot kommen insgesamt weniger verschiedene Wörter vor, darum stehen dort 100 %.
- Die Nachrichten schneiden am schlechtesten ab: Der Kurs ist für Gespräche gemacht, nicht zum Zeitunglesen.
- Ein Vergleich mit einer offiziellen Wortliste, wie beim Chinesischen mit HSK, fehlt.
- Die Extra-Wörter (`alltag_extra.txt`: Monate, Zahlen, Einkaufen, Reisen) sind von Hand ergänzt und nicht mitgetestet.
- Namen, Schimpfwörter und die meisten Wörter zu Gewalt (`guerra`, `uccidere`) fehlen absichtlich. Das kostet etwas Abdeckung.

## Was fehlt

Häufigste Wörter der Testtexte, die nicht in der Liste sind: governo, email, riprodurre, evento, calendario, euro, inviare, arabo, imporre, roma, significato, utilizzare, riforma, de, promemoria, affermare, rimuovere, playlist, azione, medio, podcast, fornire, considerare, mail, presidente, eliminare, storico, marzo, volume, ministro, grado, elenco, unito, guerra, contenere, indicare, aumentare, avviare, twittare, lucere, formare, secolo, modello, tecnico, elencare, portico, linguaggio, codice, principale, materiale.

Nicht in den Testtexten gefunden: sete, buonanotte, assaggiare, braccio, arrabbiato, buttare, scommettere, benvenuto, poliziotto, baciare, onore, laggiù, riparare, guai, debole, ubriaco, bicchiere, completo, fantasma, delizioso, passione, arrabbiare, affare, signorina, inutile, incinto, vestire, prestare, penna, complicato, allenare, sincero, emozione, curioso, viso, geloso, ridicolo, rivista, scambiare, costume, lentamente, trucco, congratulazioni, bugiardo, pazienza, leggero, armadio, candela, miele, castello, verdura, misterioso, succo, parcheggio, cuoco, imbarazzante, passaporto, stufo, gomma, mezzanotte, ascensore, autunno, magro, cravatta, testardo.
