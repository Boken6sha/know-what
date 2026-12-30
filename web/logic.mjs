// Pure rules without any screen code, so they can be tested with node.
// Dates are local calendar days written as YYYY-MM-DD.
import { keyOf, linksIn, plainLines, relink, tagsIn } from "./markdown.mjs";

export const VERSION = "0.7"; // also in store.py

export const isoDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const utc = (day) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day, n) => new Date(utc(day) + n * 86400000).toISOString().slice(0, 10);
const isDay = (x) => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(utc(x));
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
export const monday = (day) => addDays(day, -((new Date(utc(day)).getUTCDay() + 6) % 7));

export const emptyState = () => ({
  settings: { language: "de", dailyCap: 120, practiceGoal: 20, sportGoal: 3, newPerDay: 15, studyMode: "karte", flame: "10", gameMusic: 65, gameMusicOff: false, gameEffects: 65, gameEffectsOff: false, work: false },
  deadlines: [], blocks: [], decks: [], cards: [], pieces: [], practice: [], books: [],
  reading: [], ideas: [], memos: [], plans: [], todos: [], shopping: [], resolutions: [], workouts: [], training: [], goals: [], events: [], calendarUrl: "", scores: {}, reviews: {}, newSeen: {}, typing: [], typeKeys: {}, typeLessons: {}, game: {}, learned: {}, flameGoals: {}, timer: null,
});

const realDay = (x) => isDay(x) && addDays(x, 0) === x; // 30 February is none
/** The apps in the side bar, in the learner's order; without a choice all of them. */
// ---- Work mode: one switch, fixed hours from Monday to Friday. The same hours stand in lernplaner_mcp.py. ----
export const WORK = ["08:00", "16:30"];
export const worksOn = (settings, day) => settings.work === true && ![0, 6].includes(new Date(`${day}T12:00`).getDay());
const clock = (time) => { const [a, b] = time.split(":").map(Number); return a * 60 + b; };
/** Whether a session with a time runs into the working hours. */
export const inWork = (settings, { date, time, minutes }) => Boolean(time) && worksOn(settings, date) && clock(time) < clock(WORK[1]) && clock(time) + (Number(minutes) || 0) > clock(WORK[0]);

export const barOf = (settings, all) => (Array.isArray(settings.bar) ? [...new Set(settings.bar)].filter((x) => all.includes(x)) : [...all]);
export const SPORTS = ["gym", "lauf", "boulder"]; // see training.mjs
export const AREAS = [...SPORTS, "sprachen", "buecher"]; // what a weekly goal can be for, see ziele.mjs
export const FLAME_GOALS = [5, 10, 20]; // minutes a day, see flamme.mjs

/** Fill missing parts, so older files and imports always open. */
export function normalise(data) {
  const base = emptyState();
  if (!data || typeof data !== "object" || Array.isArray(data)) return base;
  const out = { ...base, ...data, settings: { ...base.settings, ...data.settings } };
  const object = (x) => x && typeof x === "object" && !Array.isArray(x);
  const { gameSound, gameVolume } = out.settings; // up to 0.7 the game had one volume for everything
  if (gameSound !== undefined || gameVolume !== undefined) {
    const loud = { leise: 35, mittel: 65, laut: 100 }[gameVolume] ?? 65;
    out.settings = { ...out.settings, gameMusic: loud, gameEffects: loud, gameMusicOff: ["klaenge", "aus"].includes(gameSound), gameEffectsOff: gameSound === "aus" };
    delete out.settings.gameSound; delete out.settings.gameVolume;
  }
  for (const key of Object.keys(base)) {
    if (Array.isArray(base[key])) out[key] = Array.isArray(out[key]) ? out[key].filter(object) : [];
    else if (object(base[key]) && !object(out[key])) out[key] = base[key];
  }
  // Entries a damaged backup may hold: what a page cannot be drawn without is filled in.
  const text = (x, key, standard = "") => { if (typeof x[key] !== "string") x[key] = standard; };
  for (const key of ["blocks", "practice", "reading", "events", "typing", "workouts"]) for (const x of out[key]) if (!isDay(x.date)) x.date = isoDay();
  for (const key of ["deadlines", "blocks", "ideas", "plans", "todos", "shopping", "resolutions", "books", "pieces", "events"]) for (const x of out[key]) text(x, "title", "?");
  for (const key of ["deadlines", "blocks", "ideas", "plans", "memos", "todos", "shopping", "resolutions", "books", "pieces", "practice", "decks", "cards", "workouts", "training", "goals"]) for (const x of out[key]) x.id ||= crypto.randomUUID();
  for (const x of out.deadlines) if (!isDay(x.due)) x.due = isoDay();
  for (const x of out.todos) if (x.due && !isDay(x.due)) x.due = "";
  for (const x of out.books) {
    if (x.target && !isDay(x.target)) x.target = "";
    if (x.file && !(typeof x.file.id === "string" && /^[0-9a-f]{32}$/.test(x.file.id))) delete x.file;
    if (x.place && !object(x.place)) delete x.place;
  }
  for (const x of out.blocks) {
    if (!Number.isFinite(x.minutes)) x.minutes = 0;
    if (x.area !== undefined && !AREAS.includes(x.area)) delete x.area;
  }
  for (const x of out.events) text(x, "time");
  for (const x of out.ideas) text(x, "note");
  for (const x of out.memos) { text(x, "title"); text(x, "text"); x.pinned = x.pinned === true; if (!(Number.isFinite(x.changed) && x.changed >= 0 && x.changed <= 8.64e15)) x.changed = 0; }
  for (const x of out.resolutions) {
    text(x, "note");
    if (!Number.isInteger(x.year)) x.year = resolutionYear(isoDay());
    for (const key of ["goal", "count"]) x[key] = Math.max(0, Math.round(Number(x[key]) || 0));
  }
  const amount = (x, max) => Math.min(max, Math.max(0, Number(x) || 0));
  for (const x of [...out.workouts, ...out.training]) {
    if (!SPORTS.includes(x.kind)) x.kind = "gym";
    text(x, "title"); x.minutes = Math.round(amount(x.minutes, 1440));
  }
  for (const x of out.workouts) {
    text(x, "note");
    x.km = amount(x.km, 1000); x.seconds = Math.round(amount(x.seconds, 172800));
    x.exercises = (Array.isArray(x.exercises) ? x.exercises : []).filter((e) => object(e) && typeof e.name === "string" && e.name.trim())
      .map((e) => ({ name: e.name.trim(), sets: Math.round(amount(e.sets, 99)), reps: Math.round(amount(e.reps, 999)), weight: amount(e.weight, 999) }));
    x.climbs = Object.fromEntries(Object.entries(object(x.climbs) ? x.climbs : {}).filter(([g]) => /^(\d|1[0-7])$/.test(g)).map(([g, n]) => [g, Math.round(amount(n, 99))]).filter(([, n]) => n));
  }
  for (const x of out.training) {
    text(x, "time");
    if (!(Number.isInteger(x.day) && x.day >= 0 && x.day <= 6)) x.day = 0; // Monday is 0
    if (!isDay(x.since)) x.since = isoDay();
  }
  out.goals = out.goals.filter((x) => AREAS.includes(x.area));
  for (const x of out.goals) {
    text(x, "title"); text(x, "ref");
    x.minutes = Math.round(amount(x.minutes, 10080)) || 60;
    x.parts = SPORTS.includes(x.area) ? (Array.isArray(x.parts) ? x.parts : []).filter((p) => object(p) && typeof p.name === "string").map((p) => ({ name: p.name.trim(), times: Math.round(amount(p.times, 14)) })).filter((p) => p.times) : [];
    x.since = monday(realDay(x.since) ? x.since : isoDay());
  }
  for (const x of out.decks) {
    text(x, "lang");
    if (x.course !== undefined && (typeof x.course !== "string" || x.course in {})) delete x.course;
    if (x.course) {
      if (!(Number.isInteger(x.perWeek) && x.perWeek >= 1 && x.perWeek <= 7)) x.perWeek = 5;
      if (!["beides", "pinyin", "zeichen"].includes(x.script)) x.script = "beides";
      if (x.reading !== undefined && !["romaji", "kana"].includes(x.reading)) delete x.reading;
    }
  }
  for (const x of out.cards) {
    text(x, "front", "?"); text(x, "back", "?");
    for (const key of ["reading", "group", "example", "exampleBack"]) if (x[key] !== undefined) text(x, key);
    for (const key of ["interval", "reps", "lapses"]) if (!Number.isFinite(x[key])) x[key] = 0;
    if (!Number.isFinite(x.ease)) x.ease = 2.5;
    if (!isDay(x.due)) x.due = null;
    if (x.sign) x.sign = true; else delete x.sign; // a sign of a script and no word
    if (x.front === "教授" && x.reading === "jiāoshòu") x.reading = "jiàoshòu"; // was wrong in the course up to 0.7
  }
  const whole = (x, max) => Math.min(max, Math.max(0, Math.round(Number(x) || 0)));
  out.game = Object.fromEntries(Object.entries(out.game).filter(([, x]) => object(x) && Number.isFinite(Number(x.stars ?? NaN))).map(([k, x]) => [k, { stars: whole(x.stars, 3), best: whole(x.best, 100), day: isDay(x.day) ? x.day : "" }]));
  // Days in the future stay: it may be the clock that is wrong now.
  const kept = (map, ok) => Object.fromEntries(Object.entries(map).filter(([k, n]) => ok(k, n)));
  out.learned = kept(out.learned, (k, n) => /^.{10}(~[\w-]{1,36})?$/.test(k) && realDay(k.slice(0, 10)) && Number.isFinite(n) && n >= 1);
  for (const k of Object.keys(out.learned)) out.learned[k] = Math.min(86400, Math.round(out.learned[k]));
  out.flameGoals = kept(out.flameGoals, (k, n) => realDay(k) && FLAME_GOALS.includes(n));
  out.settings.work = out.settings.work === true;
  if (!["", ...FLAME_GOALS.map(String)].includes(out.settings.flame)) out.settings.flame = base.settings.flame;
  for (const plan of out.plans) for (const key of ["notes", "links", "stickies"]) plan[key] = Array.isArray(plan[key]) ? plan[key].filter(object) : [];
  for (const plan of out.plans) {
    for (const x of plan.notes) { x.id ||= crypto.randomUUID(); text(x, "title"); text(x, "note"); }
    for (const x of plan.stickies) { x.id ||= crypto.randomUUID(); text(x, "text"); }
  }
  return out;
}

// ---- Notes: "memos" in the data, because "notes" are the steps of a plan ----
/** The title, or else the first line that says something. */
export const memoTitle = (x) => x.title.trim() || plainLines(x.text)[0] || "";
export const memoPreview = (x) => plainLines(x.text).slice(x.title.trim() ? 0 : 1).join(" ").slice(0, 120);
const folded = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Notes that hold every word searched for and the tag, if there is one: the pinned ones first, then the latest. */
export function memoList(memos, query = "", tag = "") {
  const words = folded(query).split(/\s+/).filter(Boolean), own = tag.toLowerCase();
  return memos.filter((x) => { const all = folded(`${x.title}\n${x.text}`); return words.every((w) => all.includes(w)) && (!own || tagsIn(x.text).some((t) => t.toLowerCase() === own)); })
    .sort((a, b) => b.pinned - a.pinned || b.changed - a.changed);
}
/** All tags as [tag, number of notes], the most used first. */
export function memoTags(memos) {
  const all = new Map();
  for (const x of memos) for (const tag of tagsIn(x.text)) { const key = tag.toLowerCase(), was = all.get(key); all.set(key, [was?.[0] ?? tag, (was?.[1] ?? 0) + 1]); }
  return [...all.values()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
/** The note a link leads to. */
export const memoNamed = (memos, name) => memoList(memos).find((x) => keyOf(name) && keyOf(memoTitle(x)) === keyOf(name));
/** The other notes that link to this one. */
export function memosLinking(memos, memo) {
  const key = keyOf(memoTitle(memo));
  return key && memoNamed(memos, key) === memo ? memoList(memos).filter((x) => x !== memo && linksIn(x.text).has(key)) : [];
}
/** A note has another title now: the links to it follow, unless they fit another note. */
export function memoRenamed(memos, memo, before) {
  const now = memoTitle(memo);
  if (!keyOf(before) || !keyOf(now) || keyOf(before) === keyOf(now) || memoNamed(memos, before)) return false;
  let any = false;
  for (const x of memos) { const text = relink(x.text, before, now); if (text !== x.text) { x.text = text; any = true; } }
  return any;
}

// ---- Two writers: this window and an AI agent (or a second window) ----

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Combine two versions that both come from base. Entries both have changed are combined field by field; if both changed the same field, mine wins. */
export function merge(base, mine, theirs) {
  const out = { ...theirs };
  for (const key of Object.keys(base)) if (!(key in mine)) delete out[key];
  for (const key of Object.keys(mine)) {
    if (same(base[key], mine[key])) continue;
    out[key] = mine[key];
    const lists = [base[key], mine[key], theirs[key]];
    if (lists.every((x) => x && typeof x === "object" && !Array.isArray(x))) { // settings and counters, one by one
      out[key] = { ...theirs[key] };
      for (const k of new Set([...Object.keys(base[key]), ...Object.keys(mine[key])])) {
        if (same(base[key][k], mine[key][k])) continue;
        if (k in mine[key]) out[key][k] = mine[key][k]; else delete out[key][k];
      }
      continue;
    }
    if (!lists.every((l) => Array.isArray(l) && l.every((x) => x && typeof x === "object"))) continue;
    const id = (x) => x.id || JSON.stringify(x); // older reading entries and calendar events have no id
    const [was, own] = lists.map((l) => new Map(l.map((x) => [id(x), x])));
    const there = new Set(theirs[key].map(id));
    out[key] = [
      ...theirs[key].filter((x) => own.has(id(x)) || !was.has(id(x)))
        .map((x) => { const o = own.get(id(x)), w = was.get(id(x)); return !o || same(o, w) ? x : w ? merge(w, o, x) : o; }),
      ...mine[key].filter((x) => !there.has(id(x)) && !same(x, was.get(id(x)))),
    ];
  }
  // What hung on something the other side has deleted goes with it.
  if (Array.isArray(out.links) && Array.isArray(out.notes)) { const there = new Set(out.notes.map((n) => n.id)); out.links = out.links.filter((l) => there.has(l.from) && there.has(l.to)); }
  if (Array.isArray(out.cards) && Array.isArray(out.decks) && Array.isArray(base.decks)) {
    const there = new Set(out.decks.map((d) => d.id)), gone = new Set(base.decks.map((d) => d.id).filter((x) => !there.has(x)));
    if (gone.size) out.cards = out.cards.filter((c) => !gone.has(c.deckId));
  }
  return out;
}

// ---- Ideas ----

export const IDEA_PROMPTS = {
  de: `Hilf mir, aus dieser Idee einen Plan zu machen.

Idee: {idee}
Notiz: {notiz}
ID in Know What: {id}

1. Lies mit dem Know-What-Werkzeug „uebersicht“, was ich schon vorhabe und wann ich Zeit habe.
2. Frag mich erst aus, mit Antworten zum Anklicken: Ziel, Umfang, was es schon gibt. Frag auch immer: Will ich eine Deadline? Soll es in den Wochenplan?
3. Schlag zwei verschiedene Wege vor, die zu dieser Idee passen, kein festes Schema.
4. Leg meinen Weg mit „plan_zeichnen“ (idee_id) in passender Form auf die Tafel. Ohne mein Ja keine Deadlines und Termine, der Plan bleibt offen.

Antworte auf Deutsch, kurz und einfach.`,
  en: `Help me turn this idea into a plan.

Idea: {idee}
Note: {notiz}
ID in Know What: {id}

1. Use the Know What tool "uebersicht" to read what I already have planned and when I have time.
2. Interview me first, with answers I can click: goal, size, what exists already. Always ask too: do I want a deadline? Should it go into my week plan?
3. Suggest two different ways that suit this idea, no fixed scheme.
4. Put the way I pick on the wall with "plan_zeichnen" (idee_id), in a form that suits it. Without my yes no deadlines and no sessions, the plan stays open.

Answer in English, short and simple.`,
  es: `Ayúdame a convertir esta idea en un plan.

Idea: {idee}
Nota: {notiz}
ID en Know What: {id}

1. Con la herramienta de Know What "uebersicht", lee lo que ya tengo previsto y cuándo tengo tiempo.
2. Primero hazme preguntas con respuestas para elegir: objetivo, alcance, qué existe ya. Pregunta siempre: ¿quiero una fecha límite? ¿Va en mi plan semanal?
3. Propón dos caminos distintos que encajen con la idea, sin esquema fijo.
4. Pon el que elija en el tablero con "plan_zeichnen" (idee_id), con una forma adecuada. Sin mi sí, nada de fechas ni sesiones: el plan queda abierto.

Responde en español, breve y sencillo.`,
};
export const PLAN_PROMPTS = {
  de: `Hilf mir, diesen Plan auszuarbeiten.

Plan: {idee}
ID in Know What: {id}

1. Lies mit dem Know-What-Werkzeug „uebersicht“ den Plan mit seinen Schritten und wann ich Zeit habe.
2. Frag mich erst aus, mit Antworten zum Anklicken. Frag auch immer: Will ich eine Deadline? Soll es in den Wochenplan?
3. Zeig mir kurz, welche Schritte fehlen, was nacheinander kommt und was parallel geht.
4. Wenn ich zustimme: Ergänze die Tafel mit „plan_zeichnen“ (plan_id). Ohne mein Ja keine Deadlines und Termine.

Antworte auf Deutsch, kurz und einfach.`,
  en: `Help me work out this plan.

Plan: {idee}
ID in Know What: {id}

1. Use the Know What tool "uebersicht" to read the plan with its steps and when I have time.
2. Interview me first, with answers I can click. Always ask too: do I want a deadline? Should it go into my week plan?
3. Show me briefly which steps are missing, what comes one after another and what can run in parallel.
4. If I agree: extend the wall with "plan_zeichnen" (plan_id). Without my yes no deadlines and no sessions.

Answer in English, short and simple.`,
  es: `Ayúdame a desarrollar este plan.

Plan: {idee}
ID en Know What: {id}

1. Con la herramienta de Know What "uebersicht", lee el plan con sus pasos y cuándo tengo tiempo.
2. Primero hazme preguntas con respuestas para elegir. Pregunta siempre: ¿quiero una fecha límite? ¿Va en mi plan semanal?
3. Muéstrame en breve qué pasos faltan, qué va en orden y qué puede ir en paralelo.
4. Si estoy de acuerdo: completa el tablero con "plan_zeichnen" (plan_id). Sin mi sí, nada de fechas ni sesiones.

Responde en español, breve y sencillo.`,
};
const NOTE_WORDS = { de: ["keine", "steht in Know What"], en: ["none", "see Know What"], es: ["ninguna", "está en Know What"] };
const PROMPT_ROOM = 1900; // characters once encoded; Windows cuts links at about 2000

/** The text for Claude. A long note is shortened; the agent finds all of it through the id. */
export function ideaPrompt(idea, template, lang = "de") {
  const [none, inside] = NOTE_WORDS[lang];
  const fill = (note) => (template || IDEA_PROMPTS[lang]).replace(/\{(idee|notiz|id)\}/g, (_, k) => ({ idee: idea.title, notiz: note || none, id: idea.id })[k]);
  const fits = (text) => encodeURIComponent(text).length <= PROMPT_ROOM;
  const note = [...(idea.note || "")];
  if (fits(fill(note.join("")))) return fill(note.join(""));
  let n = note.length;
  while (n > 0 && !fits(fill(`${note.slice(0, n).join("")} …`))) n = Math.floor(n * 0.9);
  const text = fill(n ? `${note.slice(0, n).join("")} …` : inside);
  return fits(text) ? text : null;
}

// ---- What belongs together: entries know their plan (planId), its step (stepId) and their idea (ideaId) ----

export const ENTRIES = ["deadlines", "blocks", "todos"];
const begins = (long, short) => long.startsWith(short) && !/[\p{L}\p{N}]/u.test(long[short.length] || "");
/** Older entries do not know their plan, but are named after it: "Protein bar: ask five people". */
export function namedAfter(title, name) {
  const front = title.split(":"), key = front[0].trim().toLowerCase(), whole = name.trim().toLowerCase();
  if (front.length < 2 || whole.length < 4 || !(key.includes(" ") || key === whole)) return false;
  return begins(whole, key) || begins(key, whole);
}
/** All that hangs on some entries of one list: { list name: entries }, without the entries themselves. */
export function linked(state, list, items) {
  const own = new Set(items.map((x) => x.id)), out = {};
  const take = (name, test) => { const found = state[name].filter((x) => !(name === list && own.has(x.id)) && test(x)); if (found.length) out[name] = found; };
  if (list === "decks") { take("cards", (c) => own.has(c.deckId)); const courses = new Set(items.map((d) => d.course).filter(Boolean)); take("blocks", (b) => courses.has(b.course)); }
  if (list === "books") take("reading", (r) => own.has(r.bookId));
  if (list === "pieces") take("practice", (p) => own.has(p.pieceId));
  if (list === "deadlines") take("blocks", (b) => own.has(b.deadlineId));
  if (list === "goals") take("blocks", (b) => own.has(b.goalId) && !b.done);
  if (list === "notes") for (const name of ENTRIES) take(name, (x) => own.has(x.stepId));
  if (list === "ideas" || list === "plans") {
    if (list === "ideas") take("plans", (p) => own.has(p.ideaId));
    const plans = list === "plans" ? items : out.plans || [], planIds = new Set(plans.map((p) => p.id));
    const ideas = new Set(list === "ideas" ? own : plans.map((p) => p.ideaId).filter(Boolean)), names = [...items, ...plans].map((x) => x.title);
    const mine = (x) => (x.planId ? planIds.has(x.planId) : ideas.has(x.ideaId) || names.some((name) => namedAfter(x.title, name)));
    take("deadlines", mine);
    const due = new Set((out.deadlines || []).map((d) => d.id));
    take("blocks", (b) => mine(b) || due.has(b.deadlineId));
    take("todos", mine);
  }
  return out;
}
/** Other open sessions of the same plan, deadline, course or name. */
export function series(state, block) {
  const key = (b) => b.deadlineId || b.planId || b.course || (b.title.includes(":") ? b.title.split(":")[0].trim().toLowerCase() : "");
  return key(block) ? state.blocks.filter((b) => b.id !== block.id && !b.done && key(b) === key(block)) : [];
}
const planOfStep = (state, id) => state.plans.find((p) => p.notes.some((n) => n.id === id));
const ofStep = (state, id) => ENTRIES.flatMap((name) => state[name].filter((x) => x.stepId === id).map((x) => [name, x]));
/** Ticking a step ticks its entries. */
export function followStep(state, step, today) {
  for (const [name, x] of ofStep(state, step.id)) if (!!x.done !== step.done) x.done = name === "deadlines" ? (step.done ? today : null) : step.done;
}
/** Ticking the last entry of a step ticks the step. */
export function followEntry(state, entry) {
  const step = entry.stepId && planOfStep(state, entry.stepId)?.notes.find((n) => n.id === entry.stepId);
  if (step) step.done = ofStep(state, step.id).every(([, x]) => x.done);
}

// ---- The week as a grid of 24 hours ----

export const DAY = 1440, SHORTEST = 28; // minutes; a shorter entry is drawn this long, so that it can be read
/** Minutes since midnight, or null without a real time. */
export function minuteOf(time) {
  const m = /^(\d{1,2}):(\d\d)$/.exec(time || "");
  return m && m[1] < 24 && m[2] < 60 ? m[1] * 60 + Number(m[2]) : null;
}
/** From when to when, as in 19:00–20:00. Without a length only the start, without a time nothing. */
export function fromTo({ time, minutes }) {
  const at = minuteOf(time), end = (at + Math.round(Number(minutes) || 0)) % 1440;
  return at === null ? "" : Number(minutes) > 0 ? `${time}–${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}` : time;
}
/** What of an entry falls on a day: { start, end } in minutes, or null. An entry may run past midnight. */
export function partOn(day, { date, time, minutes }) {
  const at = minuteOf(time), length = Math.max(0, Number(minutes) || 0);
  if (at === null) return null;
  if (date === day) return { start: at, end: Math.min(DAY, at + length) };
  if (date === addDays(day, -1) && length <= DAY && at + length > DAY) return { start: 0, end: at + length - DAY };
  return null; // longer calendar events are listed as full days after the first one
}
/** Entries at the same time stand side by side: adds top, bottom, lane and lanes to each { start, end }. */
export function sideBySide(parts) {
  const all = parts.map((p) => { const top = Math.min(p.start, DAY - SHORTEST); return { ...p, top, bottom: Math.max(p.end, top + SHORTEST) }; }).sort((a, b) => a.top - b.top || b.bottom - a.bottom);
  let group = [], ends = [];
  const close = () => { for (const p of group) p.lanes = ends.length; group = []; ends = []; };
  for (const p of all) {
    if (group.length && p.top >= Math.max(...ends)) close();
    const free = ends.findIndex((end) => end <= p.top);
    p.lane = free < 0 ? ends.length : free;
    ends[p.lane] = p.bottom;
    group.push(p);
  }
  close();
  return all;
}

/** The year resolutions are made for: right after Christmas it is already the next one. */
export const resolutionYear = (day) => Number(day.slice(0, 4)) + (day.slice(5) >= "12-26" ? 1 : 0);

// ---- How the day is going ----

/** What is known about today, and the mood that follows from it. goals: [part, whole] of everything that has a goal today. */
export function dayMood({ late = 0, near = 0, week = 0, finished = 0, goals = [], openTodos = 0, hour = 12 }) {
  const real = goals.filter(([, whole]) => whole > 0), sum = real.reduce((s, [part, whole]) => s + Math.min(1, part / whole), 0);
  const parts = real.length + openTodos, share = parts ? sum / parts : 0;
  const all = parts > 0 && share > 0.999;
  const mood = late ? "alarm" : all ? "legende" : near || week >= 4 ? "druck" : share >= 0.5 ? "lauf" : hour >= 23 || hour < 5 ? "nacht" : parts ? "fokus" : "ruhe";
  return { mood, share, finished };
}

// ---- Plans: notes {id, x, y, title, note, minutes, color, done} and links {from, to} ----

export const NOTE_W = 230, STEP_X = 320, STICKY = 176; // width of a note, distance between two columns, size of a free sticky note
const NOTE_H = 132, GAP = 26;
const before = (plan, id) => plan.links.filter((l) => l.to === id).map((l) => l.from);

/** "done", "ready" (everything before it is done) or "waiting" */
export function noteStates(plan) {
  const done = new Map(plan.notes.map((n) => [n.id, n.done]));
  return new Map(plan.notes.map((n) => [n.id, n.done ? "done" : before(plan, n.id).some((id) => done.get(id) === false) ? "waiting" : "ready"]));
}
/** Link two notes; false if that is impossible, because it exists or would run in a circle. */
export function addLink(plan, from, to) {
  if (from === to || plan.links.some((l) => l.from === from && l.to === to)) return false;
  const seen = new Set(), open = [from];
  while (open.length) {
    const id = open.pop();
    if (id === to) return false;
    if (!seen.has(id)) { seen.add(id); open.push(...before(plan, id)); }
  }
  plan.links.push({ from, to });
  return true;
}
export function removeNote(plan, id) {
  plan.notes = plan.notes.filter((n) => n.id !== id);
  plan.links = plan.links.filter((l) => l.from !== id && l.to !== id);
}
/** Steps and sticky notes that never got a text, because the window was closed too early. Returns whether there were any. */
export function dropEmpty(plan) {
  const empty = plan.notes.filter((n) => !n.title?.trim()), stickies = plan.stickies.filter((s) => s.text?.trim()), any = empty.length > 0 || stickies.length < plan.stickies.length;
  for (const n of empty) removeNote(plan, n.id);
  plan.stickies = stickies;
  return any;
}
/** The first height at or below y where a note in this column covers no other. */
export function freeY(notes, x, y) {
  const near = notes.filter((n) => Math.abs(n.x - x) < NOTE_W + 10).sort((a, b) => a.y - b.y);
  for (const n of near) if (y < n.y + NOTE_H + GAP && y + NOTE_H + GAP > n.y) y = n.y + NOTE_H + GAP;
  return Math.round(y);
}
/** Column of every note: one more than the furthest note before it. */
function columns(plan) {
  const out = new Map(), ids = new Set(plan.notes.map((n) => n.id));
  const column = (id, path = new Set()) => {
    if (out.has(id)) return out.get(id);
    if (path.has(id)) return 0; // a circle in a damaged file
    const inner = new Set(path).add(id);
    out.set(id, Math.max(-1, ...before(plan, id).filter((x) => ids.has(x)).map((x) => column(x, inner))) + 1);
    return out.get(id);
  };
  for (const id of ids) column(id);
  return out;
}
const box = (notes, heights) => ({ top: Math.min(...notes.map((n) => n.y)), end: Math.max(...notes.map((n) => n.y + (heights.get(n.id) || NOTE_H))) });
/** A form that suits the steps: a long chain winds, one step with many followers gets them all around it. */
export function suitableForm(plan) {
  const most = Math.max(0, ...plan.notes.map((n) => plan.links.filter((l) => l.from === n.id).length));
  return Math.max(0, ...columns(plan).values()) >= 5 ? "weg" : most >= 5 ? "mindmap" : "fluss";
}
/** Tidy up in the form of the plan: "fluss" to the right, "baum" downwards, "weg" winding, "mindmap" around the middle. */
export function arrange(plan, heights = new Map()) {
  if (!plan.notes.length) return;
  ({ baum: tree, weg: winding, mindmap: around }[plan.form] || flow)(plan, heights);
  const boxes = plan.notes.map((n) => ({ x: n.x, y: n.y, w: NOTE_W, h: heights.get(n.id) || NOTE_H }));
  for (const s of (plan.stickies || []).filter((x) => Number.isFinite(x.x))) { Object.assign(s, freeSpot(boxes, s.x, s.y)); boxes.push({ x: s.x, y: s.y, w: STICKY, h: STICKY }); }
}
/** The place closest to x, y where a free sticky note covers nothing. */
export function freeSpot(boxes, x, y, size = STICKY) {
  const free = (a, b) => boxes.every((o) => a >= o.x + o.w + 12 || o.x >= a + size + 12 || b >= o.y + o.h + 12 || o.y >= b + size + 12);
  for (let far = 0; far < 6000; far += 40) {
    const turns = far ? Math.ceil(far / 12) : 1;
    for (let i = 0; i < turns; i += 1) {
      const a = Math.round(x + far * Math.cos((i / turns) * 2 * Math.PI)), b = Math.round(y + far * Math.sin((i / turns) * 2 * Math.PI));
      if (free(a, b)) return { x: a, y: b };
    }
  }
  return { x, y };
}
export const planBoxes = (plan, heights = new Map()) => [...plan.notes.map((n) => ({ x: n.x, y: n.y, w: NOTE_W, h: heights.get(n.id) || NOTE_H })), ...(plan.stickies || []).filter((s) => Number.isFinite(s.x)).map((s) => ({ x: s.x, y: s.y, w: STICKY, h: STICKY }))];
/** Ideas from elsewhere have no place on their wall yet: they hang in rows below the others. True if one got a place. */
export function placeIdeas(ideas) {
  const lost = ideas.filter((t) => !Number.isFinite(t.x) || !Number.isFinite(t.y)), there = ideas.filter((t) => !lost.includes(t)), step = STICKY + 34;
  const left = there.length ? Math.min(...there.map((t) => t.x)) : 0, top = there.length ? Math.max(...there.map((t) => t.y)) + step + 20 : 0;
  lost.forEach((t, i) => { t.x = left + (i % 5) * step; t.y = top + Math.floor(i / 5) * step; });
  return lost.length > 0;
}
/** The lanes of the to-do wall. What is late belongs to today. */
export const LANES = ["heute", "morgen", "spaeter", "ohne"];
export const todoLane = (t, today) => (!t.due ? "ohne" : t.due <= today ? "heute" : t.due === addDays(today, 1) ? "morgen" : "spaeter");
/** The date a to-do gets in a lane. */
export const laneDue = (lane, today) => ({ heute: today, morgen: addDays(today, 1), spaeter: addDays(today, 7), ohne: "" })[lane];
export function todoLanes(todos, today) {
  const out = Object.fromEntries(LANES.map((lane) => [lane, []]));
  for (const t of [...todos].sort((a, b) => (a.due || "").localeCompare(b.due || ""))) out[todoLane(t, today)].push(t);
  return out;
}
/** A free idea becomes a step: its first line is the title, the rest the note. */
export function stickyToStep(plan, id) {
  const s = plan.stickies.find((x) => x.id === id), [title, ...rest] = s.text.trim().split("\n");
  plan.stickies = plan.stickies.filter((x) => x !== s);
  plan.notes.push({ id, x: s.x, y: s.y, title, note: rest.join("\n").trim(), minutes: 0, color: s.color, done: false });
}
function tree(plan, heights) {
  const col = columns(plan), at = new Map(plan.notes.map((n) => [n.id, n])), step = NOTE_W + 40;
  let y = 0;
  for (let c = 0; c <= Math.max(...col.values()); c += 1) {
    const wish = new Map(plan.notes.filter((n) => col.get(n.id) === c).map((n, i) => {
      const from = before(plan, n.id).map((id) => at.get(id)).filter(Boolean);
      return [n, from.length ? from.reduce((s, f) => s + f.x, 0) / from.length : i * step];
    }));
    const list = [...wish.keys()].sort((a, b) => wish.get(a) - wish.get(b));
    let x = -Infinity;
    for (const n of list) { n.y = y; n.x = Math.max(wish.get(n), x); x = n.x + step; }
    const shift = list.reduce((s, n) => s + n.x - wish.get(n), 0) / list.length;
    for (const n of list) n.x = Math.round(n.x - shift);
    y = box(list, heights).end + 70;
  }
}
function winding(plan, heights, wide = 4) {
  flow(plan, heights);
  const col = columns(plan);
  let y = 0;
  for (let row = 0; row * wide <= Math.max(...col.values()); row += 1) {
    const list = plan.notes.filter((n) => Math.floor(col.get(n.id) / wide) === row), { top, end } = box(list, heights);
    for (const n of list) { const c = col.get(n.id) % wide; n.x = (row % 2 ? wide - 1 - c : c) * STEP_X; n.y += y - top; }
    y += end - top + 80;
  }
}
function around(plan, heights) {
  const after = (id) => plan.links.filter((l) => l.from === id).length;
  const middle = plan.notes.reduce((best, n) => (after(n.id) > after(best.id) ? n : best)), col = columns(plan), side = new Map();
  let turn = 0;
  for (const n of plan.notes.filter((x) => x !== middle).sort((a, b) => col.get(a.id) - col.get(b.id))) {
    const known = before(plan, n.id).find((id) => side.has(id));
    side.set(n.id, known ? side.get(known) : turn++ % 2);
  }
  for (const s of [0, 1]) {
    const mine = plan.notes.filter((n) => side.get(n.id) === s), ids = new Set(mine.map((n) => n.id));
    const links = plan.links.filter((l) => ids.has(l.from) && ids.has(l.to));
    for (const n of mine) if (!links.some((l) => l.to === n.id)) links.push({ from: middle.id, to: n.id });
    flow({ notes: [middle, ...mine], links }, heights);
    const { x, y } = middle;
    for (const n of mine) { n.x = (n.x - x) * (s ? -1 : 1); n.y -= y; }
    middle.x = middle.y = 0;
  }
}
/** Steps from left to right, parallel ones below each other, close to what comes before. */
function flow(plan, heights) {
  const col = columns(plan), at = new Map(plan.notes.map((n) => [n.id, n])), tall = (n) => heights.get(n.id) || NOTE_H;
  for (let c = 0; c <= Math.max(0, ...col.values()); c += 1) {
    const wish = new Map(plan.notes.filter((n) => col.get(n.id) === c).map((n, i) => {
      const from = before(plan, n.id).map((id) => at.get(id)).filter(Boolean);
      return [n, from.length ? from.reduce((s, f) => s + f.y, 0) / from.length : i * (NOTE_H + GAP)];
    }));
    const list = [...wish.keys()].sort((a, b) => wish.get(a) - wish.get(b));
    let y = -Infinity;
    for (const n of list) { n.x = c * STEP_X; n.y = Math.max(wish.get(n), y); y = n.y + tall(n) + GAP; }
    const shift = list.reduce((s, n) => s + n.y - wish.get(n), 0) / list.length; // parallel steps spread up and down
    for (const n of list) n.y = Math.round(n.y - shift);
  }
}
/** Where the next step after this one goes, in the direction the plan grows. */
export function nextSpot(plan, from, others = plan.notes) {
  if (plan.form === "baum") {
    const y = from.y + NOTE_H + 70, near = others.filter((n) => Math.abs(n.y - y) < NOTE_H + 10);
    let x = from.x;
    while (near.some((n) => Math.abs(n.x - x) < NOTE_W + 10)) x += NOTE_W + 40;
    return { x, y };
  }
  const came = others.find((n) => plan.links.some((l) => l.from === n.id && l.to === from.id));
  const x = from.x + (came && came.x > from.x ? -STEP_X : STEP_X);
  return { x, y: freeY(others, x, from.y) };
}
/** Give a place to everything that has none yet. Returns whether there was any. */
export function placeNotes(plan) {
  const placed = placeSteps(plan), lost = (plan.stickies ||= []).filter((s) => !Number.isFinite(s.x) || !Number.isFinite(s.y));
  const boxes = planBoxes(plan), under = boxes.length ? Math.max(...boxes.map((b) => b.y + b.h)) + 50 : 0, x = boxes.length ? Math.min(...boxes.map((b) => b.x)) : 0;
  lost.forEach((s, i) => { s.x = x + (i % 5) * (STICKY + 30); s.y = under + Math.floor(i / 5) * (STICKY + 30); });
  return placed || lost.length > 0;
}
function placeSteps(plan) {
  const lost = plan.notes.filter((n) => !Number.isFinite(n.x) || !Number.isFinite(n.y));
  if (!lost.length) return false;
  if (lost.length * 2 > plan.notes.length) { plan.form ||= suitableForm(plan); arrange(plan); return true; } // mostly new
  const col = columns(plan), placed = plan.notes.filter((n) => !lost.includes(n));
  for (const n of lost.sort((a, b) => col.get(a.id) - col.get(b.id))) {
    const from = before(plan, n.id).map((id) => placed.find((p) => p.id === id)).filter(Boolean);
    const last = from.sort((a, b) => col.get(b.id) - col.get(a.id))[0], x = Math.min(...placed.map((p) => p.x));
    Object.assign(n, last ? nextSpot(plan, last, placed) : { x, y: freeY(placed, x, Math.max(...placed.map((p) => p.y))) });
    placed.push(n);
  }
  return true;
}

// ---- Flashcards: spaced repetition, a simplified SM-2 ----

export const newCard = (front, back) => ({ front, back, due: null, interval: 0, ease: 2.5, reps: 0, lapses: 0 });

/** grade: 0 again, 1 hard, 2 good, 3 easy */
export function rate(card, grade, today) {
  const { interval: i, reps } = card;
  const ease = Math.max(1.3, card.ease + [-0.2, -0.15, 0, 0.15][grade]);
  if (grade === 0) return { ...card, ease, reps: 0, interval: 0, due: today, lapses: card.lapses + (reps > 0 ? 1 : 0) };
  let next;
  if (reps === 0) next = [0, 1, 2, 4][grade];
  else {
    const hard = Math.max(i + 1, Math.round(i * 1.2));
    const good = Math.max(hard + 1, Math.round(i * ease));
    next = [0, hard, good, Math.max(good + 1, Math.round(i * ease * 1.3))][grade];
  }
  next = Math.min(next, 365);
  return { ...card, ease, reps: reps + 1, interval: next, due: addDays(today, next) };
}

/** How many of these cards were right or wrong the last time; a wrong answer is what sets the interval to 0. */
export const score = (cards) => ({ right: cards.filter((c) => c.due && c.interval > 0).length, wrong: cards.filter((c) => c.due && !c.interval).length });

/** A word counts as known once it is asked this rarely. */
export const KNOWN_DAYS = 21;

const wide = (s) => s.replace(/[’`´]/g, "'").normalize("NFKC"); // also ？ and （ from Asian keyboards
const plain = (s) => wide(s).toLowerCase().replace(/[.!?¡¿„“”"«»。]/g, "").replace(/\s+/g, " ").trim();
/** Without accents and vowel points. Marks of other scripts stay: か and が, पता and पिता are different words. */
const bare = (s) => s.normalize("NFD").replace(/[\u0300-\u036f\u0591-\u05c7\u064b-\u065f\u0670]/g, "").normalize("NFC").replace(/ß/g, "ss").replace(/'/g, "");
function typos(a, b) { // edit distance
  let row = [...b, ""].map((_, i) => i);
  for (const [i, x] of [...a].entries()) row = [...b].reduce((next, y, j) => [...next, Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (x !== y))], [i + 1]);
  return row.at(-1);
}
const ARTICLES = /^(?:(?:der|die|das|the|an?|to|el|la|los|las|il|lo|i|gli|le|un|une|uno|una) |l')/;
/** Compare a typed answer with the wanted one, which may list several, as in "car, auto (colloquial)". */
export function checkAnswer(typed, wanted) {
  const full = plain(wanted), noNote = plain(wide(wanted).replace(/\([^)]*\)/g, " "));
  if (!full) return typed.trim() === wanted.trim() ? "right" : "wrong"; // only signs, as in "…"
  const whole = plain(wide(wanted).replace(/[()]/g, "")); // (an)rufen, Lehrer(in)
  const options = [full, whole, ...whole.split(/[,;/、]/).map((x) => x.trim()), noNote || plain(wide(wanted).replace(/[()]/g, " ")), ...noNote.split(/[,;/、]/).map((x) => x.trim())].filter(Boolean);
  const mine = plain(typed);
  if (!mine) return "wrong";
  const spelled = (o) => o.replace(/[äöüß]/g, (x) => ({ ä: "ae", ö: "oe", ü: "ue", ß: "ss" })[x]);
  const fits = (x) => options.some((o) => o === x || spelled(o) === x || o === `to ${x}`);
  const several = mine.split(/[,;/、]/).map((x) => x.trim()).filter(Boolean); // some of the meanings, in any order
  if (fits(mine) || (several.length > 1 && several.every(fits))) return "right";
  const long = (o) => [...o.replace(ARTICLES, "")].length >= 6; // one letter in a short word makes another word
  const near = (o) => o.replace(/^(der|die|das|the|an?|el|la|los|las) /, "") === mine || bare(o) === bare(mine) || (long(o) && typos(bare(mine), bare(o)) === 1);
  return options.some(near) ? "almost" : "wrong";
}

const meanings = (text) => plain(wide(text).replace(/\([^)]*\)/g, " ")).split(/[,;/、]/).map((x) => x.trim()).filter(Boolean);
/** Pinyin as people type it: without tones and spaces, v for ü. */
const typedReading = (s) => bare(plain(s).replace(/ü/g, "v").normalize("NFD").replace(/u(\p{M}*)\u0308/gu, "v$1")).replace(/[\s'0-9]/g, "");
/** Asked for the foreign word: the word, its reading or another word of this language with the same meaning is right. lang: "it-IT" is less strict about articles and accents. */
export function checkWord(typed, card, cards = [], lang = "") {
  const reads = (c) => (c.reading && typedReading(typed) !== "" && typedReading(typed) === typedReading(c.reading)) || Boolean(sayJapanese(typed, c));
  const italian = lang.toLowerCase().startsWith("it"), wanted = meanings(card.back);
  const others = cards.filter((c) => c.deckId === card.deckId && c.id !== card.id && !c.sign), twin = (c) => meanings(c.back).some((m) => wanted.includes(m));
  if (reads(card)) return sayJapanese(typed, card) === "short" && others.some((c) => sayJapanese(typed, c) === "right" && !twin(c)) ? "almost" : "right"; // obasan is the aunt, obāsan the grandmother
  const direct = italian ? checkItalian(typed, card.front) : checkAnswer(typed, card.front);
  if (direct === "right") return direct;
  const exact = (c) => (italian ? sameCore(typed, c.front) : checkAnswer(typed, c.front) === "right");
  if (direct === "almost") return !(italian && sameCore(typed, card.front)) && others.some((c) => exact(c) && !twin(c)) ? "wrong" : direct; // no slip, but another word
  if (card.reading && !hasKana(card.reading) && typedReading(typed) && typedReading(typed) === typedReading(card.reading).replace(/v/g, "u")) return "almost"; // nu for nü
  return others.some((c) => (plain(c.front) === plain(typed) || reads(c) || (italian && checkAnswer(typed, c.front) === "right")) && twin(c)) ? "right" : "wrong";
}

/** Asked for the meaning. A slip is forgiven, but not if it is the meaning of another word: "lachen" for "machen". */
export function checkMeaning(typed, card, cards = []) {
  const result = checkAnswer(typed, card.back), wanted = meanings(card.back), mine = plain(typed);
  if (result !== "almost" || wanted.some((m) => m.replace(ARTICLES, "") === mine)) return result;
  return cards.some((c) => c.deckId === card.deckId && c.id !== card.id && !c.sign && !meanings(c.back).some((m) => wanted.includes(m)) && checkAnswer(typed, c.back) === "right") ? "wrong" : result;
}

/** Only the reading was shown: words that sound the same (他, 她, 它) are all right. */
export function checkHeard(typed, card, cards = []) {
  const sound = (c) => (hasKana(c.reading) ? romaji(c.reading, c.front) : c.reading), mine = sound(card);
  const same = cards.filter((c) => c.deckId === card.deckId && !c.sign && c.id !== card.id && sound(c) === mine);
  const results = [card, ...same].map((c) => checkMeaning(typed, c, cards.filter((x) => !same.includes(x) && x.id !== card.id)));
  return ["right", "almost"].find((r) => results.includes(r)) || "wrong";
}

// ---- Readings: Pinyin for Chinese, kana for Japanese, none for languages that are written as they sound ----

/** "pinyin", "kana" or "" */
export const readingKind = (lang) => ({ zh: "pinyin", ja: "kana" })[(lang || "").toLowerCase().split("-")[0]] || "";
export const hasKana = (s) => /[\u3041-\u3096\u30a1-\u30fa\uff66-\uff9f]/.test(s || "");
export const allKana = (s) => hasKana(s) && !/[\p{Script=Han}\p{Script=Latin}]/u.test(s);
/** Katakana as hiragana, narrow katakana too. */
const hiragana = (s) => s.replace(/[\uff66-\uff9f]+/g, (x) => x.normalize("NFKC")).normalize("NFC").replace(/[\u30a1-\u30f6]/g, (x) => String.fromCharCode(x.charCodeAt(0) - 0x60));

const KANA = new Map(`あ a い i う u え e お o か ka き ki く ku け ke こ ko が ga ぎ gi ぐ gu げ ge ご go さ sa し shi す su せ se そ so ざ za じ ji ず zu ぜ ze ぞ zo
た ta ち chi つ tsu て te と to だ da ぢ ji づ zu で de ど do な na に ni ぬ nu ね ne の no は ha ひ hi ふ fu へ he ほ ho ば ba び bi ぶ bu べ be ぼ bo ぱ pa ぴ pi ぷ pu ぺ pe ぽ po
ま ma み mi む mu め me も mo や ya ゆ yu よ yo ら ra り ri る ru れ re ろ ro わ wa ゐ i ゑ e を o ゔ vu ぁ a ぃ i ぅ u ぇ e ぉ o ゃ ya ゅ yu ょ yo ゎ wa ゕ ka ゖ ke
しぇ she じぇ je ちぇ che ぢぇ je いぇ ye つぁ tsa つぃ tsi つぇ tse つぉ tso てぃ ti でぃ di とぅ tu どぅ du てゅ tyu でゅ dyu ふぁ fa ふぃ fi ふぇ fe ふぉ fo ふゅ fyu
うぃ wi うぇ we うぉ wo ゔぁ va ゔぃ vi ゔぇ ve ゔぉ vo ゔゅ vyu くぁ kwa くぃ kwi くぇ kwe くぉ kwo ぐぁ gwa`.split(/\s+/).map((x, i, all) => [x, all[i + 1]]).filter((_, i) => i % 2 === 0));
for (const [row, starts] of [["きぎにひびぴみり", ["ky", "gy", "ny", "hy", "by", "py", "my", "ry"]], ["しじちぢ", ["sh", "j", "ch", "j"]]]) [...row].forEach((k, i) => [..."ゃゅょ"].forEach((y, j) => KANA.set(k + y, starts[i] + "auo"[j])));
/** Other ways people type a syllable. */
const TYPED = { し: "si", ち: "ti", つ: "tu", ふ: "hu", じ: "zi", ぢ: "di zi", づ: "du dzu", を: "wo", ゔ: "bu", てぃ: "thi", でぃ: "dhi", とぅ: "twu", どぅ: "dwu", うぃ: "ui", うぇ: "ue" };
const otherWays = (kana, say) => [say, ...(TYPED[kana]?.split(" ") || []), ...[["sh", "sy"], ["ch", "ty"], ["ch", "cy"], ["j", "zy"], ["j", "jy"], ["v", "b"]].filter(([a]) => kana.length > 1 && say.startsWith(a)).map(([a, b]) => b + say.slice(a.length))];
/** Two vowels that meet here belong to two parts of the word, so they do not make a long one. */
const PARTS = [[/みずうみ/g, "みず|うみ"], [/ばあい/g, "ば|あい"], [/じょおう/g, "じょ|おう"], [/(?<![^\s\p{P}])(おも|さそ|まよ|す|ととの|やと)う(?=$|[\s\p{P}])/gu, "$1|う"]];
/** Words that end in the particle は, which is read wa. */
const WA = /^(こんにち|こんばん|で|に|と|の|から|まで|それで|ある[いひ]|また|じつ)は$/;
/**
 * The sounds of a kana text. text: the same in normal writing. With it 歯 (は) is told from the particle は, and the end of 思う (おもう) from a long o.
 * Every sound is { say, typed } with small for っ, n for ん and long for a sound that only makes the vowel before it longer; anything else is { sign }.
 */
function sounds(kana, text) {
  let plainKana = hiragana(kana);
  for (const [from, to] of PARTS) plainKana = plainKana.replace(from, to);
  if (/\p{Script=Han}う[\p{P}\s]*$/u.test(text || "")) plainKana = plainKana.replace(/う([\p{P}\s]*)$/u, "|う$1");
  const out = [], particle = (sign) => text === undefined || hiragana(text).includes(sign);
  for (const part of plainKana.split(/([^\u3041-\u3096ー|]+)/)) {
    if (!/[\u3041-\u3096ー]/.test(part)) { if (part.replaceAll("|", "")) out.push({ sign: part }); continue; }
    const wa = (part === "は" || WA.test(part)) && particle("は"), chars = [...part];
    let vowel = ""; // the one that can still become long
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i], two = KANA.has(c + chars[i + 1]) ? c + chars[i + 1] : c;
      if (c === "|") { vowel = ""; continue; }
      if (c === "っ") { out.push({ small: true }); vowel = ""; continue; }
      if (c === "ん") { out.push({ n: true }); vowel = ""; continue; }
      if (c === "ー" || (vowel && two === c && { a: "あぁ", u: "うぅ", e: "えぇ", o: "うおぉ" }[vowel]?.includes(c))) { if (vowel) out.push({ long: vowel }); vowel = ""; continue; }
      let say = KANA.get(two), typed = otherWays(two, say);
      if (wa && c === "は" && i === chars.length - 1) { say = "wa"; typed = ["wa", "ha"]; }
      if (part === "へ" && particle("へ")) { say = "e"; typed = ["e", "he"]; }
      out.push({ say, typed });
      vowel = say.at(-1);
      if (two !== c) i += 1;
    }
  }
  return out;
}
const MACRON = { a: "ā", i: "ī", u: "ū", e: "ē", o: "ō" };
/** Kana in Latin letters (Hepburn): とうきょう へ いきます。 becomes "Tōkyō e ikimasu." text: see sounds(). */
export function romaji(kana, text) {
  let out = "", small = false;
  const list = sounds(kana, text);
  list.forEach((x, i) => {
    const say = x.say || "";
    if (x.sign) out += x.sign.normalize("NFC").replace(/[、，]/g, ", ").replace(/[。．]/g, ". ").replace(/[！!]/g, "! ").replace(/[？?]/g, "? ").replace(/：/g, ": ").replace(/[「『]/g, " “").replace(/[」』]/g, "” ").replace(/（/g, " (").replace(/）/g, ") ").replace(/[〜～]/g, "~").replace(/[・\u3000]/g, " ");
    else if (x.n) out += /^[aiueoy]/.test(list[i + 1]?.say || "") ? "n'" : "n";
    else if (x.long) out = out.slice(0, -1) + MACRON[x.long];
    else if (say) out += (small && !/^[aiueo]/.test(say) ? (say.startsWith("ch") ? "t" : say[0]) : "") + say;
    small = Boolean(x.small);
  });
  out = out.replace(/\s+/g, " ").replace(/ (?=[,.!?”:)])/g, "").replace(/([“(]) /g, "$1").trim();
  return /[.!?]/.test(out) ? out.replace(/(^|[.!?]”? )([“(~… ]*)(\p{L})/gu, (_, before, signs, x) => before + signs + x.toUpperCase()) : out;
}
/** A reading the way the learner wants to see it. style "romaji" turns kana into Latin letters; everything else stays as it is. */
export const showReading = (reading, text, style) => (style === "romaji" && hasKana(reading) ? romaji(reading, text) : reading || "");

const typedKana = (s) => hiragana(s).replace(/[^\u3041-\u3096ー]/g, "").replace(/(.)ー/g, (_, x) => { const v = KANA.get(x)?.at(-1); return x + ({ a: "あ", i: "い", u: "う", e: "え", o: "う" }[v] || "ー"); });
/** A pattern for a reading typed in Latin letters. exact: long vowels have to be typed long. */
function soundPattern(kana, text, exact) {
  let out = "", small = false;
  const list = sounds(kana, text);
  list.forEach((x, i) => {
    if (x.n) out += /^[bmp]/.test(list[i + 1]?.say || "") ? "(?:nn?|m)" : "nn?";
    else if (x.long) out += `[${x.long}${x.long === "o" ? "u" : ""}:]${exact ? "" : "?"}`;
    else if (x.say) {
      const after = out.endsWith("i") && x.say === "i" ? ["i", ":"] : x.typed;
      out += `(?:${(small ? after.flatMap((t) => (/^[aiueo:]/.test(t) ? [t] : t.startsWith("ch") ? [`t${t}`, `c${t}`] : [t[0] + t])) : after).join("|")})`;
    }
    small = Boolean(x.small);
  });
  return new RegExp(`^${out}$`);
}
/** The ways to say a card, if they are written in kana: "しち、なな" has two. */
function kanaOf(card) {
  const source = hasKana(card.reading) ? card.reading : !card.reading && allKana(card.front) ? card.front : "";
  if (!source) return [];
  return [...new Set([source.replace(/[()（）]/g, ""), source.replace(/[(（][^)）]*[)）]/g, "")].flatMap((x) => [x, ...x.split(/[,，、;；/／]/)]).map((x) => x.trim()).filter(hasKana))];
}
/** Whether a typed text sounds like this card: "right", "short" if only a long vowel was typed short, or "". */
function sayJapanese(typed, card, text = card.front) {
  const ways = kanaOf(card);
  if (!ways.length) return "";
  if (hasKana(typed)) return !/\p{Script=Han}/u.test(typed) && ways.some((w) => typedKana(w) === typedKana(typed)) ? "right" : "";
  const mine = wide(typed).toLowerCase().normalize("NFD").replace(/[\u0304\u0302]/g, ":").replace(/[^\p{L}\p{M}:]/gu, "");
  if (!mine) return "";
  return ways.some((w) => soundPattern(w, text, true).test(mine)) ? "right" : ways.some((w) => soundPattern(w, text, false).test(mine)) ? "short" : "";
}
/** One sign of the script was shown, and its sound typed. */
export const checkSign = (typed, card) => (sayJapanese(typed, { front: card.front }, "") || checkAnswer(typed, card.back) === "right" ? "right" : "wrong");

const ARTICLE = /^(?:(?:il|lo|la|i|gli|le|un|uno|una|l|dei|degli|delle)\s+|(?:l|un)'\s*)/;
/** Italian: a missing or wrong article, accent or apostrophe is a small mistake. "l'amico, l'amica" takes either. */
function checkItalian(typed, front) {
  const direct = checkAnswer(typed, front);
  if (direct === "right") return direct;
  return sameCore(typed, front) ? "almost" : direct;
}
/** The same Italian word, whatever the article and the accents. */
function sameCore(typed, front) {
  const core = (s) => bare(s.replace(ARTICLE, "")), mine = core(plain(typed));
  return mine !== "" && meanings(front).some((w) => core(w) === mine);
}

// ---- Ready-made courses. A word is [word, reading, German, English]. ----

export const lessonWords = (course, n) => course.woerter.slice(course.lektionen[n].von, course.lektionen[n].bis);
/** Topics are [German, English, Spanish, places in the word list]. */
export const topicWords = (course, n) => course.themen[n][3].map((i) => course.woerter[i]);
/** The words that are not among the learner's cards yet, as new cards. */
export function newCards(course, words, cards, deckId, lang) {
  const known = new Set(cards.filter((c) => c.deckId === deckId && !c.sign).map((c) => c.front));
  const topic = new Map(course.themen.flatMap(([de, en, es, list]) => list.map((i) => [course.woerter[i][0], { de, en, es }[lang]])));
  return words.filter(([w]) => !known.has(w))
    .map(([w, reading, de, en]) => ({ deckId, ...newCard(w, lang === "de" ? de : en), reading, group: topic.get(w) || "" }));
}
/** The signs of a script as cards: course.schrift is [German, English, Spanish, [[sign, sound], …]]. They are marked, because は is a sign and a word. */
export function signCards(course, n, cards, deckId, lang) {
  const known = new Set(cards.filter((c) => c.deckId === deckId && c.sign).map((c) => c.front)), [de, en, es, signs] = course.schrift[n];
  return signs.filter(([sign]) => !known.has(sign)).map(([sign, sound]) => ({ deckId, ...newCard(sign, sound), reading: "", group: { de, en, es }[lang], sign: true }));
}
/** "neu", "dabei" (at least one word started) or "sitzt" (every word known for weeks) */
/** Rough levels by the number of words learned until then, as the usual lists count them: 500 for A1, 1,000 for A2, 2,000 for B1, 4,000 for B2. */
const LEVEL_WORDS = [["A1", 500], ["A2", 1000], ["B1", 2000], ["B2", 4000], ["C1", 8000]];
export const lessonLevel = (course, n) => (LEVEL_WORDS.find(([, words]) => (course.lektionen[n].von + course.lektionen[n].bis) / 2 <= words) || ["C2"])[0];
/** The lessons of the core vocabulary by level: [name, first lesson, lesson after the last]. */
export function lessonLevels(course) {
  const out = [];
  for (let n = 0; n < course.grund; n++) {
    const name = lessonLevel(course, n);
    if (out.at(-1)?.[0] === name) out.at(-1)[2] = n + 1; else out.push([name, n, n + 1]);
  }
  return out;
}
export function wordsState(words, byWord) {
  const mine = words.map(([w]) => byWord.get(w));
  if (mine.every((c) => !c)) return "neu";
  return mine.every((c) => c?.interval >= KNOWN_DAYS) ? "sitzt" : "dabei";
}
/** Characters of this lesson that also build other words learned so far: [character, meaning word or null, words]. */
export function wordFamilies(course, lesson, max = 4) {
  const { von, bis } = course.lektionen[lesson];
  const soFar = course.woerter.slice(0, bis);
  const fresh = course.woerter.slice(von, bis);
  const out = [];
  for (const char of new Set(fresh.flatMap(([w]) => ([...w].length > 1 ? [...w] : [])))) {
    if (!/\p{Script=Han}/u.test(char) || "不一的了是有个子么们".includes(char)) continue;
    const words = soFar.filter(([w]) => w.includes(char) && w !== char);
    if (words.length >= 3) out.push([char, soFar.find(([w]) => w === char) || null, words.slice(-6)]);
  }
  return out.sort((a, b) => b[2].length - a[2].length).slice(0, max);
}
/** Course words inside a text written by their reading: "太 … 了" becomes "tài … le". */
export function inPinyin(course, text) {
  const reading = new Map(course.woerter.map(([w, r]) => [w, r]));
  return text.replace(/[\u4e00-\u9fff]+/g, (part) => {
    const best = [[0, []]]; // for every place in the text: characters without a reading, and the words up to here
    for (let end = 1; end <= part.length; end++) for (let n = 1; n <= Math.min(5, end); n++) {
      const word = part.slice(end - n, end), [miss, before] = best[end - n];
      if (n > 1 && !reading.has(word)) continue;
      const cost = miss + (reading.has(word) ? 0 : 1);
      if (!best[end] || cost < best[end][0] || (cost === best[end][0] && before.length + 1 < best[end][1].length)) best[end] = [cost, [...before, reading.get(word) || word]];
    }
    return best.at(-1)[1].join(" ").replace(/ guò(?= |$)/g, "guo").replace(/(^| )(zǒu|kàn|xiǎng|shuō|tīng|děng|shì) \2(?= |$)/g, (_, gap, x) => `${gap}${x}${bare(x)}`); // 去过 qùguo, 走走 zǒuzou
  });
}
/** The same for Japanese, as {text, whole}: "を ください" in kana, then in the wanted style. whole: every kanji had a reading. */
export function inKana(course, text, style) {
  const reading = new Map(course.woerter.map(([w, r]) => [w, r]));
  let whole = true;
  const out = text.replace(/[\p{Script=Han}\u3041-\u3096\u30a1-\u30faー]+/gu, (part) => {
    const best = [[0, 0, []]]; // for every place: signs outside of words, number of pieces, the pieces
    for (let end = 1; end <= part.length; end++) for (let n = 1; n <= Math.min(10, end); n++) {
      const word = part.slice(end - n, end), known = reading.has(word), [miss, count, before] = best[end - n];
      if (n > 1 && !known) continue;
      const loose = !known && before.at(-1)?.loose, cost = miss + (known ? 0 : 1), pieces = count + (loose ? 0 : 1);
      if (!best[end] || cost < best[end][0] || (cost === best[end][0] && pieces < best[end][1])) best[end] = [cost, pieces, loose ? [...before.slice(0, -1), { loose, raw: before.at(-1).raw + word }] : [...before, { loose: !known, raw: word }]];
    }
    const pieces = best.at(-1)[2];
    if (pieces.some((p) => p.loose && /\p{Script=Han}/u.test(p.raw))) whole = false;
    return pieces.map((p) => showReading(p.loose ? p.raw : reading.get(p.raw), p.raw, style)).join(" ");
  });
  return { text: out, whole };
}
/** Dates for the next lessons, spread evenly over the week from start on. */
export function lessonDays(start, perWeek, count) {
  return Array.from({ length: count }, (_, i) => addDays(start, Math.floor(i / perWeek) * 7 + Math.floor((i % perWeek) * 7 / perWeek)));
}

/** Cards to study today: due ones first, then new ones up to the daily limit. */
export function studyQueue(state, today, deckId = null) {
  const mine = state.cards.filter((c) => !deckId || c.deckId === deckId);
  const due = mine.filter((c) => c.due && c.due <= today).sort((a, b) => a.due.localeCompare(b.due));
  const left = Math.max(0, state.settings.newPerDay - (state.newSeen[today] || 0));
  return [...due, ...mine.filter((c) => !c.due).slice(0, left)];
}

export const BATCH = 10; // new words in one go
/** What to learn when the learner picked something: what is due there, then a handful of new cards. */
export function pickedQueue(cards, today, max = BATCH) {
  const due = cards.filter((c) => c.due && c.due <= today).sort((a, b) => a.due.localeCompare(b.due));
  return [...due, ...cards.filter((c) => !c.due).slice(0, max)];
}

// ---- Word lists: the format is shown in the import window and in prompt-sprache.md ----

export const COLUMNS = ["word", "meaning", "reading", "group", "example", "example_meaning"];
const HEADINGS = {
  word: ["word", "front", "wort", "palabra"], meaning: ["meaning", "back", "translation", "bedeutung", "übersetzung", "significado", "traducción"],
  reading: ["reading", "pronunciation", "aussprache", "lesung", "pronunciación"], group: ["group", "topic", "gruppe", "thema", "grupo", "tema"],
  example: ["example", "beispiel", "ejemplo"], example_meaning: ["example_meaning", "example meaning", "beispiel_bedeutung", "beispiel bedeutung", "ejemplo_significado", "ejemplo significado"],
};
const heading = (cell) => COLUMNS.find((c) => HEADINGS[c].includes(cell.trim().toLowerCase()));
function cells(line, sep) {
  const out = [""];
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const at = out.length - 1;
    if (quoted) {
      if (line[i] !== '"') out[at] += line[i];
      else if (line[i + 1] === '"') { out[at] += '"'; i += 1; } else quoted = false;
    } else if (line[i] === '"' && !out[at].trim()) { out[at] = ""; quoted = true; }
    else if (line.startsWith(sep, i)) { out.push(""); i += sep.length - 1; }
    else out[at] += line[i];
  }
  return out.map((x) => x.trim());
}
/**
 * One word per line: word; meaning; reading; group; example; meaning of the example. Only the first two are needed.
 * A tab works too, as do " = " and " - " between just a word and its meaning. A first line with column names may change
 * the order. "# language: ja-JP" says which language it is; other lines with # are notes.
 */
export function parseCards(text) {
  const cards = [], bad = [];
  let order = COLUMNS, fixed = null, language = "", first = true;
  for (const line of text.normalize("NFC").replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim() && l.replace(/^ +| +$/g, "")).filter(Boolean)) {
    if (first && /^sep=.$/i.test(line)) continue; // Excel
    if (line.startsWith("#")) {
      language = /^#\s*(?:language|sprache|idioma)\s*:\s*([a-z]{2,3}(?:-[a-z0-9]+)*)/i.exec(line)?.[1] || language;
      continue;
    }
    if (first) {
      first = false;
      const sep = ["\t", ";", ","].find((s) => { const names = cells(line, s).map(heading); return names.includes("word") && names.includes("meaning"); });
      if (sep) { order = cells(line, sep).map(heading); fixed = sep; continue; }
    }
    const sep = fixed || ["\t", ";", " = ", " - "].find((s) => line.includes(s));
    const pair = sep === " = " || sep === " - "; // a meaning may contain the same sign again
    const parts = !sep ? [] : pair ? [line.slice(0, line.indexOf(sep)).trim(), line.slice(line.indexOf(sep) + 3).trim()] : cells(line, sep);
    const row = Object.fromEntries(order.map((name, i) => [name, parts[i] || ""]));
    if (row.word && row.meaning) cards.push({ front: row.word, back: row.meaning, reading: row.reading || "", group: row.group || "", example: row.example || "", exampleBack: row.example_meaning || "" });
    else bad.push(line);
  }
  return { cards, bad, language };
}
/** Add the words to a language. Words that are there already keep their progress and only get what they lack. */
export function addCards(list, cards, deckId) {
  const have = new Map(list.filter((c) => c.deckId === deckId && !c.sign).map((c) => [c.front, c]));
  const fresh = [];
  for (const c of cards) {
    const old = have.get(c.front);
    if (old) { for (const key of ["reading", "group", "example", "exampleBack"]) if (!old[key] && c[key]) old[key] = c[key]; continue; }
    const card = { deckId, ...newCard(c.front, c.back), ...c };
    have.set(c.front, card);
    fresh.push(card);
  }
  return fresh;
}
/** Words by topic, in the order they first appear; words without one come last under "". */
export function byGroup(cards) {
  const out = new Map();
  for (const c of cards) out.set(c.group || "", [...(out.get(c.group || "") || []), c]);
  const rest = out.get("");
  if (rest) { out.delete(""); out.set("", rest); }
  return out;
}
export const fillPrompt = (text, values) => text.replace(/\{(language|code|meanings|size|goal)\}/g, (_, key) => values[key]);

// ---- Planning ----

/** Minutes of a deadline that are neither done nor planned from today on. */
export function openMinutes(state, deadline, today) {
  const used = state.blocks
    .filter((b) => b.deadlineId === deadline.id && (b.done || b.date >= today))
    .reduce((sum, b) => sum + b.minutes, 0);
  return Math.max(0, Math.round((deadline.effort || 0) * 60) - used);
}

/**
 * Spread the open work evenly over the days before the deadline, within the daily limit.
 * Returns the new blocks and the minutes that did not fit.
 */
export function planDeadline(state, deadline, today) {
  let rest = openMinutes(state, deadline, today);
  if (!rest || deadline.due < today) return { blocks: [], rest };
  const count = Math.min(3660, Math.max(1, daysBetween(today, deadline.due)));
  const days = Array.from({ length: count }, (_, i) => addDays(today, i));
  const used = new Map();
  for (const b of state.blocks) used.set(b.date, (used.get(b.date) || 0) + b.minutes);
  const free = days.map((day) => { const n = Math.min(720, state.settings.dailyCap - (used.get(day) || 0)); return n < 5 ? 0 : n; }); // a session has 5 to 720 minutes
  const share = days.map(() => 0);
  const take = (i, want) => {
    const got = Math.min(want, free[i] - share[i], rest);
    if (got > 0) { share[i] += got; rest -= got; }
  };
  days.forEach((_, i) => take(i, Math.max(30, Math.ceil(rest / (count - i) / 15) * 15)));
  days.forEach((_, i) => take(i, rest)); // use what is still free earlier on
  const blocks = days.map((date, i) => ({ date, minutes: share[i] && Math.max(5, share[i]) })).filter((b) => b.minutes > 0);
  return { blocks, rest };
}

// ---- Instrument and books ----

/** Days in a row with practice, counting from today or, if today is still open, yesterday. */
export function streak(dates, today) {
  const set = new Set(dates);
  let day = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(day)) { n += 1; day = addDays(day, -1); }
  return n;
}

/** Pages per day needed to finish by the target day, today included. */
const STEP = 10; // more pages at once are a jump, not reading
/** The reader shows another place: the book remembers it, and pages read for the first time count for the day. */
export function readOn(state, id, place, day, newId) {
  const b = state.books.find((x) => x.id === id);
  if (!b) return;
  if (place.pages) b.pages = place.pages;
  const page = place.page || 1, before = b.page || 0, step = page - before, far = b.far ?? before;
  if (step > 0 && step <= STEP && page > far) {
    const pages = Math.min(step, page - far), log = state.reading.find((r) => r.bookId === id && r.date === day);
    if (log) log.pages += pages; else state.reading.push({ id: newId, date: day, bookId: id, pages });
    b.far = page;
  }
  b.place = place;
  b.page = page;
}
export function pagesPerDay(book, today) {
  if (!book.target || book.status !== "lese") return null;
  const left = Math.max(0, (book.pages || 0) - (book.page || 0));
  return Math.ceil(left / Math.max(1, daysBetween(today, book.target) + 1));
}
