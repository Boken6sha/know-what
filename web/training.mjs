// Pure rules for sport: weeks, plan, records and courses of the values. Tested with node.
import { SPORTS, addDays, daysBetween, monday } from "./logic.mjs";

export const TOP_GRADE = 17; // the V scale ends there

/** "25:30" or "1:05:00" or just minutes, in seconds; null for anything else. */
export function readTime(text) {
  const parts = text.trim().split(":");
  if (parts.length > 3 || !parts.every((x) => /^\d{1,3}$/.test(x)) || parts.slice(1).some((x) => x.length !== 2 || Number(x) > 59)) return null;
  const n = parts.map(Number), seconds = n.length === 1 ? n[0] * 60 : n.reduce((s, x) => s * 60 + x, 0);
  return seconds > 0 && seconds <= 172800 ? seconds : null;
}
export function writeTime(seconds) {
  const s = Math.round(seconds), two = (n) => String(n).padStart(2, "0"), hours = Math.floor(s / 3600);
  return hours ? `${hours}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
/** Seconds per kilometre, 0 without distance or time. */
export const pace = (w) => (w.km > 0 && w.seconds > 0 ? w.seconds / w.km : 0);
export const minutesOf = (w) => (w.kind === "lauf" ? Math.round(w.seconds / 60) : w.minutes);

const byDate = (a, b) => a.date.localeCompare(b.date);
/** All sessions of a kind, the oldest first; without a kind all of them. */
export const sessions = (workouts, kind) => workouts.filter((w) => !kind || w.kind === kind).sort(byDate);
export const inWeek = (workouts, day) => { const from = monday(day), to = addDays(from, 6); return workouts.filter((w) => w.date >= from && w.date <= to); };
/** Weeks in a row that reached the goal. The running week counts once it is reached and never breaks the row. */
export function weeksInRow(workouts, goal, today) {
  if (!goal) return 0;
  const counts = new Map();
  for (const w of workouts) if (w.date <= today) counts.set(monday(w.date), (counts.get(monday(w.date)) || 0) + 1);
  const reached = (week) => (counts.get(week) || 0) >= goal;
  let week = monday(today), row = 0;
  if (!reached(week)) week = addDays(week, -7);
  while (reached(week)) { row++; week = addDays(week, -7); }
  return row;
}
/** What stands in the plan on a day and what was done: [{ kind, title, time, minutes, rule, block, workout, done }]. block: a session of the week plan. A session fills the first planned one of its kind. */
export function sportOn(state, day) {
  const sessions = state.blocks.filter((b) => SPORTS.includes(b.area)), own = new Set(sessions.map((b) => b.id)), of = new Map(state.workouts.filter((w) => own.has(w.blockId)).map((w) => [w.blockId, w]));
  const left = state.workouts.filter((w) => w.date === day && !own.has(w.blockId)), weekday = daysBetween(monday(day), day), early = (a, b) => (a.time || "99").localeCompare(b.time || "99");
  const placed = sessions.filter((b) => b.date === day).sort(early).map((block) => ({ kind: block.area, title: block.part || "", time: block.time, minutes: block.minutes, rule: null, block, workout: of.get(block.id) || null, done: block.done }));
  const planned = state.training.filter((r) => r.day === weekday && r.since <= day).sort(early).map((rule) => {
    const i = left.findIndex((w) => w.kind === rule.kind);
    return { kind: rule.kind, title: rule.title, time: rule.time, minutes: rule.minutes, rule, workout: i < 0 ? null : left.splice(i, 1)[0], done: i >= 0 };
  });
  return [...placed, ...planned, ...left.map((w) => ({ kind: w.kind, title: w.title, time: "", minutes: minutesOf(w), rule: null, workout: w, done: true }))];
}
/** Everything trained: the workouts, and sessions of the week plan that were only ticked. */
export function trained(state) {
  const logged = new Set(state.workouts.map((w) => w.blockId).filter(Boolean));
  return [...state.workouts, ...state.blocks.filter((b) => SPORTS.includes(b.area) && b.done && !logged.has(b.id)).map((b) => ({ kind: b.area, date: b.date }))];
}

// ---- Gym ----
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Whether set a is better than b: more weight, or as much weight with more repetitions. */
const better = (a, b) => !b || a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps);
/** The best line of an exercise on every day it was done, the oldest first. */
export function liftCourse(workouts, name) {
  const days = new Map();
  for (const w of sessions(workouts, "gym")) for (const e of w.exercises) if (same(e.name, name) && better(e, days.get(w.date))) days.set(w.date, { ...e, date: w.date });
  return [...days.values()];
}
/** Every exercise with its best and its last line, the one done last first. */
export function lifts(workouts) {
  const names = new Map();
  for (const w of sessions(workouts, "gym").reverse()) for (const e of w.exercises) if (!names.has(e.name.toLowerCase())) names.set(e.name.toLowerCase(), e.name);
  return [...names.values()].map((name) => {
    const course = liftCourse(workouts, name);
    return { name, course, last: course.at(-1), best: course.reduce((best, e) => (better(e, best) ? e : best), null) };
  });
}
/** The last session of each name, to start the next one from: the newest first. */
export function routines(workouts, max = 4) {
  const seen = new Map();
  for (const w of sessions(workouts, "gym").reverse()) { const key = w.title.trim().toLowerCase(); if (w.exercises.length && !seen.has(key)) seen.set(key, w); }
  return [...seen.values()].slice(0, max);
}

// ---- Running ----
const RACE = 1; // km; shorter runs say nothing about the pace
export function runStats(workouts, today) {
  const runs = sessions(workouts, "lauf").filter((w) => w.km > 0), timed = runs.filter((w) => w.km >= RACE && pace(w));
  const most = (list, value) => list.reduce((best, w) => (!best || value(w) > value(best) ? w : best), null);
  return { longest: most(runs, (w) => w.km), fastest: most(timed, (w) => -pace(w)), km: round(runs.filter((w) => w.date > addDays(today, -30) && w.date <= today).reduce((s, w) => s + w.km, 0)), timed };
}
/** Kilometres in each of the last weeks, the oldest first. */
export const weeklyKm = (workouts, today, weeks = 8) => Array.from({ length: weeks }, (_, i) => {
  const week = addDays(monday(today), (i - weeks + 1) * 7);
  return { week, km: round(inWeek(sessions(workouts, "lauf"), week).reduce((s, w) => s + w.km, 0)) };
});
const round = (n) => Math.round(n * 100) / 100;

// ---- Bouldering ----
/** The hardest grade of a session, -1 for none. */
export const hardest = (w) => Math.max(-1, ...Object.keys(w.climbs).map(Number));
export const tops = (w) => Object.values(w.climbs).reduce((s, n) => s + n, 0);
/** How many were climbed in each grade, the hardest first, from V0 without gaps. */
export function pyramid(workouts) {
  const all = sessions(workouts, "boulder"), top = Math.max(-1, ...all.map(hardest));
  return Array.from({ length: top + 1 }, (_, i) => ({ grade: top - i, count: all.reduce((s, w) => s + (w.climbs[top - i] || 0), 0) }));
}

/** What a session has bettered, compared with everything before it: [["lift", exercise], ["km", km], ["pace", seconds], ["grade", grade]]. A first time is no record. */
export function records(workouts, w) {
  const before = workouts.filter((x) => x.id !== w.id && x.date <= w.date), out = [];
  if (w.kind === "gym") for (const e of w.exercises) { const old = liftCourse(before, e.name); if (old.length && old.every((x) => better(e, x)) && !out.some(([, x]) => same(x.name, e.name) && !better(e, x))) out.push(["lift", e]); }
  if (w.kind === "lauf") {
    const { longest, fastest } = runStats(before, w.date);
    if (longest && w.km > longest.km) out.push(["km", w.km]);
    if (fastest && w.km >= RACE && pace(w) && pace(w) < pace(fastest)) out.push(["pace", pace(w)]);
  }
  if (w.kind === "boulder") { const old = Math.max(-1, ...sessions(before, "boulder").map(hardest)); if (old >= 0 && hardest(w) > old) out.push(["grade", hardest(w)]); }
  return out;
}

// ---- Getting better: what to do the next time ----
const PAUSE = 21; // days; after a longer break it starts lighter
const RANGES = [[4, 6], [8, 12], [12, 20]]; // repetitions: strength, muscle, endurance
const plates = (n) => (n < 20 ? Math.max(1, Math.round(n)) : Math.round(n / 2.5) * 2.5);
/** The next line of an exercise from its course. First more repetitions, then more weight and fewer of them; lighter after a break or when nothing moves.
 * why: "gewicht", "wdh", "pause" or "stau". */
export function nextLift(course, today) {
  const last = course.at(-1);
  if (!last?.reps) return null;
  const line = (sets, reps, weight, why) => ({ sets, reps, weight, why });
  const { sets, reps, weight } = last, lighter = plates(weight * 0.9);
  if (!weight) return reps >= 20 ? line(sets + 1, 12, 0, "wdh") : line(sets, reps + 1, 0, "wdh");
  if (daysBetween(last.date, today) > PAUSE) return line(sets, reps, lighter, "pause");
  const before = course.at(-4); // three more sessions with this weight and nothing gained
  if (before && course.slice(-3).every((e) => e.weight === before.weight && e.reps <= before.reps)) return line(sets, reps, lighter, "stau");
  const [low, high] = RANGES.find(([, top]) => reps <= top) || RANGES[2];
  return reps >= high ? line(sets, low, plates(weight) + (weight < 20 ? 1 : 2.5), "gewicht") : line(sets, reps + 1, weight, "wdh");
}
/** The next run: { type: "locker" | "tempo" | "lang", km, pace, week, why }. The week grows by a tenth at most, and after three weeks of growing one is lighter. times: runs a week. */
export function nextRun(workouts, today, times = 2) {
  const { timed, longest } = runStats(workouts, today);
  if (!longest) return { type: "locker", km: 3, pace: 0, week: 3 * times, why: "start" };
  const full = weeklyKm(workouts, today, 5).slice(0, 4).map((w) => w.km), active = full.filter(Boolean), runs = inWeek(sessions(workouts, "lauf"), today);
  const usual = active.length ? active.reduce((s, n) => s + n, 0) / active.length : longest.km, rising = full.every((n, i) => n > 0 && (!i || n > full[i - 1])), rest = !active.length || daysBetween(sessions(workouts, "lauf").at(-1).date, today) > PAUSE;
  const week = usual * (rest || rising ? 0.8 : 1.1), n = Math.max(times, runs.length + 1), i = runs.length;
  const type = i === n - 1 && n > 1 ? "lang" : n > 2 && i === 1 ? "tempo" : "locker";
  const share = n === 1 ? 1 : type === "lang" ? Math.max(1.2 / n, 0.3) : (1 - Math.max(1.2 / n, 0.3)) / (n - 1);
  const recent = Math.max(3, ...sessions(workouts, "lauf").filter((w) => w.date > addDays(today, -42)).map((w) => w.km));
  const paces = timed.slice(-5).map(pace).sort((a, b) => a - b), middle = paces[Math.floor(paces.length / 2)] || 0;
  return { type, km: Math.max(2, Math.floor(Math.min(week * share, recent * 1.1) * 2) / 2), pace: middle && Math.round((middle + { locker: 20, tempo: -15, lang: 30 }[type]) / 5) * 5, week: Math.round(week), why: rest ? "pause" : rising ? "leicht" : "mehr" };
}
/** Grades for the next session: to warm up, to repeat until they are safe, and to try. A grade is safe after three tops in it or above it in the last three sessions. */
export function nextBoulder(workouts) {
  const last = sessions(workouts, "boulder").filter((w) => hardest(w) >= 0).slice(-3), above = (g) => last.reduce((s, w) => s + Object.entries(w.climbs).reduce((t, [x, n]) => t + (Number(x) >= g ? n : 0), 0), 0);
  if (!last.length) return null;
  let safe = 0;
  while (safe < TOP_GRADE && above(safe + 1) >= 3) safe++;
  return { warm: Math.max(0, safe - 2), safe, project: Math.min(TOP_GRADE, safe + 1) };
}
