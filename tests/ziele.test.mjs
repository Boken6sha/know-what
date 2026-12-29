import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../web/logic.mjs";
import * as S from "../web/training.mjs";
import * as Z from "../web/ziele.mjs";

const T = "2026-12-28", day = (n) => L.addDays(T, n); // a Monday
const read = { id: "r", area: "buecher", title: "Lesen", minutes: 60 }, lift = { id: "g", area: "gym", title: "Gym", minutes: 60, parts: ["Beine", "Arme", "Brust", "Rücken"].map((name) => ({ name, times: 1 })) }, run = { id: "l", area: "lauf", title: "Joggen", minutes: 40, parts: [{ name: "", times: 2 }] };
const make = (goals, more = {}) => L.normalise({ goals: goals.map((g) => ({ since: T, ...g })), ...more });
const put = (state, id, date, time = "", more = {}) => { const goal = state.goals.find((g) => g.id === id); state.blocks.push({ id: `${id}${state.blocks.length}`, ...Z.session(goal, more.part || "", date, time, Z.nextMinutes(state, goal, L.monday(date))), ...more }); Z.tidy(state, T); };

test("an hour splits into as many sessions as are put into the week", () => {
  const s = make([read]);
  put(s, "r", day(0)); assert.deepEqual(s.blocks.map((b) => b.minutes), [60]);
  put(s, "r", day(1)); put(s, "r", day(2)); put(s, "r", day(4));
  assert.deepEqual(s.blocks.map((b) => b.minutes), [15, 15, 15, 15]);
  s.blocks.pop(); Z.tidy(s, T);
  assert.deepEqual(s.blocks.map((b) => b.minutes), [20, 20, 20]);
  put(s, "r", day(7)); // the next week starts anew
  assert.deepEqual(s.blocks.map((b) => b.minutes), [20, 20, 20, 60]);
  assert.deepEqual([Z.split(100, 3), Z.split(5, 3), Z.split(0, 2)], [[35, 35, 30], [5, 5, 5], [5, 5]]);
});
test("done time and time set by hand stay, the rest is shared", () => {
  const s = make([read]);
  for (const n of [0, 1, 2]) put(s, "r", day(n));
  s.blocks[0].done = true; delete s.blocks[1].auto; s.blocks[1].minutes = 10;
  Z.tidy(s, T);
  assert.deepEqual(s.blocks.map((b) => b.minutes), [20, 10, 30]);
  const old = make([read], { blocks: [{ id: "x", goalId: "r", date: day(-3), minutes: 12, auto: true }] });
  Z.tidy(old, T);
  assert.equal(old.blocks[0].minutes, 12); // the past is left alone
});
test("the cards of a week count what is planned and done", () => {
  const s = make([lift, run]);
  put(s, "g", day(0), "", { part: "Beine", done: true }); put(s, "l", day(1));
  s.workouts.push({ id: "w", kind: "gym", title: "arme", date: day(2) });
  assert.deepEqual(Z.cards(s, T).map((c) => [c.title, c.placed, c.done, c.full]), [["Beine", 1, 1, true], ["Arme", 1, 1, true], ["Brust", 0, 0, false], ["Rücken", 0, 0, false], ["Joggen", 1, 0, false]]);
  assert.equal(Z.cards(s, day(7)).every((c) => !c.placed), true);
});
test("a time card stays open until the time is done, however often it was put down", () => {
  const s = make([read]);
  put(s, "r", day(0)); put(s, "r", day(1));
  assert.deepEqual(Z.cards(s, T).map((c) => [c.parts, c.full]), [[[30, 30], false]]);
  for (const b of s.blocks) b.done = true;
  assert.deepEqual(Z.cards(s, T).map((c) => [c.parts, c.full]), [[[], true]]);
});
test("a logged workout ticks its session, and without it the session is open again", () => {
  const s = make([lift]);
  put(s, "g", day(0), "", { part: "Beine", logged: true });
  assert.equal(s.blocks[0].done, false);
  s.workouts.push({ id: "w", kind: "gym", title: "Beine", date: day(0), blockId: s.blocks[0].id, exercises: [] });
  Z.tidy(s, T);
  assert.equal(s.blocks[0].done, true);
  assert.deepEqual(S.sportOn(s, day(0)).map((x) => [x.title, x.done, x.workout?.id]), [["Beine", true, "w"]]); // once and not twice
  assert.equal(S.trained(s).length, 1);
  s.workouts = []; Z.tidy(s, T);
  assert.equal(s.blocks[0].done, false);
});
test("the proposal fills the week without the past, without overlaps and with rest between sport", () => {
  const s = make([lift, { ...run, parts: [{ name: "", times: 1 }] }, read], { events: [{ title: "Arzt", date: day(0), time: "17:00", minutes: 60 }] });
  const all = Z.propose(s, T, T, 10 * 60);
  assert.deepEqual(all.map((b) => b.title).sort(), ["Arme", "Beine", "Brust", "Joggen", "Lesen", "Lesen", "Rücken"]);
  const sport = all.filter((b) => b.area !== "buecher").map((b) => b.date);
  assert.equal(new Set(sport).size, 5);
  const times = [...s.events, ...all].map((x) => ({ date: x.date, a: L.minuteOf(x.time), b: L.minuteOf(x.time) + x.minutes }));
  assert.ok(times.every((x, i) => times.every((y, j) => i === j || x.date !== y.date || x.b <= y.a || y.b <= x.a)));
  s.blocks.push(...all);
  assert.deepEqual(Z.propose(s, T, T), []);
  assert.ok(Z.propose(make([lift]), T, day(5)).every((b) => b.date >= day(5)));
  assert.deepEqual(Z.propose(make([lift]), day(-7), T), []);
  assert.equal(Z.freeTime(make([], { settings: { work: true } }), day(1), 60, 12 * 60), "17:00"); // after work
  assert.equal(Z.freeTime(make([]), day(0), 60, 17 * 60, 21 * 60), "");
});
test("more after three full weeks, less after two weak ones", () => {
  const done = (weeks, n) => weeks.flatMap((w) => Array.from({ length: n }, (_, i) => ({ id: `${w}${i}`, goalId: "l", area: "lauf", date: day(w * 7 + i), minutes: 40, done: true })));
  const old = { ...run, since: day(-28) };
  assert.equal(Z.timesOf(Z.advise(make([old], { blocks: done([-1, -2, -3], 2) }), make([old]).goals[0], T).goal), 3);
  const less = Z.advise(make([old]), make([old]).goals[0], T);
  assert.deepEqual([less.way, Z.timesOf(less.goal), less.goal.since], ["less", 1, T]);
  assert.equal(Z.advise(make([run]), make([run]).goals[0], T), null); // too new
  assert.equal(Z.advise(make([{ ...read, since: day(-14) }]), make([{ ...read, since: day(-14) }]).goals[0], T).goal.minutes, 45);
});
test("damaged goals are repaired and a deleted goal takes its open sessions along", () => {
  const s = make([{ area: "x" }, { area: "gym", minutes: "a", parts: [null, { name: "Beine", times: 99 }, { name: "Arme", times: 0 }], since: "2026-12-30" }, { ...read, parts: 3 }]);
  assert.deepEqual(s.goals.map((g) => [g.area, g.minutes, g.parts, g.since]), [["gym", 60, [{ name: "Beine", times: 14 }], T], ["buecher", 60, [], T]]);
  s.blocks = [{ id: "a", goalId: "r", done: true }, { id: "b", goalId: "r" }, { id: "c" }];
  assert.deepEqual(L.linked(s, "goals", [s.goals[1]]).blocks.map((b) => b.id), ["b"]);
});
test("the next lift: repetitions first, then weight, lighter after a break or when nothing moves", () => {
  const course = (...lines) => lines.map(([weight, reps], i) => ({ sets: 3, weight, reps, date: day(-3 * (lines.length - i)) })), next = (...lines) => { const n = S.nextLift(course(...lines), T); return [n.reps, n.weight, n.why]; };
  assert.deepEqual(next([80, 8]), [9, 80, "wdh"]);
  assert.deepEqual(next([80, 12]), [8, 82.5, "gewicht"]);
  assert.deepEqual(next([100, 6]), [4, 102.5, "gewicht"]);
  assert.deepEqual(next([12, 12]), [8, 13, "gewicht"]);
  assert.deepEqual(next([80, 9], [80, 9], [80, 8], [80, 9]), [9, 72.5, "stau"]);
  assert.deepEqual(next([80, 9], [80, 9], [80, 9], [72.5, 9]), [10, 72.5, "wdh"]); // builds up again
  assert.deepEqual(next([0, 15]), [16, 0, "wdh"]);
  assert.equal(S.nextLift([{ sets: 3, reps: 8, weight: 80, date: day(-30) }], T).why, "pause");
  assert.equal(S.nextLift([], T), null);
});
test("the next run grows slowly, the next boulders fit the last sessions", () => {
  const r = (n, km) => ({ kind: "lauf", date: day(n), km, seconds: km * 330 });
  assert.equal(S.nextRun([], T).why, "start");
  const flat = [-27, -20, -13, -6].flatMap((n) => [r(n, 5), r(n + 2, 5)]), a = S.nextRun(flat, T, 2);
  assert.deepEqual([a.type, a.week, a.why, a.pace], ["locker", 11, "mehr", 350]);
  assert.ok(a.km <= 5.5);
  assert.equal(S.nextRun([...flat, r(0, 5)], T, 2).type, "lang");
  assert.equal(S.nextRun([r(-28, 4), r(-21, 5), r(-14, 6), r(-7, 7)], T, 2).why, "leicht");
  assert.equal(S.nextRun([r(-60, 10)], T, 2).why, "pause");
  const b = (n, climbs) => ({ kind: "boulder", date: day(n), climbs });
  assert.deepEqual(S.nextBoulder([b(-9, { 9: 5 }), b(-3, { 2: 4, 4: 1 }), b(-2, { 3: 2, 4: 1 }), b(-1, { 4: 1, 5: 1 })]), { warm: 2, safe: 4, project: 5 });
  assert.equal(S.nextBoulder([]), null);
});
