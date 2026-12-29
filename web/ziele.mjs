// Pure rules for weekly goals: what belongs into the week, how time splits up, and a proposal for the days. Tested with node.
// goal = { id, area, ref, title, minutes, parts: [{ name, times }], since }
// Sport counts sessions: every part is planned `times` a week, `minutes` long each. Languages and reading count time: `minutes` is the whole week.
import { SPORTS, WORK, addDays, daysBetween, minuteOf, monday, worksOn } from "./logic.mjs";

export const STEP = 5; // minutes; shares are rounded to this
export const isTime = (goal) => !SPORTS.includes(goal.area);
export const timesOf = (goal) => goal.parts.reduce((s, p) => s + p.times, 0);
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const inWeek = (x, week) => x.date >= week && x.date <= addDays(week, 6);

/** Split an amount of minutes into n shares in steps of five, the bigger ones first. */
export function split(minutes, n) {
  const steps = Math.max(n, Math.round(minutes / STEP)), low = Math.floor(steps / n);
  return Array.from({ length: n }, (_, i) => (low + (i < steps % n ? 1 : 0)) * STEP);
}
/** The sessions of a goal in a week, in order. */
export const blocksOf = (state, goal, week) => state.blocks.filter((b) => b.goalId === goal.id && inWeek(b, week)).sort((a, b) => a.date.localeCompare(b.date) || (a.time || "99").localeCompare(b.time || "99"));
/** How long each open session of a time goal gets when there are n of them: what is done or was set by hand is taken off first. */
function shares(goal, blocks, n) {
  const fixed = blocks.filter((b) => b.done || !b.auto).reduce((s, b) => s + b.minutes, 0);
  return split(Math.max(0, goal.minutes - fixed), n);
}
/** Keep the week in step with the goals: open sessions share the time, and a logged workout ticks its session. */
export function tidy(state, today) {
  const logged = new Set(state.workouts.map((w) => w.blockId).filter(Boolean));
  for (const b of state.blocks) if (b.logged) b.done = logged.has(b.id);
  for (const goal of state.goals.filter(isTime)) {
    for (const week of new Set(state.blocks.filter((b) => b.goalId === goal.id && b.date >= monday(today)).map((b) => monday(b.date)))) {
      const all = blocksOf(state, goal, week), open = all.filter((b) => b.auto && !b.done);
      if (open.length) shares(goal, all, open.length).forEach((minutes, i) => { open[i].minutes = minutes; });
    }
  }
}
/** How long one more session would be. */
export function nextMinutes(state, goal, week) {
  if (!isTime(goal)) return goal.minutes;
  const all = blocksOf(state, goal, week), open = all.filter((b) => b.auto && !b.done).length;
  return shares(goal, all, open + 1)[0];
}
/** Workouts entered without a session in the plan still count for the goal. */
const loose = (state, goal, part, week) => state.workouts.filter((w) => w.kind === goal.area && inWeek(w, week) && !state.blocks.some((b) => b.id === w.blockId) && (!part || same(w.title, part))).length;
/** What can be put into a week: one card for each part of a sport goal, one for each time goal. */
export function cards(state, week) {
  return state.goals.flatMap((goal) => {
    const all = blocksOf(state, goal, week);
    if (isTime(goal)) {
      const done = all.filter((b) => b.done).reduce((s, b) => s + b.minutes, 0);
      return [{ goal, part: "", title: goal.title, placed: all.length, planned: all.reduce((s, b) => s + b.minutes, 0), done, whole: goal.minutes, full: done >= goal.minutes, parts: all.filter((b) => !b.done).map((b) => b.minutes), reached: done >= goal.minutes }];
    }
    return goal.parts.map((p) => {
      const mine = all.filter((b) => same(b.part || "", p.name)), extra = loose(state, goal, p.name, week), done = mine.filter((b) => b.done).length + extra;
      return { goal, part: p.name, title: p.name || goal.title, placed: mine.length + extra, done, whole: p.times, full: mine.length + extra >= p.times, reached: done >= p.times };
    });
  });
}
/** A session for the week plan. */
export const session = (goal, part, date, time, minutes) => ({ title: part || goal.title, date, time, minutes, deadlineId: "", done: false, goalId: goal.id, area: goal.area, ...(goal.ref && { ref: goal.ref }), ...(part && { part }), ...(isTime(goal) && { auto: true }) });

// ---- The proposal ----
const EARLY = 9 * 60, LATE = 21 * 60 + 30, AFTER_WORK = 30;
const clock = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
/** The first free time on a day around the wish, in quarters of an hour; "" if the day is full. from: not before this minute. */
export function freeTime(state, date, minutes, wish = 17 * 60, from = 0) {
  const busy = [...state.blocks, ...state.events].filter((x) => x.date === date && minuteOf(x.time) !== null).map((x) => [minuteOf(x.time), minuteOf(x.time) + Math.max(15, x.minutes || 0)]);
  if (worksOn(state.settings, date)) busy.push([minuteOf(WORK[0]) - AFTER_WORK, minuteOf(WORK[1]) + AFTER_WORK]);
  const weekday = daysBetween(monday(date), date);
  for (const r of state.training) if (r.day === weekday && r.since <= date && minuteOf(r.time) !== null) busy.push([minuteOf(r.time), minuteOf(r.time) + r.minutes]);
  let best = null;
  for (let at = Math.max(EARLY, Math.ceil(from / 15) * 15); at + minutes <= LATE; at += 15) {
    if (busy.some(([a, b]) => at < b && at + minutes > a)) continue;
    if (best === null || Math.abs(at - wish) < Math.abs(best - wish)) best = at;
  }
  return best === null ? "" : clock(best);
}
const WISH = { gym: 17 * 60, boulder: 18 * 60, lauf: 17 * 60, sprachen: 18 * 60, buecher: 20 * 60 + 30 };
/** Sessions for everything that is not in the week yet: spread out, the emptier days first, and no hard sport on two days in a row if there is another way.
 * today and now (a minute) keep it out of the past. show: which goals count. */
export function propose(state, week, today, now = 0, show = () => true) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter((d) => d >= today), draft = { ...state, blocks: [...state.blocks] }, out = [];
  if (!days.length) return out;
  const wanted = cards(state, week).filter((c) => show(c.goal)).flatMap((c) => {
    if (!isTime(c.goal)) return Array.from({ length: Math.max(0, c.whole - c.placed) }, () => ({ ...c, minutes: c.goal.minutes }));
    if (c.placed || c.done >= c.whole) return [];
    const shares = split(c.whole, Math.min(days.length, 5, Math.max(1, Math.round(c.whole / 30))));
    return shares.map((minutes) => ({ ...c, minutes }));
  }).sort((a, b) => isTime(a.goal) - isTime(b.goal)); // sport needs the most room
  for (const x of wanted) {
    const price = (day) => {
      const there = (d) => draft.blocks.filter((b) => b.date === d), load = there(day).reduce((s, b) => s + b.minutes, 0) + state.events.filter((e) => e.date === day).reduce((s, e) => s + Math.min(240, e.minutes || 0), 0);
      const sport = (d) => there(d).filter((b) => SPORTS.includes(b.area)).length + state.workouts.filter((w) => w.date === d && !w.blockId).length;
      let cost = load + there(day).filter((b) => b.goalId === x.goal.id).length * 400 + (load + x.minutes > state.settings.dailyCap ? 60 : 0);
      if (!isTime(x.goal)) cost += sport(day) * 300 + (sport(addDays(day, -1)) + sport(addDays(day, 1))) * 90 + [-1, 1].reduce((s, n) => s + there(addDays(day, n)).filter((b) => x.part && b.part === x.part).length * 200, 0);
      return cost;
    };
    const day = days.reduce((best, d) => (best === null || price(d) < price(best) ? d : best), null);
    const block = session(x.goal, x.part, day, freeTime(draft, day, x.minutes, WISH[x.goal.area], day === today ? now : 0), x.minutes);
    draft.blocks.push(block);
    out.push(block);
  }
  return out;
}

// ---- More or less: what the last weeks say about a goal ----
const TOP = 7, MORE_WEEKS = 3, LESS_WEEKS = 2;
/** How much of a goal was done in a week, from 0 to 1. */
export function reached(state, goal, week) {
  const mine = cards({ ...state, goals: [goal] }, week), whole = mine.reduce((s, c) => s + c.whole, 0);
  return whole ? mine.reduce((s, c) => s + Math.min(c.done, c.whole), 0) / whole : 0;
}
/** "more" after three full weeks in a row, "less" after two weeks with hardly half of it; else null. Gives { way, goal } with the changed goal. */
export function advise(state, goal, today) {
  const weeks = [];
  for (let week = addDays(monday(today), -7); week >= goal.since && weeks.length < MORE_WEEKS; week = addDays(week, -7)) weeks.push(reached(state, goal, week));
  const way = weeks.length >= MORE_WEEKS && weeks.every((x) => x >= 1) ? "more" : weeks.length >= LESS_WEEKS && weeks.slice(0, LESS_WEEKS).every((x) => x < 0.6) ? "less" : null;
  if (!way) return null;
  const by = way === "more" ? 1 : -1, next = { ...goal, parts: goal.parts.map((p) => ({ ...p })), since: monday(today) };
  if (isTime(goal)) next.minutes = Math.max(15, Math.round((goal.minutes + by * Math.max(15, goal.minutes * 0.1)) / 15) * 15);
  else {
    const pick = next.parts.reduce((best, p) => (!best || (by > 0 ? p.times < best.times : p.times >= best.times) ? p : best), null);
    if (!pick || timesOf(goal) + by > TOP || timesOf(goal) + by < 1) return null;
    pick.times += by;
    next.parts = next.parts.filter((p) => p.times);
  }
  return next.minutes === goal.minutes && timesOf(next) === timesOf(goal) ? null : { way, goal: next };
}
