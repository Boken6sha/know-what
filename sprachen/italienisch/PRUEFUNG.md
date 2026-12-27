# Gegenprüfung Italienisch

Geschrieben hat den Kurs und das Spiel eine KI (Claude). Geprüft hat sie ein zweiter Durchlauf derselben KI. **Kein Muttersprachler hat etwas davon geprüft.** Beide können dieselben Fehler übersehen.

## Was geprüft wurde

| Teil | Wie | Geändert |
|---|---|--:|
| 1.477 Wörter | alle gelesen; Artikel, Geschlecht und Bedeutung zusätzlich mit einem Skript gegen Wiktionary verglichen | 111 Bedeutungen |
| 130 Wendungen, 39 Satzmuster | alle gelesen | 4 und 5 |
| 285 Formen-Tabellen | Verben mit einem Skript gegen Wiktionary, dazu alle Tabellen gelesen | 3 |
| 392 Beispielsätze | alle gelesen, auch die nachgerückten | 31 ersetzt |
| 34 Themen | alle Zuordnungen gelesen | 9 Wörter verschoben, 2 Themen umbenannt |
| 50 Dialogrunden im Spiel und alle Texte darum | jede Zeile in vier Sprachen gelesen; Wörter, Orte und Posen mit einem Skript verglichen | 13 Stellen |
| Lizenzen und Zahlen | Seiten der Quellen neu aufgerufen, `3_test.py` neu gerechnet | 5 Stellen in README und TEST |

Die Wörter selbst und ihre Reihenfolge sind gleich geblieben. Falsche Artikel oder Schreibfehler wurden nicht gefunden. `3_test.py` ergab dieselben Zahlen wie vorher.

## Die wichtigsten Fehler

**Formen und Regeln**

- `riflettere`: Als Vergangenheit stand `ho riflesso` (gespiegelt). Für „nachdenken“ heißt es `ho riflettuto`.
- „der, die, das im Nebensatz ist immer che“ war falsch. Nach `di`, `a`, `con`, `per` steht `cui`.
- „Vergangenheit mit essere bei Bewegung“ war zu einfach, denn es heißt `ho camminato`.
- Bei `bello` und `quello` fehlten `begli` und `quegli`.

**Bedeutungen**

- `parere` hatte „meinen“ als Bedeutung, richtig ist „scheinen“.
- `speciale` und `particolare` standen als „besonders“ da, es sind aber Eigenschaften: „besonderer“.
- Bei `le` fehlte „sie“ (mehrere, weiblich), bei `cassa` die Kiste, bei `esame` und `orario` ein Teil im Englischen.
- `la pena` nannte im Deutschen und Englischen die Bedeutungen in anderer Reihenfolge.
- `ciao` ist jetzt als Wort für Leute markiert, die man duzt.
- Viele Paare waren nicht zu unterscheiden, etwa `fiero` und `orgoglioso`, `viso` und `volto`, `restare` und `rimanere`. Sie haben jetzt einen kurzen Hinweis wie „(wie restare)“.

**Beispielsätze**

- Übersetzung falsch: Bei `Mi ha presentato sua sorella` stand im Deutschen das Umgekehrte. `un professore` war im Deutschen Professor und im Englischen „teacher“.
- Wörtlich aus dem Englischen: `un programma da mantenere`, `viaggiare sulla luna`, `giocare al gioco`.
- Unnatürlich: `Io prendo sempre un autobus`, `mangia solo della frutta`.
- Unpassend: ein Satz über die schlecht fahrende Ehefrau. Ein nachgerückter Satz über „die Russen“ fiel auch heraus.
- Schlechtes Deutsch: „Kannst du uns ihn suchen helfen?“

**Themen**

- `tradurre` stand bei Liebe und Freundschaft, `elettrico` bei Charakter und Aussehen, `il computer` bei Stadt und Land.

**Spiel**

- `la pioggia ha un altro ragazzo` („einen anderen Freund“) machte die spielende Person zum Mann. Jetzt: `la pioggia ama solo il vento`.
- `bellissimo` kam vor, bevor es gelernt wird.
- `Siamo alla radio` ist jetzt `Siamo in radio`, `una casa di acqua` jetzt `una casa d'acqua`.

**README und TEST**

- Zwei Links zu OPUS gingen nicht mehr.
- Bei den Büchern steht jetzt, dass zwei Autoren in der EU noch geschützt sind. Aus den Büchern wird nur gezählt.
- „Wörter zu Gewalt fehlen“ stimmte nicht ganz, es fehlen die meisten.

## Was unsicher bleibt

- **Nebentöne.** Ob `volto`, `parere` oder `là` heute wirklich so klingen wie beschrieben, weiß ein Muttersprachler besser. Das ist auch je nach Gegend verschieden.
- **`Io`, `lui`, `lei` in Beispielsätzen.** Viele Tatoeba-Sätze nennen die Person, obwohl man sie im Gespräch meist weglässt (`Io ho comprato un ombrello`). Das ist richtig, klingt aber betont.
- **Männlich und weiblich.** Einige Beispielsätze gelten nur für einen Mann oder nur für eine Frau, ohne dass es dabeisteht. Bei den Wendungen steht es jetzt dabei.
- **Mehrere richtige Antworten.** Bei Wörtern wie `pazzo` und `matto` bleibt die Wahl trotz Hinweis fast Geschmackssache.
- **Fremde Herkunft.** Ob ein Tatoeba-Mitglied wirklich Muttersprachler ist, beruht auf dessen eigener Angabe.
- **TED und Filme.** Die Rechte liegen bei den Urhebern. Aus den Texten wird nur gezählt, eine rechtliche Prüfung ist das nicht.

## Das sollte ein Muttersprachler lesen

Spiel:

1. Nina: `Oggi il mare è bello. Ma io sto qui.` (oder `resto qui`?)
2. Nina: `Faccio barche, ma non posso andare in barca.`
3. Nina: `Anche tu mi piaci. Come una bella barca!`
4. Bianca: `Vuoi vedere dove faccio radio?`
5. Bianca: `Vieni ancora in radio, domani notte?` (oder `Torni`?)
6. Bianca: `Quella che ami tu.`
7. Bianca: `Senti? Alla radio ci sono io!`
8. Livia: `Lì c'è la luce … e la cena.`
9. Livia: `Torni anche quando c'è la pioggia?` (`quando piove` kommt erst später dran)
10. Livia: `Ti voglio bene. … Lo dico io, non Conte.`

Kurs:

1. `Le vacanze sono finite ora.`
2. `I prezzi stanno crescendo.` (oder `salendo`?)
3. `Devo organizzare i miei pensieri.`
4. `Non so quasi nulla a riguardo.` (oder `al riguardo`?)
5. `Sto andando su per le scale.`
6. `Voglio fare la sua conoscenza.`
7. Die Hinweise bei `là`, `oppure`, `capitare`, `abito`, `volto` und `luogo`
