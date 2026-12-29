import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as G from "../web/spiel.mjs";
import * as K from "../web/kulisse.mjs";
import { inPinyin, normalise } from "../web/logic.mjs";

const file = (name) => new URL(`../web/${name}`, import.meta.url), json = (name) => JSON.parse(readFileSync(file(name), "utf8"));
const course = json("kurs-chinesisch.json"), { welten } = json("spiel.json");
const words = course.woerter.map(([front, reading, back]) => ({ front, reading, back }));
const D1 = "2026-03-01", D2 = "2026-03-02";

test("words become worlds", () => {
  const all = G.worldsOf(words, 3);
  assert.equal(all.length, 3);
  assert.ok(all.every((w) => w.length === 5 && w.every((l) => l.length === 15)));
  assert.equal(all[1][0][0].front, course.woerter[75][0]);
  assert.equal(G.worldsOf(words.slice(0, 19), 3).length, 0);
  const small = G.worldsOf(words.slice(0, 23), 3);
  assert.equal(small.length, 1);
  assert.equal(small[0].flat().length, 23);
  assert.ok(small[0].every((l) => l.length >= 4));
  assert.equal(G.worldsOf(words.slice(0, 160), 3).length, 2);
  course.lektionen.slice(0, 15).forEach((l, n) => assert.deepEqual([l.von, l.bis], [n * 15, n * 15 + 15])); // the game follows the lessons
});

test("levels open one after the other with two stars", () => {
  const game = {};
  assert.ok(G.levelOpen(game, "x", 0, 0) && !G.levelOpen(game, "x", 0, 1) && !G.worldOpen(game, "x", 1));
  game[G.key("x", 0, 0)] = { stars: 1 };
  assert.ok(!G.levelOpen(game, "x", 0, 1));
  assert.equal(G.nextLevel(game, "x", 0), 0);
  for (let l = 0; l <= G.LAST; l++) game[G.key("x", 0, l)] = { stars: 2 };
  assert.ok(G.levelOpen(game, "x", 1, 0) && !G.levelOpen(game, "y", 1, 0));
  assert.equal(G.nextLevel(game, "x", 0), G.LAST);
  assert.equal(G.hearts(game, "x", 0), 3);
  for (let l = 0; l <= G.LAST; l++) game[G.key("x", 0, l)] = { stars: 3 };
  assert.equal(G.hearts(game, "x", 0), 5);
  assert.equal(G.hearts({}, "x", 0), 0);
});

test("the third star needs another day, and stars are never lost", () => {
  const first = G.result(undefined, 10, 10, D1);
  assert.deepEqual([first.got, first.later, first.entry], [2, true, { stars: 2, best: 100, day: D1 }]);
  assert.equal(G.result(first.entry, 10, 10, D1).got, 2);
  const third = G.result(first.entry, 9, 10, D2);
  assert.deepEqual([third.got, third.entry.stars, third.entry.day], [3, 3, D1]);
  const bad = G.result(third.entry, 1, 10, D2);
  assert.deepEqual([bad.got, bad.entry.stars, bad.entry.best], [0, 3, 100]);
  assert.deepEqual([G.result(undefined, 3, 4, D1).got, G.result(undefined, 2, 4, D1).got, G.result(undefined, 1, 4, D1).got, G.result(undefined, 0, 0, D1).got], [2, 1, 0, 0]);
  assert.equal(G.result({ stars: 1, best: 60, day: "" }, 10, 10, D2).got, 2);
});

test("questions have one right answer among different ones", () => {
  const worlds = G.worldsOf(words, 3);
  for (const world of worlds) for (const level of [...G.LEVELS, ...welten.flatMap((w) => w.stufen)]) for (let i = 0; i < 3; i++) {
    const list = G.levelWords(world, level), asked = G.questions(level[0], list, world.flat());
    assert.ok(asked.length >= 6 && new Set(asked.map((q) => q.word.front)).size === asked.length);
    for (const q of asked.filter((x) => x.how !== "schreiben")) {
      assert.equal(q.choices.length, 4);
      assert.equal(q.choices.filter((c) => c === q.word).length, 1);
      assert.equal(new Set(q.choices.map((c) => c.back)).size, 4);
      assert.equal(new Set(q.choices.map((c) => c.reading)).size, 4);
    }
  }
  const weak = worlds[0].flat()[3];
  assert.ok(G.questions("alles", worlds[0].flat(), worlds[0].flat(), (w) => (w === weak ? 5 : 0)).some((q) => q.word === weak));
  assert.deepEqual(G.groups(words.slice(0, 15)).map((x) => x.length), [5, 5, 5]);
  assert.equal(G.groups(words.slice(0, 4)).flat().length, 4);
});

test("the characters only use words their world has taught", () => {
  const han = course.woerter.map(([w]) => w);
  const wrong = [];
  welten.forEach((w, n) => {
    for (const [part, kind] of [["begegnung", "treffen"], ["gespraech", "reden"], ["date", "date"]]) {
      const level = w.stufen.find(([k]) => k === kind);
      assert.equal(Boolean(level), Boolean(w[part]), `${w.id} ${part}`);
      if (!level) continue;
      const known = han.slice(0, (n * 5 + level[2] + 1) * 15);
      for (const s of w[part]) {
        for (const text of [s.zh, s.danach.zh, ...s.antworten]) {
          if (!G.madeOf(text, known)) wrong.push([w.id, part, text]);
          if (/\p{Script=Han}/u.test(inPinyin(course, text))) wrong.push(["pinyin", text]);
        }
        assert.equal(new Set(s.antworten).size, 3);
      }
    }
    assert.ok(han.slice(n * 75, n * 75 + 75).includes(w.figur.wort), w.figur.wort);
  });
  assert.deepEqual(wrong, []);
});

/** Learning and meeting take turns: never two meetings in a row, the first one by the middle of the way, no note where she stands herself. */
function spaced(w) {
  const near = w.stufen.flatMap(([k], l) => (["treffen", "reden", "date"].includes(k) ? [l] : [])), starts = w.stufen.some(([k]) => k === "treffen");
  assert.ok(near.every((l, i) => !i || l - near[i - 1] > 1), `${w.id} ${near}`);
  if (starts) assert.ok(near[0] >= 3 && near[0] <= 5, w.id);
  assert.equal(w.zettel.length, 10);
  assert.deepEqual(w.zettel.flatMap((z, l) => (z ? [] : [l])), starts ? near.slice(0, -1) : [], w.id);
  assert.deepEqual(w.stufen.map((s, l) => s[3] ?? l).sort((a, b) => a - b), G.LEVELS.map((_, l) => l), w.id);
}

test("stars stay with a level that was moved", () => {
  const order = welten[0].stufen, game = {}; // someone who had done the first eight levels of the old order
  for (let n = 0; n < 8; n++) game[`x:${n}`] = { stars: 2 };
  const at = order.findIndex(([k]) => k === "treffen");
  assert.equal(G.nextLevel(game, "x", 0, order), at);
  assert.ok(G.levelOpen(game, "x", 0, at, order) && !G.levelOpen(game, "x", 0, at + 1, order));
  assert.equal(G.starsOf(game, "x", 0, order.findIndex(([k]) => k === "schreiben"), order), 2);
  game[G.key("x", 0, at, order)] = { stars: 2 };
  assert.equal(order[G.nextLevel(game, "x", 0, order)][0], "reden");
});

test("every world is complete", () => {
  const texts = (x) => { for (const l of ["de", "en", "es"]) assert.ok(x[l]?.trim(), JSON.stringify(x)); };
  for (const [n, w] of welten.entries()) {
    assert.equal(w.weg.filter((p) => p[2]).length, G.LEVELS.length);
    assert.ok(w.weg.every(([x, y]) => x > 0 && x < 2000 && y > 0 && y < 1125));
    for (const kind of ["karte", "treffen", "reden", "date"]) assert.ok(existsSync(file(`spiel/spiel-${n + 1}-${kind}.webp`)));
    assert.ok(existsSync(file(`spiel/spiel-${w.id}.webp`)));
    assert.ok(w.figur.alter >= 21 && w.figur.werte.length === 5);
    for (const key of ["beruf", "art", "text", "mag", "magnicht", "traum", "spricht", "geheimnis", "schluss"]) texts(w.figur[key]);
    for (const line of [w.titel, w.anfang, ...w.orte, ...w.zettel.filter(Boolean), ...w.treffen, ...[...(w.begegnung || []), ...w.gespraech, ...w.date].flatMap((s) => [s, s.danach])]) texts(line);
    assert.deepEqual([w.stufen.length, w.orte.length, w.stufen.at(-1)[0]], [G.LEVELS.length, G.LEVELS.length, "date"]);
    assert.deepEqual(w.stufen.filter(([k]) => k === "neu").map((l) => l[1]), [0, 1, 2, 3, 4]);
    spaced(w);
    if ("innen" in w) assert.ok(existsSync(file(`spiel/spiel-${n + 1}-innen.webp`)));
    for (const pose of w.figur.posen) assert.ok(existsSync(file(`spiel/spiel-${w.id}-${pose}.webp`)), `${w.id} ${pose}`);
    assert.deepEqual([w.gespraech.length, w.date.length], [6, 8]);
  }
});

test("a damaged file does not break the game", () => {
  assert.deepEqual(normalise({ game: { a: 3, b: { stars: "x" }, c: { stars: 2, best: 80, day: D1 } } }).game, { c: { stars: 2, best: 80, day: D1 } });
  assert.deepEqual(normalise({ game: [] }).game, {});
});

test("numbers no star can have are put right", () => {
  assert.deepEqual(normalise({ game: { a: { stars: 99, best: 500, day: D1 }, b: { stars: -3 }, c: { stars: "2", day: 5 } } }).game,
    { a: { stars: 3, best: 100, day: D1 }, b: { stars: 0, best: 0, day: "" }, c: { stars: 2, best: 0, day: "" } });
});

test("there is always something to choose from, and only one of it is right", () => {
  const same = Array.from({ length: 20 }, (_, i) => ({ front: `w${i}`, reading: "", back: "gleich" }));
  assert.ok(G.questions("merken", same, same).every((q) => q.how === "schreiben"));
  const pool = course.woerter.slice(0, 75).map(([front, reading, back]) => ({ front, reading, back }));
  const senses = (x) => x.back.toLowerCase().replace(/\([^)]*\)/g, " ").split(/[,;/]/).map((s) => s.trim()).filter(Boolean);
  for (const word of pool) {
    const list = G.choicesFor(word, pool);
    for (const a of list) for (const b of list) if (a !== b) assert.ok(!senses(a).some((s) => senses(b).includes(s)) && a.front !== `${b.front}个`, `${a.front} ${b.front}`);
  }
});

test("a story with and without readings is told the same way", () => {
  const [w] = G.told(welten, (x) => `<${x}>`), s = w.date[0];
  assert.deepEqual([s.satz, s.lesung, s.antworten[0]], [welten[0].date[0].zh, `<${welten[0].date[0].zh}>`, [welten[0].date[0].antworten[0], `<${welten[0].date[0].antworten[0]}>`]]);
  const [own] = G.told([{ treffen: [{ satz: "", de: "x" }], gespraech: [], date: [{ satz: "Ciao!", lesung: "", antworten: [["Ciao!", ""]], danach: { satz: "Sì.", lesung: "" } }] }], () => assert.fail());
  assert.deepEqual([own.treffen[0].satz, own.date[0].satz, own.date[0].antworten[0], own.date[0].danach.lesung], ["", "Ciao!", ["Ciao!", ""], ""]);
});

test("stand-ins for pictures are valid drawings", () => {
  for (const kulisse of ["meer", "stadt", "berge"]) for (const part of ["karte", "treffen", "reden", "date"]) {
    const look = { id: `x${kulisse}`, kulisse, farbe: ["#3fae91", "#17594d", "#ffd98a"], figur: { farbe: "#c2306b" } };
    for (const src of [K.backdrop(look, part), K.silhouette(look)]) { const text = decodeURIComponent(src.slice(src.indexOf(",") + 1)); assert.match(text, /^<svg .*<\/svg>$/s); assert.doesNotMatch(text, /NaN|undefined/); }
  }
});

test("the way can have several gaps, and none of it is lost", () => {
  const way = [1, 2, 3, 4, 5, 6];
  assert.deepEqual(G.pieces(way, [1, 3]), [[1, 2], [3, 4], [5, 6]]);
  assert.deepEqual([G.pieces(way, 2), G.pieces(way, -1), G.pieces(way)], [[[1, 2, 3], [4, 5, 6]], [way], [way]]);
  for (const w of welten) {
    const parts = G.pieces(w.weg, w.luecke), spots = w.weg.filter((p) => p[2]);
    assert.equal(parts.flat().length, w.weg.length);
    assert.ok(parts.every((p) => p.length > 1), w.id);
    for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 95 * G.near(Math.min(a[1], b[1])), `${w.id} ${a} ${b}`);
  }
});
