# Spiel: was noch kommt

Das Spiel ist spielbar. Bilder der Figuren und Musik entstehen später mit Gemini und werden dann hier eingebaut.
Die Texte zum Einfügen für alle Posen stehen auf der (privaten) Prompt-Seite: https://claude.ai/artifact/8YspfPAnehpRNa66RMyERN

## Bilder der Figuren

Bisher hat jede Figur ein Bild. Diese Posen kommen in den Dialogen schon vor, die häufigsten zuerst:

- [ ] **Mei:** lachen, scheu, reden, gruss, tee, denken, liebe, verwirrt. Dazu ein neues Grundbild, beim jetzigen ist der Kopf oben abgeschnitten
- [ ] **Ray:** lachen, reden, frech, scheu, gruss, ungeduldig, foto, liebe, verwirrt
- [ ] **Yin:** reden, scheu, lachen, sterne, liebe, gruss, denken, verwirrt, lesen
- [ ] **Chibi-Figur, die auf der Karte läuft:** mit Gemini im Stil der Karten. Gebraucht werden Stehen von vorn, zwei Laufbilder von der Seite und zwei von hinten, alle gleich groß und mit einfarbig grünem Hintergrund. Bis dahin läuft die gezeichnete Figur (`walker()` in `web/abenteuer.mjs`)

Einbauen: freigestellt als `web/spiel-<name>-<pose>.webp` ablegen, etwa `spiel-mei-lachen.webp`, und die Pose in `web/spiel.json` bei `figur` eintragen: `"posen": ["lachen"]`. Fehlt eine Pose, zeigt das Spiel das Grundbild.

## Bilder für Japanisch und Italienisch

Bis dahin zeigt das Spiel einfache Kulissen und Schattenrisse. Alle Texte zum Einfügen und die Dateinamen stehen in den beiden Listen:

- [ ] **Japanisch:** Karten, Szenen und Posen für Nagi, Hibiki und Akane ([BILDER.md](sprachen/japanisch/BILDER.md))
- [ ] **Italienisch:** Karten, Szenen und Posen für Nina, Bianca und Livia ([BILDER.md](sprachen/italienisch/BILDER.md))

## Musik

- [ ] Je Welt ein ruhiges Stück für die Karte: Teehaus am Abend, Nachtmarkt nach dem Regen, Sternwarte bei Nacht
- [ ] Je Welt ein Stück für das Date
- [ ] Kurze Klänge für richtig, falsch und Sterne
- [ ] In der App: Schalter und Lautstärke, leiser beim Vorlesen und bei Hör-Leveln, nahtlose Schleife. Der Server in `lernplaner.pyw` kennt noch keine Tondateien (`TYPES`)

## Film (`video/know-what.mp4`, 46 Sekunden)

Gebaut ohne Schnittprogramm, alles aus Code (Quellen liegen auf dem PC im Ordner `know-what-video/quelle`, nicht im Repo):
`seed.mjs` füllt die App mit Beispieldaten, `shots.mjs` fotografiert die echte App in Edge ohne Fenster, `film.html` ist der Film als Webseite,
`render.mjs` macht daraus jedes der 2.760 Bilder einzeln, `song.py` berechnet die Musik (120 Schläge pro Minute), ffmpeg fügt alles zusammen.

- [ ] Zeigt noch weder das Spiel noch das Tippen. Neue Szenen nach „1,419 Chinese words“ (etwa bei Sekunde 24): die drei Karten mit laufender Figur, ein Gespräch, ein Date, danach kurz das Tippen
- [ ] Am besten erst mit den neuen Posen, der Chibi-Figur und der Musik drehen
- [ ] Abspann ergänzen: Die Bilder des Spiels stehen nicht unter MIT
- [ ] Danach `video/vorschau.webp` und die Länge in der README anpassen

## Prüfen

- [ ] Chinesische Sätze in `web/spiel.json` von jemandem lesen lassen, der gut Chinesisch kann
- [ ] Dasselbe für Japanisch und Italienisch. Die Sätze, bei denen es sich am meisten lohnt, stehen in `PRUEFUNG.md` im Ordner der Sprache
- [ ] Unter Windows und mit echter Vorlesestimme testen
- [ ] Bei Picsart, ElevenLabs und Gemini nachsehen, ob Bilder und Musik im öffentlichen Repo stehen dürfen

## Später

- [ ] Eingesprochene Sätze der Figuren (vorher Preis schätzen)
- [ ] Welten 4 bis 19: Karten, Szenen, Figuren und Geschichten. Die Wörter dafür sind im Kurs schon da
