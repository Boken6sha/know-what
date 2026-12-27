// Pure rules without any screen code, so they can be tested with node.
// Dates are local calendar days written as YYYY-MM-DD.

export const VERSION = "0.7"; // also in store.py

export const isoDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const utc = (day) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day, n) => new Date(utc(day) + n * 86400000).toISOString().slice(0, 10);
const isDay = (x) => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(utc(x));
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
export const monday = (day) => addDays(day, -((new Date(utc(day)).getUTCDay() + 6) % 7));

export const emptyState = () => ({
  settings: { language: "de", dailyCap: 120, practiceGoal: 20, newPerDay: 15, studyMode: "karte", flame: "10" },
  deadlines: [], blocks: [], decks: [], cards: [], pieces: [], practice: [], books: [],
  reading: [], ideas: [], plans: [], todos: [], shopping: [], events: [], calendarUrl: "", scores: {}, reviews: {}, newSeen: {}, typing: [], typeKeys: {}, typeLessons: {}, game: {}, learned: {}, flameGoals: {}, timer: null,
});

const realDay = (x) => isDay(x) && addDays(x, 0) === x; // 30 February is none
export const FLAME_GOALS = [5, 10, 20]; // minutes a day, see flamme.mjs

/** Fill missing parts, so older files and imports always open. */
export function normalise(data) {
  const base = emptyState();
  if (!data || typeof data !== "object" || Array.isArray(data)) return base;
  const out = { ...base, ...data, settings: { ...base.settings, ...data.settings } };
  const object = (x) => x && typeof x === "object" && !Array.isArray(x);
  for (const key of Object.keys(base)) {
    if (Array.isArray(base[key])) out[key] = Array.isArray(out[key]) ? out[key].filter(object) : [];
    else if (object(base[key]) && !object(out[key])) out[key] = base[key];
  }
  // Entries a damaged backup may hold: what a page cannot be drawn without is filled in.
  const text = (x, key, standard = "") => { if (typeof x[key] !== "string") x[key] = standard; };
  for (const key of ["blocks", "practice", "reading", "events", "typing"]) for (const x of out[key]) if (!isDay(x.date)) x.date = isoDay();
  for (const key of ["deadlines", "blocks", "ideas", "plans", "todos", "shopping", "books", "pieces", "events"]) for (const x of out[key]) text(x, "title", "?");
  for (const key of ["deadlines", "blocks", "ideas", "plans", "todos", "shopping", "books", "pieces", "practice", "decks", "cards"]) for (const x of out[key]) x.id ||= crypto.randomUUID();
  for (const x of out.deadlines) if (!isDay(x.due)) x.due = isoDay();
  for (const x of out.todos) if (x.due && !isDay(x.due)) x.due = "";
  for (const x of out.books) if (x.target && !isDay(x.target)) x.target = "";
  for (const x of out.blocks) if (!Number.isFinite(x.minutes)) x.minutes = 0;
  for (const x of out.events) text(x, "time");
  for (const x of out.ideas) text(x, "note");
  for (const x of out.decks) text(x, "lang");
  for (const x of out.cards) {
    text(x, "front", "?"); text(x, "back", "?");
    for (const key of ["interval", "reps", "lapses"]) if (!Number.isFinite(x[key])) x[key] = 0;
    if (!Number.isFinite(x.ease)) x.ease = 2.5;
    if (!isDay(x.due)) x.due = null;
    if (x.front === "教授" && x.reading === "jiāoshòu") x.reading = "jiàoshòu"; // was wrong in the course up to 0.7
  }
  const whole = (x, max) => Math.min(max, Math.max(0, Math.round(Number(x) || 0)));
  out.game = Object.fromEntries(Object.entries(out.game).filter(([, x]) => object(x) && Number.isFinite(Number(x.stars ?? NaN))).map(([k, x]) => [k, { stars: whole(x.stars, 3), best: whole(x.best, 100), day: isDay(x.day) ? x.day : "" }]));
  // Days in the future stay: it may be the clock that is wrong now.
  const kept = (map, ok) => Object.fromEntries(Object.entries(map).filter(([k, n]) => ok(k, n)));
  out.learned = kept(out.learned, (k, n) => /^.{10}(~[\w-]{1,36})?$/.test(k) && realDay(k.slice(0, 10)) && Number.isFinite(n) && n >= 1);
  for (const k of Object.keys(out.learned)) out.learned[k] = Math.min(86400, Math.round(out.learned[k]));
  out.flameGoals = kept(out.flameGoals, (k, n) => realDay(k) && FLAME_GOALS.includes(n));
  if (!["", ...FLAME_GOALS.map(String)].includes(out.settings.flame)) out.settings.flame = base.settings.flame;
  for (const plan of out.plans) for (const key of ["notes", "links", "stickies"]) plan[key] = Array.isArray(plan[key]) ? plan[key].filter(object) : [];
  for (const plan of out.plans) {
    for (const x of plan.notes) { x.id ||= crypto.randomUUID(); text(x, "title"); text(x, "note"); }
    for (const x of plan.stickies) { x.id ||= crypto.randomUUID(); text(x, "text"); }
  }
  return out;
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
/** Compare a typed answer with the wanted one, which may list several, as in "car, auto (colloquial)". */
export function checkAnswer(typed, wanted) {
  const full = plain(wanted), noNote = plain(wide(wanted).replace(/\([^)]*\)/g, " "));
  if (!full) return typed.trim() === wanted.trim() ? "right" : "wrong"; // only signs, as in "…"
  const whole = plain(wide(wanted).replace(/[()]/g, "")); // (an)rufen, Lehrer(in)
  const options = [full, whole, ...whole.split(/[,;/、]/).map((x) => x.trim()), noNote || plain(wide(wanted).replace(/[()]/g, " ")), ...noNote.split(/[,;/、]/).map((x) => x.trim())].filter(Boolean);
  const mine = plain(typed);
  if (!mine) return "wrong";
  const spelled = (o) => o.replace(/[äöü]/g, (x) => ({ ä: "ae", ö: "oe", ü: "ue" })[x]);
  const fits = (x) => options.some((o) => o === x || spelled(o) === x || o === `to ${x}`);
  const several = mine.split(/[,;/、]/).map((x) => x.trim()).filter(Boolean); // some of the meanings, in any order
  if (fits(mine) || (several.length > 1 && several.every(fits))) return "right";
  const near = (o) => o.replace(/^(der|die|das|the|an?|el|la|los|las) /, "") === mine || bare(o) === bare(mine) || ([...o].length >= 6 && typos(bare(mine), bare(o)) === 1);
  return options.some(near) ? "almost" : "wrong";
}

const meanings = (text) => plain(wide(text).replace(/\([^)]*\)/g, " ")).split(/[,;/、]/).map((x) => x.trim()).filter(Boolean);
/** Pinyin as people type it: without tones and spaces, v for ü. */
const typedReading = (s) => bare(plain(s).replace(/ü/g, "v").normalize("NFD").replace(/u(\p{M}*)\u0308/gu, "v$1")).replace(/[\s'0-9]/g, "");
/** Asked for the foreign word: the word, its reading or another word of this language with the same meaning is right. */
export function checkWord(typed, card, cards = []) {
  const reads = (c) => c.reading && typedReading(typed) !== "" && typedReading(typed) === typedReading(c.reading);
  if (reads(card)) return "right";
  const direct = checkAnswer(typed, card.front);
  if (direct !== "wrong") return direct;
  const wanted = meanings(card.back);
  const twin = cards.some((c) => c.deckId === card.deckId && c.id !== card.id && (plain(c.front) === plain(typed) || reads(c)) && meanings(c.back).some((m) => wanted.includes(m)));
  return twin ? "right" : "wrong";
}

/** Only the reading was shown: words that sound the same (他, 她, 它) are all right. */
export function checkHeard(typed, card, cards = []) {
  const same = cards.filter((c) => c.deckId === card.deckId && c.reading === card.reading && c.id !== card.id);
  const results = [card, ...same].map((c) => checkAnswer(typed, c.back));
  return ["right", "almost"].find((r) => results.includes(r)) || "wrong";
}

// ---- Ready-made courses. A word is [word, reading, German, English]. ----

export const lessonWords = (course, n) => course.woerter.slice(course.lektionen[n].von, course.lektionen[n].bis);
/** Topics are [German, English, Spanish, places in the word list]. */
export const topicWords = (course, n) => course.themen[n][3].map((i) => course.woerter[i]);
/** The words that are not among the learner's cards yet, as new cards. */
export function newCards(course, words, cards, deckId, lang) {
  const known = new Set(cards.filter((c) => c.deckId === deckId).map((c) => c.front));
  const topic = new Map(course.themen.flatMap(([de, en, es, list]) => list.map((i) => [course.woerter[i][0], { de, en, es }[lang]])));
  return words.filter(([w]) => !known.has(w))
    .map(([w, reading, de, en]) => ({ deckId, ...newCard(w, lang === "de" ? de : en), reading, group: topic.get(w) || "" }));
}
/** "neu", "dabei" (at least one word started) or "sitzt" (every word known for weeks) */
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
    if ("不一的了是有个子么们".includes(char)) continue;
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
  const have = new Map(list.filter((c) => c.deckId === deckId).map((c) => [c.front, c]));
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
export function pagesPerDay(book, today) {
  if (!book.target || book.status !== "lese") return null;
  const left = Math.max(0, (book.pages || 0) - (book.page || 0));
  return Math.ceil(left / Math.max(1, daysBetween(today, book.target) + 1));
}
