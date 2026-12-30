import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as I from "../web/i18n.mjs";

const code = ["app", "ics", "board", "side", "figur", "reader", "tippen", "abenteuer", "flamme", "zettel", "radio", "ebook", "leser", "sport", "planer", "notizen"].map((f) => readFileSync(new URL(`../web/${f}.mjs`, import.meta.url), "utf8")).join("\n");
const known = new Set(I.TEXTS.map(([de]) => de));
const parts = (s) => [...s.matchAll(/\{\w+\}/g)].map(String).sort().join();

test("every text has all three languages with the same parts, once", () => {
  assert.equal(known.size, I.TEXTS.length);
  for (const row of I.TEXTS) {
    assert.ok(row.length === 3 && row.every((x) => x.trim()), row[0]);
    assert.ok(parts(row[0]) === parts(row[1]) && parts(row[0]) === parts(row[2]), row[0]);
  }
});

test("every text used in the app is in the table, and every one in the table is used", () => {
  const used = new Set();
  const literal = '("(?:[^"\\\\]|\\\\.)*")';
  for (const m of code.matchAll(new RegExp(`\\btr\\(${literal}`, "g"))) used.add(JSON.parse(m[1]));
  for (const m of code.matchAll(new RegExp(`\\bmany\\([^"\\n]*?, ${literal}, ${literal}\\)`, "g"))) { used.add(JSON.parse(m[1])); used.add(JSON.parse(m[2])); }
  for (const line of code.split("\n").filter((l) => /^const (PIECE|BOOK) |^ {2}\w+: \["[^"]+", view/.test(l)))
    for (const m of line.matchAll(/", "([^"]+)"\]|: \["([^"]+)", view/g)) used.add(m[1] ?? m[2]);
  for (const m of code.matchAll(/tr\(late\.length === 1 \? "([^"]+)" : "([^"]+)"/g)) { used.add(m[1]); used.add(m[2]); }
  for (const m of code.matchAll(/tr\(days === 1 \? "([^"]+)" : "([^"]+)"/g)) { used.add(m[1]); used.add(m[2]); }
  assert.deepEqual([...used].filter((x) => !known.has(x)), []);
  assert.deepEqual([...known].filter((x) => !used.has(x)), []);
});

test("translating", () => {
  I.setLanguage("es");
  assert.equal(I.tr("Fällig: {name}", { name: "$& {n}" }), "Entrega: $& {n}");
  I.setLanguage("xx");
  assert.equal(I.language(), "de");
});
