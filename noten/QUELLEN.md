# Woher die Lernbücher kommen

`bauen.py` macht aus den heruntergeladenen Originalen die Dateien `web/noten/noten-*.pdf` und die Titelbilder `web/noten/noten-*.png`.

| Datei | Buch | Autor | Jahr | Instrument | Lizenz | Quelle |
| --- | --- | --- | --- | --- | --- | --- |
| noten-ltc.pdf | Learning the Code, Book 1 | James L. King III | 2003 | Klavier | © 2003 James Legrand King III. GNU FDL 1.1 oder neuer (voller Text im Buch ab Seite 3, unveränderlicher Abschnitt „Introduction for teachers“). Auf archive.org auch unter [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/) veröffentlicht. Inhalt unverändert. „Learning The Code“ ist laut Buch eine Marke von James L. King III | https://archive.org/details/LearningTheCode |
| noten-hanon.pdf | The Virtuoso Pianist, Part I | C. L. Hanon, gesetzt von Steve Taylor und Javier Ruiz-Alma (Mutopia) | 2015 (Notensatz) | Klavier | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Inhalt unverändert | https://www.mutopiaproject.org/ftp/HanonCL/virtuoso-pianist-pt1/ |
| noten-carcassi.pdf | Preludes in Progressive Keys, op. 59 | M. Carcassi, herausgegeben von G. C. Santisteban, gesetzt von Jeffrey Olson (Mutopia) | 2017 (Notensatz) | Gitarre | gemeinfrei | https://www.mutopiaproject.org/ftp/CarcassiM/O59/CarcassiMethodPreludes/ |
| noten-foden.pdf | Foden's Grand Method for Guitar, Book 1 | William Foden (gestorben 1947) | 1920 | Gitarre | gemeinfrei. Ohne den neueren Umschlag und die Biografie, Seiten in Schwarz-Weiß | https://archive.org/details/fodens-grand-method-for-guitar-book-1 |
| noten-eichberg.pdf | Method for the Violin | Julius Eichberg (gestorben 1893) | 1873 | Geige | gemeinfrei. Ohne die Werbeseiten, Seiten in Schwarz-Weiß | https://archive.org/details/loc-american-sheet-mus-2023818347-method-for-the-violin (Library of Congress) |

Die Titelbilder zeigen die erste Seite des jeweiligen Buchs und stehen unter derselben Lizenz.

„Gemeinfrei“ gilt hier für Deutschland (70 Jahre nach dem Tod aller Beteiligten, § 64 UrhG) und die USA (vor 1931 erschienen). In anderen Ländern kann es anders sein. Beteiligte: Foden († 1947), Eichberg († 1893), Carcassi († 1853) und sein Herausgeber Santisteban († 1919). Hanon starb 1900, sein vermutlicher Übersetzer Theodore Baker 1934. Der Vermerk „Copyright 1920, Renewed 1948“ auf der ersten Seite von Foden stammt aus dem Original; dieser Schutz ist abgelaufen.

Die PDFs zeigt pdf.js 4.10.38 von Mozilla an (`web/pdf.min.mjs`, `web/pdf.worker.min.mjs`), Apache-Lizenz 2.0, siehe `pdfjs-LICENSE`: https://github.com/mozilla/pdf.js. Darin steckt OpenJPEG als WebAssembly (BSD-2-Clause), siehe `openjpeg-LICENSE`.
