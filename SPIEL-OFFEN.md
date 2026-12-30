# Spiel: was noch kommt

Das Spiel ist spielbar.
Die Texte zum Einfügen für die Posen von Mei, Ray und Yin liegen auf der privaten Prompt-Seite des Entwicklers.

## Bilder der Figuren

Gemacht mit ChatGPT, jede Pose mit eigenem Stand. Der erste Eintrag bleibt offen, bis das Bild da ist:

- [x] **Mei:** neues Grundbild und alle acht Posen
- [x] **Ray:** alle neun Posen
- [x] **Yin:** reden, scheu, lachen, sterne, liebe, gruss, verwirrt, lesen, denken
- [x] **Figur auf der Karte:** `web/spiel/spiel-lauf.webp`, vier Bilder je Reihe: zur Seite gehen, nach hinten gehen, stehen (nur das erste)
- [x] **Laternen und Sockel:** je Welt eigene (`web/spiel/spiel-lampe-1.webp` bis `-3`, `web/spiel/spiel-stein-1.webp` bis `-3`). Japanisch und Italienisch benutzen bis auf Weiteres dieselben

Einbauen: freigestellt als `web/spiel/spiel-<name>-<pose>.webp` ablegen, etwa `spiel-mei-lachen.webp`, und die Pose in `web/spiel.json` bei `figur` eintragen: `"posen": ["lachen"]`. Fehlt eine Pose, zeigt das Spiel das Grundbild.

## Bilder für Japanisch und Italienisch

Bis dahin zeigt das Spiel einfache Kulissen und Schattenrisse. Alle Texte zum Einfügen und die Dateinamen stehen in den beiden Listen:

- [ ] **Japanisch:** Karten, Szenen und Posen für Nagi, Hibiki und Akane ([BILDER.md](sprachen/japanisch/BILDER.md))
- [ ] **Italienisch:** Karten, Szenen und Posen für Nina, Bianca und Livia ([BILDER.md](sprachen/italienisch/BILDER.md))

## Musik

Die sechs Lieder kommen aus der Google Gemini App (siehe [Musikverzeichnis](MUSIK.md)) (`web/spiel/lied-<Welt>-karte.ogg` und `-date.ogg`). Sie sind so geschnitten, dass das Ende in den Anfang übergeht. Die kurzen Klänge berechnet `web/klang.mjs` selbst.

- [x] Lieder mit Gemini machen und einbauen
- [x] Je Welt ein ruhiges Stück für die Karte: Teehaus am Abend, Nachtmarkt nach dem Regen, Sternwarte bei Nacht
- [x] Je Welt ein Stück für das Date
- [x] Kurze Klänge für richtig, falsch und Sterne
- [x] In der App: Schalter und Lautstärke, leiser beim Vorlesen, still in Hör-Leveln, nahtlose Schleife

## Film (`video/know-what.mp4`, 46 Sekunden)

Gebaut ohne Schnittprogramm, alles aus Code (Quellen liegen auf dem PC im Ordner `know-what-video/quelle`, nicht im Repo):
`seed.mjs` füllt die App mit Beispieldaten, `shots.mjs` fotografiert die echte App in Edge ohne Fenster, `film.html` ist der Film als Webseite,
`render.mjs` macht daraus jedes der 2.760 Bilder einzeln, `song.py` berechnet die Musik (120 Schläge pro Minute), ffmpeg fügt alles zusammen.

- [ ] Zeigt noch weder das Spiel noch das Tippen. Neue Szenen nach „1,419 Chinese words“ (etwa bei Sekunde 24): die drei Karten mit laufender Figur, ein Gespräch, ein Date, danach kurz das Tippen
- [ ] Am besten erst mit den neuen Posen, der Chibi-Figur und der Musik drehen
- [ ] Abspann ergänzen: Die Bilder und Lieder des Spiels stehen unter CC BY 4.0
- [ ] Danach `video/vorschau.webp` und die Länge in der README anpassen

## Prüfen

- [ ] Chinesische Sätze in `web/spiel.json` von jemandem lesen lassen, der gut Chinesisch kann. Claude hat sie durchgesehen und acht steife oder falsche Sätze verbessert, das ersetzt keinen Muttersprachler
- [ ] Dasselbe für Japanisch und Italienisch. Die Sätze, bei denen es sich am meisten lohnt, stehen in `PRUEFUNG.md` im Ordner der Sprache
- [ ] Unter Windows und mit echter Vorlesestimme testen
- [x] Herkunft der zwölf Musikdateien und Bearbeitungen in [MUSIK.md](MUSIK.md) dokumentiert.
- [ ] Bei neuen Medien vor der Veröffentlichung Herkunft, Nutzungsbedingungen und Rechte an Vorlagen prüfen.

## Später

- [ ] Eingesprochene Sätze der Figuren (vorher Preis schätzen)
- [ ] Welten 4 bis 19: Karten, Szenen, Figuren und Geschichten. Die Wörter dafür sind im Kurs schon da
