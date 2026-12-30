# Eine neue Sprache hinzufügen

So entstehen die fertigen Kurse. Vorbild ist [Chinesisch](chinesisch/README.md). Jede Sprache hat einen eigenen Ordner, die Rohdaten liegen in `quellen/` und kommen nicht ins Repo.

## Umgang mit den Quellen

Die Tabellen in den Sprachordnern nennen die Quellen der Häufigkeitsanalyse. Öffentlich zugängliche Texte können weiterhin geschützt sein. Die Lizenz des fertigen Kurses gilt nicht für die Ausgangstexte.

- Vor dem Herunterladen den rechtmäßigen Zugang, die Nutzungsbedingungen und etwaige maschinenlesbare Vorbehalte gegen Text und Data Mining prüfen. Bei unklarer Grundlage die Quelle auslassen.
- Rohtexte und Testdaten in den lokalen Ordnern `quellen/` belassen und nicht in Git, Archive oder Installationspakete übernehmen.
- Bei einer Auswertung nach [§ 44b UrhG](https://www.gesetze-im-internet.de/urhg/__44b.html) die dafür angelegten Kopien löschen, sobald die Auswertung sie nicht mehr erfordert.
- Für übernommene Wörterbuchdaten, Beispielsätze und Übersetzungen die Quellen und Lizenzen separat dokumentieren.

## Ablauf

| Schritt | Ergebnis | Regel |
|---|---|---|
| 1. Zählen (`1_zaehlen.py`) | Häufigkeit je Quelle | Mindestens vier für die Auswertung zulässige Quellen, darunter Filme, Alltagssätze und Vorträge. Jede wird für sich gezählt. |
| 2. Rangliste (`2_rangliste.py`) | `rangliste.tsv` | Ein Wort muss überall häufig sein. Gesprochenes zählt am meisten. Gezählt wird die Grundform. |
| 3. Bedeutungen | `bedeutungen.txt`, `alltag_extra.txt` | Etwa 1.300 bis 1.500 Wörter. Jede Bedeutung auf Deutsch und Englisch, gegen ein freies Wörterbuch geprüft. Keine Namen, Wortreste und Schimpfwörter. |
| 4. Ordnung | `themen.txt`, `wendungen.txt`, `muster.txt`, `formen.txt` | Jedes Wort gehört zu genau einem Thema. In Lektion 1 stehen Wörter für ein erstes Gespräch. |
| 5. Test (`3_test.py`) | `TEST.md` | Abdeckung an Texten, die beim Zählen nicht dabei waren, mit Zufallsvergleich. Schlechte Ergebnisse stehen auch drin. |
| 6. Bauen (`4_kurs.py`) | `web/kurs-<name>.json`, `tatoeba-autoren.tsv` | Nur Sätze, deren Wörter alle schon dran waren. Autoren und Satznummern werden genannt. |
| 7. Gegenprüfung | `PRUEFUNG.md` | Jemand anderes prüft jede Bedeutung, Lesung und jeden Satz. Was unsicher bleibt, steht drin. |
| 8. Spiel | `web/spiel-<name>.json` | Drei Welten, jede mit eigener Figur. Die Dialoge benutzen nur Wörter, die bis dahin dran waren. |

`gemeinsam.py` hat die Teile, die jede Sprache braucht. `node --test tests/kurse.test.mjs` prüft jeden Kurs und jedes Spiel in `web/`.

## Der Kurs als Datei

```
id, sprache   "italienisch", "it-IT"
grund         so viele Lektionen sind Grundwortschatz, der Rest ist „Extra für Alltag und Reise“
quellen       {de, en, es}: ein Satz, woraus gezählt wurde und wie viel die Wörter abdecken
woerter       [Wort, Lesung, Deutsch, Englisch]   Lesung ist leer, wenn die Schrift reicht
themen        [Deutsch, Englisch, Spanisch, [Plätze in woerter]]
lektionen     {von, bis, wendungen, muster, saetze, formen}
  wendungen   [Satz, Lesung, Deutsch, Englisch]
  muster      [Form, Deutsch, Englisch, Beispiel, Lesung, Deutsch, Englisch]
  saetze      [Satz, Lesung, Deutsch, Englisch, Tatoeba-Nummer]
  formen      [Wort, [[Name Deutsch, Englisch, Spanisch, Form, Lesung], …]]   optional
schrift       [[Deutsch, Englisch, Spanisch, [[Zeichen, Umschrift], …]], …]   optional, etwa Hiragana
```

- **Lesung im Japanischen:** Kana. In Sätzen steht zwischen Wörtern und Partikeln ein Leerzeichen, Partikeln so, wie man sie schreibt (は, へ, を). Die App macht daraus Rōmaji.
- **Italienisch:** Hauptwörter stehen mit Artikel (`il libro`, `l'amico`), Verben in der Grundform. Weibliche und männliche Form stehen zusammen, wenn beide üblich sind.
- **Mehrere Bedeutungen** trennt ein Komma, die häufigste zuerst. Hinweise stehen in Klammern.

## Das Spiel als Datei

`welten` ist eine Liste wie in `web/spiel.json`. Abweichend davon:

- `satz` und `lesung` statt `zh`. Antworten sind `[Satz, Lesung]`, die richtige steht vorn. Lesung ist leer, wenn die Schrift reicht.
- `bild` ist der Anfang der Bildnamen: `ja1` steht für `spiel-ja1-karte.webp`, `-treffen`, `-reden`, `-date`. `bilder` nennt, was davon schon da ist. Fehlt etwas, zeichnet die App einen einfachen Ersatz aus `farbe` und `kulisse` (`meer`, `stadt` oder `berge`).
- `stufen`: Art und Lektionen von/bis. Zwischen zwei Begegnungen liegt immer mindestens ein Lernlevel. Wird ein Level verschoben, bekommt es seine alte Nummer als vierten Wert, damit die Sterne bleiben. `zettel` hat für jedes Level vor dem Date einen Eintrag, `null` dort, wo sie selbst steht.
- `woerter` je Zeile in `begegnung`, `gespraech` und `date`: alle Kurswörter, die in Satz, Antworten und Reaktion vorkommen, in der Schreibweise des Kurses. Der Test prüft, ob sie schon dran waren.

## Regeln für die Figuren

Alle sind erwachsen (mindestens 21), haben Beruf, Humor, Schwächen und einen eigenen Willen. Keine Klischees über ihr Land, nichts Anzügliches. Jede wohnt nur in ihrer Welt. Der Ort jedes Levels passt zum Bild der Karte, und das letzte Level ist das Date.

## Vor der Veröffentlichung

- Lizenzen aller Quellen stehen im README der Sprache, die von Wörterbuch und Beispielsätzen auch in den Einstellungen der App.
- Niemand behauptet, ein Muttersprachler habe geprüft, wenn das nicht stimmt.
- Alle Tests bestehen, und der Kurs ist einmal im Browser durchgespielt.
