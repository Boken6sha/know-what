# Ist das wirklich ein Grundwortschatz?

Geprüft wurden die 1451 Wörter aus `erste225.txt` und `bedeutungen.txt` an Texten, die beim Zählen nicht dabei waren.
Die Filme und Chats stammen aus denselben Sammlungen wie ein Teil der Zählung, aber aus Teilen, die nie gezählt wurden. Sie stehen deshalb getrennt und zählen in der Statistik unten nicht mit.
Abdeckung heißt: So viel Prozent aller Wörter im Text gehören zu einem Wort der Liste. Partikeln und Endungen wie は, を, ます und た zählen dabei als Wörter, so wie sie auch im Kurs stehen. Das hebt die Zahlen.

| Testtexte | Texte | Wörter | Abdeckung (95-%-Bereich) | Zufall aus allen Wörtern | Zufall aus den 4.000 häufigsten | Bestmöglich |
|---|--:|--:|--:|--:|--:|--:|
| Filme (OpenSubtitles, zurückgelegter Teil) | 800 | 475,186 | **80.2%** (79.9–80.5) | 6.1% (höchstens 21.1%) | 32.8% (höchstens 54.5%) | 86.2% |
| Chats (RealPersonaChat, zurückgelegter Teil) | 1,358 | 494,347 | **86.5%** (86.4–86.7) | 6.1% (höchstens 24.0%) | 34.0% (höchstens 58.5%) | 91.5% |
| Bitten an ein Gerät (MASSIVE) | 3,999 | 33,756 | **74.6%** (74.1–75.1) | 6.0% (höchstens 28.2%) | 30.7% (höchstens 53.7%) | 94.5% |
| Webtexte und Nachrichten (UD GSD) | 4,000 | 82,327 | **63.0%** (62.5–63.5) | 5.8% (höchstens 19.5%) | 28.6% (höchstens 48.2%) | 75.6% |
| Reiseführer (Wikivoyage) | 1,768 | 746,388 | **63.1%** (62.6–63.5) | 5.8% (höchstens 19.6%) | 27.9% (höchstens 45.9%) | 81.9% |
| Die drei fremden Quellen, gleich gewichtet |  |  | **66.9%** | 5.9% (höchstens 22.5%) | 29.0% (höchstens 52.2%) | 80.0% |

## Statistik

- Zufallstest: 5,000 zufällige Listen gleicher Größe je Textsorte und Vergleich. So gut wie diese Liste waren davon höchstens 0. p ≤ 0.0002.
- Ein Wort aus der Liste ist in den Testtexten in 71% der Fälle häufiger als ein nicht gewähltes Wort aus den 4.000 häufigsten (50 % wäre Zufall).
- Die Reihenfolge stimmt mit den Testtexten überein: Spearman 0.48 über die 4.000 häufigsten, 0.48 innerhalb der Liste (0 wäre Zufall, 1 perfekt).
- 1420 von 1451 Wörtern kommen in den drei fremden Quellen vor.

## Wie viel bringt wie viel?

Gezählt in der Reihenfolge des Kurses: erst die 225 für die ersten Gespräche, dann nach Häufigkeit.

| Wörter gelernt | Fremde Quellen | Filme (zurückgelegt) | Chats (zurückgelegt) |
|--:|--:|--:|--:|
| 100 | 45.5% | 51.1% | 58.7% |
| 225 | 49.1% | 56.3% | 63.4% |
| 500 | 57.9% | 72.1% | 76.2% |
| 800 | 60.9% | 75.4% | 79.5% |
| 1000 | 62.5% | 76.8% | 80.7% |
| 1451 | 66.9% | 80.2% | 86.5% |

## Ohne Partikeln und Endungen

Die kleinen Wörter wie は, が, です, ます und た machen einen großen Teil jedes Textes aus. Lässt man sie ganz weg, decken die übrigen Wörter der Liste noch so viel ab: fremde Quellen **47%**, Filme **65%**, Chats **73%**.

## Was heißt das?

- Die Liste ist kein Zufall. Der Zufallstest allein wäre aber leicht zu bestehen, deshalb zählen vor allem der Vergleich mit den 4.000 häufigsten Wörtern und die Reihenfolge.
- In Filmen und Chats hilft die Liste am meisten, denn dafür ist sie gemacht. In Reiseführern und Nachrichten fehlen viele Namen und Fachwörter.
- Die Abdeckung zählt Wörter, nicht verstandene Sätze. In fast jedem längeren Satz fehlt noch etwas. Zum Unterhalten reicht das nur, wenn der andere mithilft.
- Texte schreiben manches mit anderen Schriftzeichen als der Kurs. Gezählt wird trotzdem, auch wenn man die Zeichen noch nicht lesen kann.
- Namen, Zählwörter mit eigener Lesung und Schimpfwörter fehlen absichtlich. Das kostet etwas Abdeckung.
- `alltag_extra.txt` (Wochentage, Monate, Reise) ist von Hand ergänzt und nicht mitgetestet.

## Was fehlt

Häufigste Wörter der fremden Quellen, die nicht in der Liste sind: ぬ、市、リスト、再生、お、県、設定、線、つ、都市、追加、ドル、約、地、お店、的、州、語、部、地方、者、鉄道、地元、ライト、最新、交通、ら、観光、対する、使用、位置、作成、切符、列車、号、第、金曜日、区、非常、観光客.

Nicht in den fremden Quellen gefunden: いいえ、女の人、男の人、ええ、なるほど、開く、描く、おじいさん、おばあさん、あそこ、そろそろ、あいつ、痩せる、やばい、ほら、かわいそう、偉い、目が覚める、下手、プレゼント、おっしゃる、申す、でかい、追いかける、鞄、仲良く、謝る、褒める、イライラ、バイト、お願い.
