// Pure rules without any screen code, so they can be tested with node.
// Dates are local calendar days written as YYYY-MM-DD.

export const isoDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const utc = (day) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day, n) => new Date(utc(day) + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
export const monday = (day) => addDays(day, -((new Date(utc(day)).getUTCDay() + 6) % 7));

export const emptyState = () => ({
  settings: { language: "de", dailyCap: 120, practiceGoal: 20, newPerDay: 15 },
  deadlines: [], blocks: [], decks: [], cards: [], pieces: [], practice: [], books: [],
  reading: [], ideas: [], todos: [], shopping: [], events: [], calendarUrl: "", reviews: {}, newSeen: {}, timer: null,
});

/** Fill missing parts, so older files and imports always open. */
export function normalise(data) {
  const base = emptyState();
  if (!data || typeof data !== "object" || Array.isArray(data)) return base;
  const out = { ...base, ...data, settings: { ...base.settings, ...data.settings } };
  for (const key of Object.keys(base)) if (Array.isArray(base[key]) && !Array.isArray(out[key])) out[key] = [];
  return out;
}

// ---- Two writers: this window and an AI agent (or a second window) ----

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Combine two versions that both come from base. If both changed the same entry, mine wins. */
export function merge(base, mine, theirs) {
  const out = { ...theirs };
  for (const key of Object.keys(mine)) {
    if (same(base[key], mine[key])) continue;
    out[key] = mine[key];
    const lists = [base[key], mine[key], theirs[key]];
    if (!lists.every((l) => Array.isArray(l) && l.every((x) => x.id))) continue;
    const [was, own] = lists.map((l) => new Map(l.map((x) => [x.id, x])));
    const there = new Set(theirs[key].map((x) => x.id));
    out[key] = [
      ...theirs[key].filter((x) => own.has(x.id) || !was.has(x.id))
        .map((x) => (own.has(x.id) && !same(own.get(x.id), was.get(x.id)) ? own.get(x.id) : x)),
      ...mine[key].filter((x) => !there.has(x.id) && !same(x, was.get(x.id))),
    ];
  }
  return out;
}

// ---- Ideas ----

export const IDEA_PROMPTS = {
  de: `Hilf mir, aus dieser Idee einen Plan zu machen.

Idee: {idee}
Notiz: {notiz}
ID im Lernplaner: {id}

1. Lies mit dem Lernplaner-Werkzeug „uebersicht“, was ich schon vorhabe und wann ich Zeit habe.
2. Stell mir höchstens drei kurze Fragen, zum Beispiel zu Ziel, Zeit und Enddatum.
3. Zeig mir einen kurzen Plan: Ergebnis, Schritte mit Dauer, und ein erster Schritt unter 30 Minuten.
4. Wenn ich zustimme: Trag Deadlines, To-dos und Lerntermine ein und speichere den Plan mit „aendern“ bei der Idee.

Antworte auf Deutsch, kurz und einfach.`,
  en: `Help me turn this idea into a plan.

Idea: {idee}
Note: {notiz}
ID in the Lernplaner: {id}

1. Use the Lernplaner tool "uebersicht" to read what I already have planned and when I have time.
2. Ask me at most three short questions, for example about goal, time and end date.
3. Show me a short plan: result, steps with their duration, and a first step under 30 minutes.
4. If I agree: enter deadlines, to-dos and study sessions, and save the plan with the idea using "aendern".

Answer in English, short and simple.`,
  es: `Ayúdame a convertir esta idea en un plan.

Idea: {idee}
Nota: {notiz}
ID en Lernplaner: {id}

1. Con la herramienta de Lernplaner "uebersicht", lee lo que ya tengo previsto y cuándo tengo tiempo.
2. Hazme como máximo tres preguntas cortas, por ejemplo sobre objetivo, tiempo y fecha final.
3. Muéstrame un plan corto: resultado, pasos con duración y un primer paso de menos de 30 minutos.
4. Si estoy de acuerdo: anota entregas, tareas y sesiones, y guarda el plan en la idea con "aendern".

Responde en español, breve y sencillo.`,
};
const NOTE_WORDS = { de: ["keine", "steht im Lernplaner"], en: ["none", "see the Lernplaner"], es: ["ninguna", "está en Lernplaner"] };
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

/** A word counts as known once it is asked this rarely. */
export const KNOWN_DAYS = 21;

const plain = (s) => s.normalize("NFC").toLowerCase().replace(/[’`´]/g, "'").replace(/[.!?¡¿…„“”"«»]/g, "").replace(/\s+/g, " ").trim();
const bare = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/ß/g, "ss");
function typos(a, b) { // edit distance
  let row = [...b, ""].map((_, i) => i);
  for (const [i, x] of [...a].entries()) row = [...b].reduce((next, y, j) => [...next, Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (x !== y))], [i + 1]);
  return row.at(-1);
}
/** Compare a typed answer with the wanted one, which may list several, as in "car, auto (colloquial)". */
export function checkAnswer(typed, wanted) {
  const full = plain(wanted), noNote = plain(wanted.replace(/\([^)]*\)/g, " "));
  const options = [full, noNote, ...noNote.split(/[,;/]/).map((x) => x.trim())].filter(Boolean);
  const mine = plain(typed);
  if (!mine) return "wrong";
  if (options.includes(mine)) return "right";
  const near = (o) => bare(o) === bare(mine) || ([...o].length >= 6 && typos(bare(mine), bare(o)) === 1);
  return options.some(near) ? "almost" : "wrong";
}

/** Cards to study today: due ones first, then new ones up to the daily limit. */
export function studyQueue(state, today, deckId = null) {
  const mine = state.cards.filter((c) => !deckId || c.deckId === deckId);
  const due = mine.filter((c) => c.due && c.due <= today).sort((a, b) => a.due.localeCompare(b.due));
  const left = Math.max(0, state.settings.newPerDay - (state.newSeen[today] || 0));
  return [...due, ...mine.filter((c) => !c.due).slice(0, left)];
}

/** One card per line; the sides are split by a tab, a semicolon, " = " or " - ". */
export function parseCards(text) {
  const cards = [], bad = [];
  for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const sep = ["\t", ";", " = ", " - "].find((s) => line.includes(s));
    const at = sep ? line.indexOf(sep) : -1;
    const front = at > 0 ? line.slice(0, at).trim() : "";
    const back = at > 0 ? line.slice(at + sep.length).trim() : "";
    if (front && back) cards.push({ front, back });
    else bad.push(line);
  }
  return { cards, bad };
}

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
  const count = Math.max(1, daysBetween(today, deadline.due));
  const days = Array.from({ length: count }, (_, i) => addDays(today, i));
  const free = days.map((day) => Math.max(0, state.settings.dailyCap
    - state.blocks.filter((b) => b.date === day).reduce((s, b) => s + b.minutes, 0)));
  const share = days.map(() => 0);
  const take = (i, want) => {
    const got = Math.min(want, free[i] - share[i], rest);
    if (got > 0) { share[i] += got; rest -= got; }
  };
  days.forEach((_, i) => take(i, Math.max(30, Math.ceil(rest / (count - i) / 15) * 15)));
  days.forEach((_, i) => take(i, rest)); // use what is still free earlier on
  const blocks = days.map((date, i) => ({ date, minutes: share[i] })).filter((b) => b.minutes > 0);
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
