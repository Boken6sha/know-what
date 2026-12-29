import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../web/leser.mjs";

test("pairs of picture pages: cover and wide pages alone, shift pairs the cover", () => {
  assert.deepEqual(R.spreads(5), [[0], [1], [2], [3], [4]]);
  assert.deepEqual(R.spreads(6, { two: true }), [[0], [1, 2], [3, 4], [5]]);
  assert.deepEqual(R.spreads(6, { two: true, shift: true }), [[0, 1], [2, 3], [4, 5]]);
  assert.deepEqual(R.spreads(7, { two: true, wide: (i) => i === 4 }), [[0], [1, 2], [3], [4], [5, 6]]);
  assert.deepEqual(R.spreads(0, { two: true }), []);
});

test("what the file says about left and right counts until the learner shifts", () => {
  const side = (i) => ({ 1: "alone", 2: "first", 3: "second", 4: "second", 5: "first" })[i] || "";
  assert.deepEqual(R.spreads(7, { two: true, side }), [[0], [1], [2, 3], [4], [5, 6]]);
  assert.deepEqual(R.spreads(4, { two: true, side: (i) => (i % 2 ? "second" : "first") }), [[0, 1], [2, 3]]);
  assert.deepEqual(R.spreads(7, { two: true, side, shift: true }), [[0, 1], [2, 3], [4, 5], [6]]);
});

test("turning never repeats and never skips a page, even when the pairs changed", () => {
  const groups = R.spreads(8, { two: true });
  assert.deepEqual(R.neighbour(groups, [1, 2], 1), [3, 4]);
  assert.deepEqual(R.neighbour(groups, [1, 2], -1), [0]);
  assert.equal(R.neighbour(groups, [0], -1), null);
  assert.equal(R.neighbour(groups, [7], 1), null);
  assert.deepEqual(R.neighbour(groups, [2, 3], 1), [4]);
  assert.deepEqual(R.neighbour(groups, [2, 3], -1), [1]);
});

test("arrow keys follow the eye, space and page keys the book", () => {
  assert.equal(R.keyStep("ArrowRight"), 1);
  assert.equal(R.keyStep("ArrowLeft"), -1);
  assert.equal(R.keyStep("ArrowRight", { rtl: true }), -1);
  assert.equal(R.keyStep("ArrowLeft", { rtl: true }), 1);
  for (const rtl of [false, true]) { assert.equal(R.keyStep(" ", { rtl }), "down"); assert.equal(R.keyStep("PageDown", { rtl }), "down"); assert.equal(R.keyStep("Home", { rtl }), "start"); }
  assert.equal(R.keyStep(" ", { shift: true }), "up");
  assert.equal(R.keyStep("x"), null);
});

test("taps: the outer thirds turn by what is seen, the middle does not", () => {
  assert.deepEqual([50, 150, 250].map((x) => R.tapStep(x, 300, false)), [-1, 0, 1]);
  assert.deepEqual([50, 150, 250].map((x) => R.tapStep(x, 300, true)), [1, 0, -1]);
});

test("place in the book and back", () => {
  const lengths = [100, 0, 300, 600];
  assert.equal(R.shareOf(lengths, 2, 0.5), 0.25);
  assert.deepEqual(R.placeOf(lengths, 0.25), { section: 2, part: 0.5 });
  assert.deepEqual(R.placeOf(lengths, 0), { section: 0, part: 0 });
  assert.deepEqual(R.placeOf(lengths, 1), { section: 3, part: 1 });
  for (const share of [0.05, 0.1, 0.4, 0.99]) { const p = R.placeOf(lengths, share); assert.ok(Math.abs(R.shareOf(lengths, p.section, p.part) - share) < 1e-9); }
  assert.deepEqual(R.placeOf([0, 0], 0.5), { section: 1, part: 0 });
  assert.deepEqual(R.placeOf([], 0.5), { section: 0, part: 0 });
  assert.equal(R.shareOf([], 0, 0), 0);
});

test("pages of the printed book do not depend on the font size", () => {
  assert.equal(R.pagesOf([1800, 900], "de"), 2);
  assert.equal(R.pagesOf([1800], "ja-JP"), 3);
  assert.equal(R.pagesOf([], ""), 1);
  assert.equal(R.pageAt(0, 10), 1);
  assert.equal(R.pageAt(1, 10), 10);
  for (let page = 1; page <= 337; page++) assert.equal(R.pageAt((page - 1) / 337, 337), page);
});

test("text area: whole lines, two pages only with room, bars never cover the text", () => {
  const look = { size: 19, line: 1.5, margin: 1 };
  for (const [w, h] of [[1500, 950], [390, 844], [900, 500], [320, 420]]) for (const vertical of [false, true]) for (const size of [13, 19, 34]) {
    const b = R.textBox(w, h, { ...look, size, vertical, dense: vertical }), wide = b.per * b.width + (b.per - 1) * b.gap;
    assert.ok(wide <= w && b.width > 0 && b.height > 0, `${w} ${size}`);
    assert.ok(b.top >= 52 && b.top + b.height <= h - 52, `${w}x${h} ${size} ${vertical}`);
    assert.equal((vertical ? b.width : b.height) % b.pitch, 0);
  }
  assert.equal(R.textBox(1500, 950, look).per, 2);
  assert.equal(R.textBox(390, 844, look).per, 1);
  assert.equal(R.textBox(1500, 950, { ...look, spread: "eins" }).per, 1);
  assert.equal(R.textBox(390, 844, { ...look, spread: "zwei" }).per, 1);
});

test("pictures: a pair has one height and fits, width fit may be taller than the window", () => {
  const [a, b] = R.pictureBox([1.5, 1.4], 1200, 800);
  assert.equal(a.height, b.height);
  assert.ok(a.width + b.width <= 1201 && a.height <= 800);
  assert.equal(R.pictureBox([1.5], 1000, 600)[0].height, 600);
  assert.equal(R.pictureBox([1.5], 1000, 600, { fit: "breite" })[0].height, 1500);
  assert.equal(R.pictureBox([1.5], 1000, 600, { zoom: 2 })[0].height, 1200);
});
