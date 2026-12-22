# Lernplaner

Eine kleine Windows-App für Studium und Alltag. Alles bleibt auf dem eigenen PC, ohne Konto. Internet braucht nur der iCloud-Link.

## Was sie kann

- **Heute:** Plan, To-dos, nahe Deadlines, fällige Karten, Übungszeit und aktuelles Buch auf einen Blick
- **Deadlines:** Aufwand schätzen und mit „Einplanen“ auf die Tage davor verteilen
- **To-dos:** Aufgabe tippen, Enter, abhaken; Datum optional
- **Wochenplan:** Lerntermine pro Tag, Verpasstes auf heute verschieben
- **Apple Kalender:** Termine aus einer .ics-Datei oder einem iCloud-Link holen, eigenen Plan als .ics speichern
- **Karteikarten:** Wiederholung in wachsenden Abständen, ganze Vokabellisten einfügen, Wörter vorlesen lassen
- **Instrument:** Übungszeit stoppen, Stücke mit Zieltempo, Metronom
- **Bücher:** Lesefortschritt und nötige Seiten pro Tag bis zum Zieldatum
- **Einkaufsliste:** mehrere Dinge auf einmal, getrennt mit Komma

## Starten

Doppelklick auf die Verknüpfung „Lernplaner“ oder auf `lernplaner.pyw`.
Nötig sind Python 3.10 oder neuer und Edge oder Chrome, keine weiteren Pakete.

## Daten

`Lernplaner\daten.json` im Benutzerordner. Einmal am Tag entsteht eine Kopie in `Lernplaner\sicherungen`,
die letzten 14 bleiben erhalten. Eine Sicherung lässt sich in den Einstellungen speichern und laden.

Die App schickt selbst keine Benachrichtigungen. Exportierte Deadlines enthalten eine Erinnerung am Vortag um 9 Uhr,
die dann der Apple Kalender anzeigt.

## Tests

```
node --test tests/logic.test.mjs tests/ics.test.mjs
python -m unittest discover tests
```

## Lizenz

[MIT](LICENSE): kostenlos nutzen, ändern und weitergeben, auch kommerziell.
