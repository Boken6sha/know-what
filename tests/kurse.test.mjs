import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import * as G from "../web/spiel.mjs";

// Rules every course and every story has to keep, see sprachen/README.md.
const web = new URL("../web/", import.meta.url), json = (name) => JSON.parse(readFileSync(new URL(name, web), "utf8"));
const names = readdirSync(web).map((f) => /^kurs-(\w+)\.json$/.exec(f)?.[1]).filter(Boolean);
const filled = (...x) => x.every((y) => typeof y === "string" && y.trim() && y === y.trim() && y === y.normalize("NFC"));
const KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー・\s\p{P}\p{N}A-Za-z～〜+]*$/u;

for (const id of names) {
  const c = json(`kurs-${id}.json`), reads = { "zh-CN": (x) => x && !/\p{Script=Han}/u.test(x), "ja-JP": (x) => x && KANA.test(x) }[c.sprache] || ((x) => x === "");
  test(`course ${id}: words, topics and lessons`, () => {
    assert.equal(c.id, id);
    assert.ok(c.woerter.length >= 1200);
    assert.equal(new Set(c.woerter.map(([w]) => w)).size, c.woerter.length, "a word twice");
    assert.deepEqual(c.woerter.filter((w) => w.length !== 4 || !filled(w[0], w[2], w[3]) || !reads(w[1])), []);
    assert.deepEqual(c.themen.flatMap((t) => t[3]).sort((a, b) => a - b), c.woerter.map((_, i) => i), "every word has one topic");
    assert.ok(c.themen.every(([de, en, es]) => filled(de, en, es)));
    c.lektionen.forEach((l, i) => assert.equal(l.von, i ? c.lektionen[i - 1].bis : 0));
    assert.equal(c.lektionen.at(-1).bis, c.woerter.length);
    assert.ok(c.lektionen.every((l) => l.bis - l.von >= 5 && l.bis - l.von <= 24) && c.grund > 0 && c.grund <= c.lektionen.length);
  });
  test(`course ${id}: sentences, patterns and forms`, () => {
    const wrong = [];
    for (const l of c.lektionen) {
      for (const [text, reading, de, en] of [...l.wendungen, ...l.saetze]) if (!filled(text, de, en) || !reads(reading)) wrong.push(text);
      for (const [form, de, en, text, reading, tde, ten] of l.muster) if (!filled(form, de, en, text, tde, ten) || !reads(reading)) wrong.push(form);
      for (const [word, list] of l.formen || []) if (!c.woerter.slice(0, l.bis).some(([w]) => w === word) || !list.every(([de, en, es, form, reading]) => filled(de, en, es, form) && reads(reading))) wrong.push(word);
    }
    assert.deepEqual(wrong, []);
    const numbers = c.lektionen.flatMap((l) => l.saetze.map((s) => s[4]));
    assert.equal(new Set(numbers).size, numbers.length);
    const credit = new Set(readFileSync(new URL(`../sprachen/${id}/tatoeba-autoren.tsv`, import.meta.url), "utf8").split("\n").map((l) => Number(l.split("\t")[0])));
    assert.deepEqual(numbers.filter((n) => !credit.has(n)), [], "every sentence names its author");
    if (id !== "chinesisch") assert.ok(filled(c.quellen.de, c.quellen.en, c.quellen.es));
    for (const [de, en, es, signs] of c.schrift || []) assert.ok(filled(de, en, es) && signs.every(([a, b]) => filled(a) && /^[a-zāīūēō]+$/.test(b)), de);
  });

  if (id === "chinesisch" || !existsSync(new URL(`spiel-${id}.json`, web))) continue; // the first story has its own tests
  const { welten } = json(`spiel-${id}.json`), all = (x) => assert.ok(["de", "en", "es"].every((l) => filled(x[l])), JSON.stringify(x));
  test(`story ${id}: complete, and only with words that were taught`, () => {
    assert.equal(welten.length, 3);
    assert.equal(new Set(welten.map((w) => w.figur.name)).size, 3);
    const place = new Map(c.woerter.map(([w], i) => [w, i])), early = [];
    for (const [n, w] of welten.entries()) {
      assert.equal(w.weg.filter((p) => p[2]).length, G.LEVELS.length);
      assert.ok(w.weg.every(([x, y]) => x > 0 && x < 2000 && y > 0 && y < 1125) && w.farbe.length === 3);
      assert.ok(w.figur.alter >= 21 && w.figur.werte.length === 5 && w.figur.werte.every((x) => x >= 1 && x <= 5));
      for (const k of ["beruf", "art", "text", "mag", "magnicht", "traum", "spricht", "geheimnis", "schluss"]) all(w.figur[k]);
      assert.deepEqual([w.stufen.length, w.orte.length, w.stufen.at(-1)[0]], [11, 11, "date"]);
      assert.deepEqual(w.stufen.filter(([k]) => k === "neu").map((l) => l[1]), [0, 1, 2, 3, 4]);
      const meets = w.stufen.findIndex(([k]) => k === "treffen");
      const near = w.stufen.flatMap(([k], l) => (["treffen", "reden", "date"].includes(k) ? [l] : []));
      assert.ok(near.every((l, i) => !i || l - near[i - 1] > 1) && near[0] <= 7, `${w.id} ${near}`);
      assert.deepEqual([w.zettel.length, w.zettel.flatMap((z, l) => (z ? [] : [l]))], [10, meets < 0 ? [] : near.slice(0, -1)]);
      assert.deepEqual(w.stufen.map((s, l) => s[3] ?? l).sort((a, b) => a - b), G.LEVELS.map((_, l) => l));
      assert.deepEqual([w.gespraech.length, w.date.length], [6, 8]);
      for (const x of [w.titel, w.anfang, ...w.orte, ...w.zettel.filter(Boolean), ...w.treffen]) all(x);
      for (const x of w.treffen) if (x.satz) assert.ok(reads(x.lesung), x.satz);
      assert.ok(place.get(w.figur.wort) >= n * 75 && place.get(w.figur.wort) < n * 75 + 75, w.figur.wort);
      for (const [part, kind] of [["begegnung", "treffen"], ["gespraech", "reden"], ["date", "date"]]) {
        const level = w.stufen.find(([k]) => k === kind), known = level && (n * 5 + level[2] + 1) * 15;
        assert.equal(Boolean(level), Boolean(w[part]?.length), `${w.id} ${part}`);
        for (const s of w[part] || []) {
          all(s); all(s.danach);
          assert.equal(new Set(s.antworten.map(([a]) => a)).size, 3);
          for (const [text, reading] of [[s.satz, s.lesung], [s.danach.satz, s.danach.lesung], ...s.antworten]) assert.ok(filled(text) && reads(reading), text);
          assert.ok(s.woerter.length > 0, s.satz);
          early.push(...s.woerter.filter((x) => !(place.get(x) < known)).map((x) => [w.id, part, s.satz, x]));
        }
      }
      for (const name of w.bilder) assert.ok(existsSync(new URL(`spiel/spiel-${name === "figur" ? w.id : `${w.bild}-${name}`}.webp`, web)), name);
    }
    assert.deepEqual(early, []);
  });
}

test("lessons are grouped by level without a gap", async () => {
  const { lessonLevels } = await import("../web/logic.mjs"), { readFileSync } = await import("node:fs");
  for (const id of ["chinesisch", "japanisch", "italienisch"]) {
    const course = JSON.parse(readFileSync(new URL(`../web/kurs-${id}.json`, import.meta.url), "utf8")), levels = lessonLevels(course);
    assert.deepEqual(levels.map(([name]) => name), ["A1", "A2", "B1"]);
    assert.deepEqual([levels[0][1], levels.at(-1)[2]], [0, course.grund]);
    levels.slice(1).forEach(([, from], i) => assert.equal(from, levels[i][2]));
  }
});
