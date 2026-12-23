<img src="logo/schriftzug.png" width="420" alt="know what: der Denker mit leuchtender Uhr">

# Know What

Eine kleine Windows-App für Studium und Alltag. Alles bleibt auf dem eigenen PC, ohne Konto. Internet brauchen nur der iCloud-Link, die Buchsuche und die KI-Anbindung, wenn du sie einrichtest.

<a href="https://cdn.jsdelivr.net/gh/Boken6sha/know-what@main/video/know-what.mp4"><img src="video/vorschau.webp" width="800" alt="Vorschau des Films: Tagesübersicht, Wochenplan, Tafeln, Sprachen, Bücher und die MIT-Lizenz"></a>

[▶ Ganzen Film mit Ton ansehen](https://cdn.jsdelivr.net/gh/Boken6sha/know-what@main/video/know-what.mp4) (46 Sekunden, Englisch, mit erfundenen Beispieldaten)

## Was sie kann

- **Heute:** Plan, To-dos, nahe Deadlines, fällige Wörter, Übungszeit und aktuelles Buch auf einen Blick
- **Deadlines:** Aufwand schätzen und mit „Einplanen“ auf die Tage davor verteilen
- **To-dos:** Aufgabe tippen, Enter, abhaken; Datum optional
- **Wochenplan:** Lerntermine pro Tag, Verpasstes auf heute verschieben
- **Ideen:** aufschreiben und selbst planen oder mit „Mit Claude planen“ einen Claude-Code-Chat öffnen, der die Schritte auf die Tafel legt
- **Der Denker auf der Startseite:** Er zeigt, wie dein Tag läuft, von Ruhe und Fokus bis Legende oder Alarm. Offene Deadlines kreisen als Blätter um ihn, Erledigtes als Sterne
- **Alles verknüpft:** Deadlines, Termine und To-dos kennen ihre Idee und ihren Plan. Beim Löschen fragt die App, was davon mit weg soll, und „Rückgängig“ holt alles zurück
- **Planung:** Tafel mit verbundenen Schritten und losen Klebezetteln, Notizblock, Vollbild und drei Looks (Glas, Detektiv-Korkwand, Sternkarte). Die App zeigt, was als Nächstes dran ist
- **Apple Kalender:** Termine aus einer .ics-Datei oder einem iCloud-Link holen, eigenen Plan als .ics speichern
- **Sprachen:** Sprache und Thema wählen und loslernen. Neue Wörter werden erst gezeigt, dann tippst du sie ein. Wiederholung in wachsenden Abständen, Vorlesen
- **Neue Sprachen:** ein fertiger Prompt lässt eine KI den Grundwortschatz aus freien Texten auszählen, statistisch prüfen und nach Themen sortieren; das Ergebnis importierst du
- **Chinesisch-Kurs:** 1.419 Wörter, nach 33 Themen oder in 95 Lektionen, aus 48 Millionen Wörtern freier Texte ausgezählt und [statistisch geprüft](sprachen/chinesisch/TEST.md), mit Aussprache, Satzbau, Beispielsätzen und Terminen für den Wochenplan
- **Instrument:** Übungszeit stoppen, Stücke mit Zieltempo, Metronom
- **Lernbücher:** fünf freie Bücher auf Englisch für Klavier, Gitarre und Geige, dazu eigene PDFs. Beim Spielen scrollt das Buch im eingestellten Tempo weiter
- **Bücher:** ein paar Wörter tippen, etwa „Dostoevski crime and punishment“, und das Buch mit Cover und Seitenzahl übernehmen (Suche über Open Library). Lesefortschritt in Prozent und nötige Seiten pro Tag bis zum Zieldatum
- **Einkaufsliste:** mehrere Dinge auf einmal, getrennt mit Komma

Die App gibt es auf Deutsch, Englisch und Spanisch, umschaltbar in den Einstellungen.

Die Oberfläche ist an Apples „Liquid Glass“ angelehnt und richtet sich nach dem hellen oder dunklen Modus von Windows.

## Starten

Doppelklick auf die Verknüpfung „Know What“ oder auf `lernplaner.pyw`.
Nötig sind Python 3.10 oder neuer und Edge oder Chrome, keine weiteren Pakete.

## Wörter importieren

Eine Textdatei (UTF-8) oder kopierte Liste, ein Wort pro Zeile. Nur die ersten zwei Spalten sind nötig:

```
# language: es-ES
word;meaning;reading;group;example;example_meaning
hola;hallo;;Begrüßung;¡Hola, Ana!;Hallo, Ana!
```

Die Kopfzeile darf fehlen oder die Spalten anders ordnen. Beim erneuten Import bleibt dein Lernstand erhalten.

## KI-Agenten anbinden

Claude, Antigravity und andere Programme mit MCP können To-dos, Deadlines, Ideen, Pläne und Lerntermine eintragen und ändern.
Löschen können sie nichts. Die App muss dafür nicht offen sein. Den Pfad bitte anpassen:

```
claude mcp add --scope user lernplaner -- python C:\Pfad\zu\know-what\lernplaner_mcp.py
agy mcp add lernplaner python C:\Pfad\zu\know-what\lernplaner_mcp.py
```

Danach reicht ein Satz wie „Trag die Matheklausur am 12. Februar ein und mach mir einen Lernplan“.
Was der Agent liest (Termine, To-dos, Ideen, Pläne), geht dabei an den Anbieter der KI.

Der Knopf bei den Ideen braucht die Claude-App für Windows. Der Text steht dort bereit und wird erst abgeschickt, wenn du es tust.
Die Vorgabe lässt sich in den Einstellungen ändern.

## Daten

`Lernplaner\daten.json` im Benutzerordner. Einmal am Tag entsteht eine Kopie in `Lernplaner\sicherungen`,
die letzten 14 bleiben erhalten. Eine Sicherung lässt sich in den Einstellungen speichern und laden.

Die App schickt selbst keine Benachrichtigungen. Exportierte Deadlines enthalten eine Erinnerung am Vortag um 9 Uhr,
die dann der Apple Kalender anzeigt.

## Tests

```
node --test tests/*.mjs
python -m unittest discover tests
```

## Lizenz

[MIT](LICENSE): kostenlos nutzen, ändern und weitergeben, auch kommerziell. Eine Ausnahme ist der Chinesisch-Kurs (`web/kurs-chinesisch.json`): Er enthält Daten aus CC-CEDICT und steht unter CC BY-SA 4.0, die Beispielsätze sind von Tatoeba (CC BY 2.0 FR). Mehr dazu in [sprachen/chinesisch](sprachen/chinesisch). Auch die Lernbücher (`web/noten-*.pdf`) und pdf.js haben eigene freie Lizenzen, siehe [noten/QUELLEN.md](noten/QUELLEN.md). Die Zeichnung der saudischen Flagge stammt aus [flag-icons](https://github.com/lipis/flag-icons) ([MIT](web/flags-LICENSE.txt)).
