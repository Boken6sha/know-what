<img src="logo/schriftzug.png" width="420" alt="know what: ein offenes Buch mit Haken und Stern">

# Know What

Eine kleine Windows-App für Studium und Alltag. Alles bleibt auf dem eigenen PC, ohne Konto. Internet brauchen nur der iCloud-Link und die KI-Anbindung, wenn du sie einrichtest.

## Was sie kann

- **Heute:** Plan, To-dos, nahe Deadlines, fällige Wörter, Übungszeit und aktuelles Buch auf einen Blick
- **Deadlines:** Aufwand schätzen und mit „Einplanen“ auf die Tage davor verteilen
- **To-dos:** Aufgabe tippen, Enter, abhaken; Datum optional
- **Wochenplan:** Lerntermine pro Tag, Verpasstes auf heute verschieben
- **Ideen:** aufschreiben und mit „Mit Claude planen“ einen Claude-Code-Chat öffnen, der daraus einen Plan macht
- **Apple Kalender:** Termine aus einer .ics-Datei oder einem iCloud-Link holen, eigenen Plan als .ics speichern
- **Sprachen:** Vokabeln eintippen statt nur anschauen, Wiederholung in wachsenden Abständen, ganze Wortlisten einfügen, Wörter vorlesen lassen
- **Chinesisch-Kurs:** 1.419 Wörter in 95 Lektionen, aus 48 Millionen Wörtern freier Texte ausgezählt und [statistisch geprüft](sprachen/chinesisch/TEST.md), mit Aussprache, Satzbau, Beispielsätzen und Terminen für den Wochenplan
- **Instrument:** Übungszeit stoppen, Stücke mit Zieltempo, Metronom
- **Bücher:** Lesefortschritt und nötige Seiten pro Tag bis zum Zieldatum
- **Einkaufsliste:** mehrere Dinge auf einmal, getrennt mit Komma

Die App gibt es auf Deutsch, Englisch und Spanisch, umschaltbar unten in der Seitenleiste.

Die Oberfläche ist an Apples „Liquid Glass“ angelehnt und richtet sich nach dem hellen oder dunklen Modus von Windows.

## Starten

Doppelklick auf die Verknüpfung „Know What“ oder auf `lernplaner.pyw`.
Nötig sind Python 3.10 oder neuer und Edge oder Chrome, keine weiteren Pakete.

## KI-Agenten anbinden

Claude, Antigravity und andere Programme mit MCP können To-dos, Deadlines, Ideen und Lernpläne eintragen und ändern.
Löschen können sie nichts. Die App muss dafür nicht offen sein. Den Pfad bitte anpassen:

```
claude mcp add --scope user lernplaner -- python C:\Pfad\zu\know-what\lernplaner_mcp.py
agy mcp add lernplaner python C:\Pfad\zu\know-what\lernplaner_mcp.py
```

Danach reicht ein Satz wie „Trag die Matheklausur am 12. Februar ein und mach mir einen Lernplan“.
Was der Agent liest (Termine, To-dos, Ideen), geht dabei an den Anbieter der KI.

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

[MIT](LICENSE): kostenlos nutzen, ändern und weitergeben, auch kommerziell. Ausnahme ist der Chinesisch-Kurs (`web/kurs-chinesisch.json`): Er enthält Daten aus CC-CEDICT und steht unter CC BY-SA 4.0, die Beispielsätze sind von Tatoeba (CC BY 2.0 FR). Mehr dazu in [sprachen/chinesisch](sprachen/chinesisch).
