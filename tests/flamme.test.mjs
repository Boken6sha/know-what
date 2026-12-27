import test from "node:test";
import assert from "node:assert/strict";
import * as F from "../web/flamme.mjs";
import * as L from "../web/logic.mjs";

const T = "2026-12-26", day = (n) => L.addDays(T, n);
/** "xx-x" as days up to yesterday, or up to today with a last sign for today. */
const days = (signs, end = T) => [...signs].flatMap((c, i) => (c === "x" ? [L.addDays(end, i - signs.length + 1)] : []));
const run = (signs, end = T) => F.flame(days(signs, end), end);
function random(seed) { return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }

test("the flame counts learned days, and today stays open until midnight", () => {
  assert.deepEqual(run(""), { count: 0, record: 0, rest: 0, next: 7, used: [], since: 0, lit: false, out: false, stage: 0 });
  assert.equal(run("x").count, 1);
  assert.equal(run("x").lit, true);
  const open = run("xxx-");
  assert.deepEqual([open.count, open.lit, open.out, open.since], [3, false, false, 0]);
  const over = run("xxx--"); // no rest day yet
  assert.deepEqual([over.count, over.record, over.out], [0, 3, true]);
  assert.deepEqual([run("xxx--x").count, run("xxx--x").record, run("xxx--x").out], [1, 3, false]);
});

test("seven learned days earn a rest day, two at most", () => {
  assert.deepEqual([run("xxxxxx").rest, run("xxxxxx").next], [0, 1]);
  assert.deepEqual([run("x".repeat(7)).rest, run("x".repeat(7)).next], [1, 7]);
  assert.deepEqual([run("x".repeat(14)).rest, run("x".repeat(14)).next], [2, null]);
  assert.equal(run("x".repeat(60)).rest, 2);
  // after one was used from a full stock, seven new days earn the next
  assert.equal(run(`${"x".repeat(20)}-${"x".repeat(6)}`).rest, 1);
  assert.equal(run(`${"x".repeat(20)}-${"x".repeat(7)}`).rest, 2);
  // days learned before a break are not lost for the next rest day
  assert.deepEqual([run("xxxx---xxx").count, run("xxxx---xxx").rest], [3, 1]);
});

test("a missed day takes a rest day and the flame lives on", () => {
  const x = run("xxxxxxx--");
  assert.deepEqual([x.count, x.rest, x.used, x.since, x.out], [7, 0, [day(-1)], 1, false]);
  assert.deepEqual([run("xxxxxxx-x").count, run("xxxxxxx-x").since], [8, 0]);
  assert.equal(run("xxxxxxx---").out, true);
  const two = run(`${"x".repeat(14)}--x`);
  assert.deepEqual([two.count, two.rest, two.used], [15, 0, [day(-2), day(-1)]]);
  // too long a break: what was used stays used, and nothing is taken once the flame is out
  const long = run(`${"x".repeat(14)}------x`);
  assert.deepEqual([long.count, long.record, long.rest, long.used], [1, 14, 0, [day(-6), day(-5)]]);
});

test("the stages", () => {
  for (const [n, stage] of [[1, 0], [2, 0], [3, 1], [6, 1], [7, 2], [29, 2], [30, 3], [99, 3], [100, 4], [364, 4], [365, 5], [2000, 5]]) assert.equal(run("x".repeat(n)).stage, stage, String(n));
  assert.equal(run("").stage, 0);
});

/** The same rules once more, told day by day. */
function dayByDay(signs) {
  let count = 0, record = 0, rest = 0, earned = 0;
  [...signs].forEach((c, i) => {
    if (c === "x") { count += 1; if (rest < 2) { earned += 1; if (earned === 7) { earned = 0; rest += 1; } } } else if (i < signs.length - 1 && count) { if (rest) rest -= 1; else count = 0; }
    record = Math.max(record, count);
  });
  return { count, record, rest };
}
test("any history: the same as day by day, and never out of bounds", () => {
  const r = random(7);
  for (let i = 0; i < 1500; i += 1) {
    const often = r(), signs = Array.from({ length: 1 + Math.floor(r() * 90) }, () => (r() < 0.3 + often * 0.7 ? "x" : "-")).join(""), list = days(signs), x = F.flame(list, T);
    const { count, record, rest } = x;
    assert.deepEqual({ count, record, rest }, dayByDay(signs), signs);
    assert.ok(rest >= 0 && rest <= F.STOCK && record >= count && count <= list.length);
    assert.ok(x.used.every((d) => !list.includes(d) && d < T));
    // order, doubles and days after today change nothing
    assert.deepEqual(F.flame([...list].reverse().concat(list, day(1), day(400)), T), x);
    // learning today never makes anything worse
    const more = F.flame([...list, T], T);
    assert.ok(more.count >= Math.max(1, count) && more.record >= record && more.rest >= rest);
  }
});

test("a clock set back or ahead does no harm", () => {
  const list = days("xxxx");
  assert.equal(F.flame(list, day(-1)).count, 3); // back by a day: tomorrow's learning waits
  assert.equal(F.flame(list, "2000-01-01").count, 0);
  assert.equal(F.flame(list, T).count, 4); // and is there again
  assert.equal(F.flame(["2000-01-01", ...list], T).count, 4); // a day from a dead clock
  assert.equal(F.flame([...list, "2031-05-05"], T).count, 4);
});

test("change of the clocks, new year and leap day are ordinary days", () => {
  for (const end of ["2026-03-31", "2026-10-27", "2027-01-02", "2028-03-01"]) assert.equal(run("xxxxx", end).count, 5, end);
});

test("only time between answers counts, at most 30 seconds each", () => {
  let now = 0;
  const w = F.stopwatch(() => now), after = (sec, cap) => { now += sec * 1000; return w.take(cap); };
  assert.equal(after(100), 0); // nothing began
  w.start();
  assert.equal(after(12), 12);
  assert.equal(after(3600), 30);
  assert.equal(after(20, 5), 5);
  assert.equal(after(0.6) + after(0.6) + after(0.8), 2); // parts of a second add up
  now -= 50000;
  assert.equal(w.take(), 0);
  now += 25000;
  w.elsewhere(); // answered in the other window
  assert.equal(after(4), 4);
  const idle = F.stopwatch(() => now);
  idle.elsewhere();
  assert.equal(idle.take(), 0);
});

test("two windows at once: each second once", () => {
  let now = 0;
  const r = random(3), windows = [0, 1].map(() => F.stopwatch(() => now));
  windows[0].start(); windows[1].start();
  let sum = 0;
  for (let i = 0; i < 500; i += 1) { now += Math.floor(r() * 20000); const n = r() < 0.5 ? 0 : 1; sum += windows[n].take(); windows[1 - n].elsewhere(); }
  assert.ok(sum <= now / 1000 && sum > now / 1000 - 2, `${sum} of ${now / 1000}`);
});

test("a new goal leaves the past alone", () => {
  const learned = { [day(-2)]: 300, [day(-1)]: 700, [T]: 300 };
  assert.equal(F.goalOn({}, T), 10);
  const lower = F.withGoal({}, learned, T, 5);
  assert.deepEqual(F.reachedDays(learned, lower), [day(-1), T]); // two days ago 5 minutes were not enough
  const higher = F.withGoal(lower, learned, T, 20); // today is reached and stays so
  assert.deepEqual(F.reachedDays(learned, higher), [day(-1), T]);
  assert.deepEqual([F.goalOn(higher, T), F.goalOn(higher, day(1))], [5, 20]);
  assert.deepEqual(F.withGoal(higher, learned, T, 20), higher);
  assert.deepEqual(F.withGoal(higher, learned, T, 5), lower); // changed one's mind
  assert.equal(F.goalOn(F.withGoal({}, {}, T, 20), T), 20); // not reached yet: from today
  assert.equal(F.goalOn(F.withGoal({ "2031-01-01": 5 }, {}, T, 20), "2031-01-02"), 20); // a change made with a wrong clock
  const history = { "2026-10-01": 5, "2026-12-01": 20 };
  const back = F.withGoal(history, { "2026-12-02": 1200 }, "2020-01-01", 20); // the clock is years behind: nothing of the past is lost
  assert.deepEqual([F.goalOn(back, "2026-10-05"), F.goalOn(back, "2026-12-05")], [5, 20]);
});
test("any changes of the goal keep every day reached that was reached", () => {
  const r = random(11);
  for (let i = 0; i < 300; i += 1) {
    const learned = {};
    let goals = {}, lit = [];
    for (let n = 0; n < 30; n += 1) {
      const d = day(n);
      for (let k = 0; k < 4; k += 1) {
        if (r() < 0.6) learned[`${d}~a`] = (learned[`${d}~a`] || 0) + Math.floor(r() * 500);
        if (F.isReached(learned, goals, d) && !lit.includes(d)) lit.push(d);
        if (r() < 0.2) goals = F.withGoal(goals, learned, d, L.FLAME_GOALS[Math.floor(r() * 3)]);
        if (F.isReached(learned, goals, d) && !lit.includes(d)) lit.push(d);
      }
      assert.deepEqual(F.reachedDays(learned, goals), lit);
    }
  }
});

test("two windows: merging loses nothing and counts nothing twice", () => {
  const r = random(5);
  for (let i = 0; i < 200; i += 1) {
    let file = L.normalise({ learned: { [T]: 100 } }), sum = 100;
    const windows = ["a", "b", "c"].map((id) => ({ id, base: structuredClone(file), mine: structuredClone(file) }));
    for (let n = 0; n < 40; n += 1) {
      const w = windows[Math.floor(r() * 3)], sec = 1 + Math.floor(r() * 30), key = `${T}~${w.id}`;
      w.mine.learned[key] = (w.mine.learned[key] || 0) + sec;
      sum += sec;
      if (r() < 0.4 || n > 36) for (const x of n > 36 ? windows : [w]) { file = L.merge(x.base, x.mine, file); x.base = structuredClone(file); x.mine = structuredClone(file); }
    }
    assert.equal(F.perDay(file.learned)[T], sum);
  }
});

test("old entries become one per day, also in two windows at once", () => {
  const old = day(-40), learned = { [old]: 5, [`${old}~a`]: 100, [`${old}~b`]: 200, [`${day(-3)}~a`]: 50, [`${day(3)}~a`]: 7 };
  const out = F.fold(learned, T);
  assert.deepEqual(out, { [old]: 305, [`${day(-3)}~a`]: 50, [`${day(3)}~a`]: 7 });
  assert.equal(F.fold(out, T), out); // nothing to do
  const base = L.normalise({ learned }), folded = { ...base, learned: out };
  assert.deepEqual(L.merge(base, folded, structuredClone(folded)).learned, out);
  const writing = { ...base, learned: { ...learned, [`${T}~c`]: 9 } }; // a window that has not folded learns on
  assert.deepEqual(F.perDay(L.merge(base, writing, folded).learned), { ...F.perDay(learned), [T]: 9 });
  // ten years of learning every day stay small
  const years = F.fold(Object.fromEntries(Array.from({ length: 3650 }, (_, i) => [1, 2, 3].map((w) => [`${day(-i)}~window${w}`, 400])).flat()), T);
  assert.ok(JSON.stringify(years).length < 80000);
  assert.equal(F.flame(F.reachedDays(years, {}), T).count, 3650);
});

test("damaged data is repaired, older data starts at zero", () => {
  const s = L.normalise({ learned: { [T]: 60, [`${T}~ab12cd34`]: 61.4, "2026-02-30": 9, "2026-13-01": 9, x: 5, [`${T}~`]: 5, [`${T}x`]: 5, "2026-12-01": "600", "2026-12-02": null, "2026-12-03": -5, "2026-12-04": 1e9, "2031-01-01": 30 },
    flameGoals: { [T]: 20, "2026-12-01": 7, "2026-12-02": "10", nie: 5 }, settings: { flame: 3 } });
  assert.deepEqual(s.learned, { [T]: 60, [`${T}~ab12cd34`]: 61, "2026-12-04": 86400, "2031-01-01": 30 });
  assert.deepEqual(s.flameGoals, { [T]: 20 });
  assert.equal(s.settings.flame, "10");
  assert.equal(L.normalise({ settings: { flame: "" } }).settings.flame, "");
  assert.deepEqual(L.normalise(JSON.parse(JSON.stringify(s))), s);
  for (const bad of [[], "x", 5, null]) assert.deepEqual([L.normalise({ learned: bad }).learned, L.normalise({ flameGoals: bad }).flameGoals], [{}, {}]);
  const old = L.normalise({ typing: [{ id: "t", date: T, title: "Vokabeln", seconds: 900 }], reviews: { [T]: 80 } });
  assert.deepEqual([old.learned, F.look(old, T).count, F.look(old, T).goal], [{}, 0, 10]);
});

test("the look of today", () => {
  const s = L.normalise({ learned: { [`${T}~a`]: 301, [`${T}~b`]: 290 } });
  assert.deepEqual([F.look(s, T).seconds, F.look(s, T).lit], [591, false]);
  s.learned[`${T}~b`] += 9;
  assert.equal(F.look(s, T).lit, true);
});
