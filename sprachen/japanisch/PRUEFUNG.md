# Gegenprüfung

Den Kurs und das Spiel hat Claude geschrieben, und gegengelesen hat sie ein zweiter Durchgang, auch mit Claude. Beide sind KI. **Kein Muttersprachler hat etwas davon geprüft.** Eine KI kann beim zweiten Lesen dieselben Fehler übersehen wie beim ersten.

## Was geprüft wurde

| Teil | Umfang | Wie |
|---|---|---|
| Wörter | alle 1.528 | gelesen; Schreibung, Lesung und Englisch per Skript mit JMdict verglichen; Wörter mit gleicher Bedeutung herausgesucht |
| Wendungen und Muster | 125 und 45 | gelesen; Lesungen per Skript verglichen |
| Formen | 239 Wörter mit je 4 Formen | alle per Skript nach den Regeln nachgebildet, Ausnahmen (する, 来る, 行く, いい, ある …) mit dem Auge |
| Beispielsätze | alle 407, auch die nachgerückten | gelesen: Lesung, beide Übersetzungen, Inhalt |
| Themen | alle 37 | gelesen |
| Schrift | 208 Zeichen und Verbindungen | gelesen; keines doppelt |
| Spiel | alle Zeilen, Antworten, Zettel und Figuren | gelesen; Lesungen und Wortlisten per Skript; mit `BILDER.md` verglichen |
| Lizenzen und Zahlen | alle Quellen | Seiten der Quellen geöffnet, `3_test.py` neu gerechnet: gleiches Ergebnis |

## Was geändert wurde

**Wörter: 200 Bedeutungen.** Keine Lesung und keine Schreibung war falsch. Die meisten Änderungen sind kurze Hinweise, damit man ähnliche Wörter unterscheiden kann, etwa 帰る und 戻る, 予定 und 計画, やっと und ついに. Falsch oder irreführend waren vor allem:

- れる und られる hatten dieselbe Bedeutung. Jetzt steht dabei, zu welchen Verben sie gehören.
- 以上 hieß nur „mehr als“. Es heißt „so viel oder mehr“: 20歳以上 ist ab 20.
- 恋人 hieß „Geliebter, Geliebte“. Das klingt nach einer Affäre, gemeint ist der feste Partner.
- 楽しい hieß „lustig“. Es heißt, dass etwas Spaß macht.
- 君 passt nicht immer unter Freunden, sondern zu Gleichaltrigen oder Jüngeren.
- 早い heißt auch „schnell“, dann schreibt man meist 速い.

**Beispielsätze: 21 ausgetauscht.** Zwei hatten eine falsche Lesung: 猫嫌い (ねこぎらい) und 注意深く (ちゅういぶかく). Bei den anderen passte die Übersetzung nicht genau, oder das Deutsche oder Englische hatte Fehler. Sechs weitere sind beim Nachrücken durchgefallen, einer davon mit falscher Lesung: お家 (おうち). `4_kurs.py` lässt Sätze mit diesen drei Wörtern jetzt weg. Alle Gründe stehen in `ohne.txt`.

**Wendungen und Muster: 4.** また次に sagt man so nicht, jetzt steht dort 次はいつですか. Bei zwei Wendungen war die Übersetzung schief, bei einem Muster fehlte, dass es auch für Eigenschaftswörter gilt.

**Formen: 31 ergänzt.** Sie fehlten, obwohl das README sie versprach. Die vorhandenen 208 waren richtig.

**Themen: 6 Wörter umgeordnet**, zum Beispiel 数学 von den Zahlen zum Lernen.

**Spiel: 6 japanische Zeilen** und einige Übersetzungen:

- Nagi sagte beim Date „それは…ちょっと…“. So lehnt man auf Japanisch ab, sie freut sich aber. Jetzt: ちょっと…待ってください。…ありがとう。
- Hibiki „schreibt“ ihr Lied nicht mehr (書く), sie macht es (作る). Und das Lob danach steht in der Vergangenheit.
- Akane verabschiedet sich mit 会いましょう statt 会いますね.
- いつも一人でできます war schief, jetzt 一人でできます。いつも。
- Auf Spanisch fuhr Akane mit dem Auto, im Bild steht ein Schneemobil.

Orte, Jahreszeit und Tageszeit passen zusammen und zu `BILDER.md`. Bei jeder Frage passt genau eine Antwort.

**README:** Link zu opensubtitles.org ergänzt (darum bittet OPUS) und genauer gesagt, welche Wörter Formen haben.

## Was unsicher bleibt

- Ob eine Zeile natürlich klingt, kann nur jemand sicher sagen, der mit Japanisch aufgewachsen ist.
- Viele Unterschiede (大切 und 大事, 全て und 全部) sind feiner als ein kurzer Hinweis.
- Die Übersetzungen von Tatoeba wechseln zwischen du und Sie, unabhängig davon, wie höflich der japanische Satz ist. Sie bleiben unverändert.
- 知らせる ist kein eigenes Kurswort. Der Zerleger liest es als 知る + せる, deshalb kommt es in Beispielsätzen vor.
- In der Schrift fehlten ファ, フェ und ティ für ソファー, カフェ und パーティー. Sie stehen jetzt in einer eigenen Gruppe „für Fremdwörter“. Den Strich ー und das kleine っ erklärt die App unter „Aussprache“.
- Bei OpenSubtitles liegen die Rechte bei den Urhebern der Untertitel. Aus den Texten steht nichts im Repo, nur Zählungen.

## Das sollte ein Muttersprachler lesen

Spiel:

- 待っていました。今日を。 (Antwort an Nagi)
- 好きです。…あ、海が！海が好きです！ (Nagi)
- ちょっと…待ってください。…ありがとう。 (Nagi, neu)
- あ、待ってください！…今、行きますか。 (Nagi; mit もう wäre es natürlicher, das Wort kommt aber erst später)
- 私の声、聞きましたか。 (Hibiki; oder besser 聞こえましたか)
- 今はもう、みんなに話しません。二人です。 (Hibiki)
- 嬉しくて、声が…とても小さいです。 (Hibiki)
- 雪の人 für Schneemänner (Akane; das richtige Wort ist 雪だるま)
- 一人でできます。いつも。 (Akane, neu)

Kurs:

- 次はいつですか。 und ちょうだい。 (Wendungen)
- この電車は海に行きますか。 (Wendung)
- die Hinweise bei わ, かしら, 君, お前, なかなか, 結構
