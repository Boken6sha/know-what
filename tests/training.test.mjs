import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../web/logic.mjs";
import * as S from "../web/training.mjs";

const T = "2026-12-30"; // a Wednesday
const gym = (date, ...exercises) => ({ kind: "gym", date, title: "Push", exercises: exercises.map(([name, weight, reps]) => ({ name, weight, reps, sets: 3 })) });
const run = (date, km, seconds) => ({ kind: "lauf", date, km, seconds });
const boulder = (date, climbs) => ({ kind: "boulder", date, climbs });
const state = (workouts, training = []) => L.normalise({ workouts, training });

test("times are read and written", () => {
  assert.deepEqual(["25:30", "1:05:00", "25", " 90 ", "5:7", "5:70", "", "abc", "0", "1:2:3:4"].map(S.readTime), [1530, 3900, 1500, 5400, null, null, null, null, null, null]);
  assert.deepEqual([1530, 3900, 306.4, 59].map(S.writeTime), ["25:30", "1:05:00", "5:06", "0:59"]);
  assert.equal(S.pace({ km: 5, seconds: 1530 }), 306);
  assert.equal(S.pace({ km: 0, seconds: 1530 }), 0);
});
test("damaged entries are repaired", () => {
  const s = L.normalise({ workouts: [{ kind: "x", date: 3, minutes: -5, km: "a", exercises: [null, { name: " Bank ", weight: "80", sets: 1e9 }, { name: "" }], climbs: { 3: 2, 99: 1, x: 1, 4: 0 } }, "x"], training: [{ day: 9, kind: "lauf" }] });
  const [w] = s.workouts;
  assert.equal(s.workouts.length, 1);
  assert.deepEqual([w.kind, w.minutes, w.km, w.climbs, w.exercises], ["gym", 0, 0, { 3: 2 }, [{ name: "Bank", sets: 99, reps: 0, weight: 80 }]]);
  assert.ok(w.id && s.training[0].id);
  assert.equal(s.training[0].day, 0);
  assert.equal(L.normalise({}).settings.sportGoal, 3);
});
test("weeks in a row: the running week never breaks the row", () => {
  const w = ["2026-12-14", "2026-12-15", "2026-12-21", "2026-12-27", "2026-12-28"].map((d) => run(d, 5, 1500));
  assert.equal(S.weeksInRow(w, 2, T), 2);
  assert.equal(S.weeksInRow([...w, run("2026-12-30", 5, 1)], 2, T), 3);
  assert.equal(S.weeksInRow(w, 0, T), 0);
  assert.equal(S.inWeek(w, T).length, 1);
});
test("the plan of a day, and what was done", () => {
  const rules = [{ kind: "lauf", day: 2, time: "18:00", minutes: 40, since: "2026-12-29" }, { kind: "gym", day: 2, time: "07:00", minutes: 60, since: "2026-12-29" }];
  const s = state([run(T, 5, 1500), boulder(T, { 2: 1 })], rules);
  assert.deepEqual(S.sportOn(s, T).map((x) => [x.kind, x.time, Boolean(x.workout), Boolean(x.rule)]), [["gym", "07:00", false, true], ["lauf", "18:00", true, true], ["boulder", "", true, false]]);
  assert.deepEqual(S.sportOn(s, "2026-12-23"), []); // before the plan began
  assert.equal(S.sportOn(s, "2027-01-06").length, 2);
});
test("lifts: best and course", () => {
  const { workouts } = state([gym("2026-12-20", ["Bankdrücken", 80, 5], ["Klimmzug", 0, 8]), gym("2026-12-10", ["bankdrücken", 82.5, 3], ["Bankdrücken", 70, 9]), gym("2026-12-28", ["Bankdrücken", 80, 6])]);
  const [bench, pull] = S.lifts(workouts);
  assert.deepEqual([bench.name, bench.best.weight, bench.last.reps, bench.course.map((x) => x.weight)], ["Bankdrücken", 82.5, 6, [82.5, 80, 80]]);
  assert.equal(pull.best.reps, 8);
  assert.equal(S.routines(workouts).length, 1);
  assert.equal(S.routines(workouts)[0].date, "2026-12-28");
});
test("running: longest, fastest and weeks", () => {
  const { workouts } = state([run("2026-12-01", 10, 3300), run("2026-12-28", 5, 1500), run("2026-12-29", 0.4, 60), run("2026-10-01", 3, 0)]);
  const stats = S.runStats(workouts, T);
  assert.deepEqual([stats.longest.km, S.pace(stats.fastest), stats.km], [10, 300, 15.4]);
  assert.deepEqual(S.weeklyKm(workouts, T, 2), [{ week: "2026-12-21", km: 0 }, { week: "2026-12-28", km: 5.4 }]);
});
test("bouldering: pyramid without gaps", () => {
  const { workouts } = state([boulder("2026-12-01", { 0: 3, 2: 1 }), boulder("2026-12-05", { 2: 2 })]);
  assert.deepEqual(S.pyramid(workouts), [{ grade: 2, count: 3 }, { grade: 1, count: 0 }, { grade: 0, count: 3 }]);
  assert.deepEqual(S.pyramid([]), []);
  assert.equal(S.hardest({ climbs: {} }), -1);
});
test("records: a first time is none", () => {
  const { workouts } = state([gym("2026-12-20", ["Bank", 80, 5]), run("2026-12-20", 5, 1500), boulder("2026-12-20", { 3: 1 })]);
  const rec = (w) => S.records(workouts, state([w]).workouts[0]).map(([k]) => k);
  assert.deepEqual(rec(gym(T, ["Bank", 80, 6], ["Neu", 10, 10])), ["lift"]);
  assert.deepEqual(rec(gym(T, ["Bank", 80, 5])), []);
  assert.deepEqual(rec(run(T, 6, 1740)), ["km", "pace"]);
  assert.deepEqual(rec(boulder(T, { 4: 1 })), ["grade"]);
  assert.deepEqual(rec(boulder(T, { 3: 5 })), []);
  assert.deepEqual(S.records([], state([run(T, 6, 1)]).workouts[0]), []);
});
