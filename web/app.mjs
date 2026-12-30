import * as L from "./logic.mjs";
import { exportIcs, importIcs } from "./ics.mjs";
import { lanes, leaveLanes, writeTodo } from "./zettel.mjs";
import { board, boardBusy, boardHeld, boardWriting, leaveBoard, startWriting, thumbnail, whileRedrawing } from "./board.mjs";
import { side, LOOKS } from "./side.mjs";
import { btn, h, icon, iconBtn, svg, tile } from "./dom.mjs";
import { figure } from "./figur.mjs";
import { flag } from "./flags.mjs";
import { reader } from "./reader.mjs";
import { glass } from "./glass.mjs";
import * as T from "./typing.mjs";
import { practice } from "./tippen.mjs";
import { mapPage } from "./abenteuer.mjs";
import { setSound } from "./klang.mjs";
import * as F from "./flamme.mjs";
import { bigYear, tally, throwPaper } from "./plakat.mjs";
import { dress } from "./welten.mjs";
import { radio, soundRows } from "./radio.mjs";
import { told } from "./spiel.mjs";
import { openSport, sportName, sportPage, todayPanel } from "./sport.mjs";
import { notesPage } from "./notizen.mjs";
import { sportOn } from "./training.mjs";
import { appOf, dragging, openSession, sportGoals, startSession, weekGoals, weekPad } from "./planer.mjs";
import { tidy } from "./ziele.mjs";
import { LANGUAGES, language, locale, setLanguage, tr } from "./i18n.mjs";

const $ = (id) => document.getElementById(id);
const LANGS = ["en-GB", "es-ES", "fr-FR", "it-IT", "pt-PT", "de-DE", "nl-NL", "sv-SE", "pl-PL", "tr-TR", "ru-RU", "uk-UA", "el-GR", "ar-SA", "zh-CN", "ja-JP", "ko-KR", "hi-IN", "vi-VN", "th-TH", "id-ID", "fa-IR", "he-IL", "da-DK", "nb-NO", "fi-FI", "cs-CZ", "hu-HU", "ro-RO", "hr-HR"];
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const PIECE = [["neu", "Neu"], ["uebe", "Übe ich"], ["kann", "Kann ich"]];
const BOOK = [["lese", "Lese ich"], ["will", "Will ich lesen"], ["fertig", "Gelesen"]];

let state = L.emptyState();
let rev = 0;
let synced = ""; // the data as last read from or written to the file
let view = "heute";
let week = L.monday(L.isoDay());
let moving = false; // an app is being dragged to another place
let study = null;
const today = () => L.isoDay();
const uid = () => crypto.randomUUID();
const byId = (list, id) => list.find((x) => x.id === id);
const label = (options, value) => tr(options.find(([v]) => v === value)?.[1] ?? value);
const choices = (options) => options.map(([v, text]) => [v, tr(text)]);
const sum = (list, key) => list.reduce((s, x) => s + (x[key] || 0), 0);

const editBtn = (name, onclick) => iconBtn("pen", tr("{name} bearbeiten", { name }), onclick);
/** A whole area without entries yet. */
const empty = (name, text) => h("div", { class: "empty" }, tile(name), h("p", null, text));
/** Nested progress rings, outermost first: [area, part, whole]. */
function rings(list) {
  return svg("svg", { class: "rings", viewBox: "0 0 120 120", "aria-hidden": "true" }, ...list.flatMap(([name, part, whole], i) => {
    const share = whole ? Math.min(1, part / whole) : 0;
    const circle = { cx: 60, cy: 60, r: 52 - i * 15, pathLength: 100 };
    return [svg("circle", { ...circle, class: `track c-${name}` }),
      ...(share ? [svg("circle", { ...circle, class: `c-${name}`, "stroke-dasharray": `${share * 100} 200` })] : [])];
  }));
}
/** Asks before something is deleted or replaced. */
function ask(title, text, action, onYes, cls = "main danger") {
  const dlg = $("ask");
  dlg.replaceChildren(h("h2", { id: "ask-title" }, title), h("p", { class: "soft" }, text),
    h("div", { class: "foot" }, btn(tr("Abbrechen"), () => dlg.close()), btn(action, () => { dlg.close(); onYes(); }, cls)));
  dlg.showModal();
}
const panel = (title, ...kids) => h("section", { class: "panel" }, title && h("h2", null, title), ...kids);
const head = (title, ...acts) => h("div", { class: "head" }, h("h1", null, title), ...acts);
const hint = (text) => h("p", { class: "soft" }, text);
/** Words by their last answer: green right, red wrong, the grey rest is not answered yet. */
function scoreBar({ right, wrong }, whole) {
  const text = tr("{a} richtig, {b} falsch, {c} offen", { a: right, b: wrong, c: Math.max(0, whole - right - wrong) });
  const part = (n, cls) => { const i = h("i", { class: cls }); i.style.width = `${(n / Math.max(1, whole)) * 100}%`; return i; };
  return h("div", { class: "bar score", role: "img", "aria-label": text, title: text }, part(right, "right"), part(wrong, "wrong"));
}
function bar(part, whole) {
  const fill = h("i");
  fill.style.width = `${Math.min(100, whole ? (100 * part) / whole : 0)}%`;
  return h("div", { class: "bar" }, fill);
}

const FIRST_DAY = "2000-01-01", LAST_DAY = "2199-12-31"; // without them date fields take the years 26 and 202700
function fmt(day, opts) {
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? String(day) : new Intl.DateTimeFormat(locale(), { timeZone: "UTC", ...opts }).format(date);
}
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const shortDay = (day) => fmt(day, { weekday: "short", day: "numeric", month: "short" });
const time = (min) => [min >= 60 && tr("{n} Std.", { n: Math.floor(min / 60) }), (min % 60 || !min) && tr("{n} Min.", { n: min % 60 })].filter(Boolean).join(" ");
const short = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}\u00a0h`;
const many = (n, one, more) => `${n} ${tr(n === 1 ? one : more)}`;
function dueText(due) {
  const n = L.daysBetween(today(), due);
  if (n < 0) return tr("{days} überfällig", { days: many(-n, "Tag", "Tage") });
  return n === 0 ? tr("heute fällig") : n === 1 ? tr("morgen fällig") : tr("noch {n} Tage", { n });
}

let toastTimer;
/** action: [text, what happens], for example to undo. */
function toast(text, action) {
  $("toast").replaceChildren(text, ...(action ? [btn(action[0], () => { $("toast").replaceChildren(); action[1](); })] : []));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").replaceChildren(); }, action ? 12000 : 5000);
}

// ---- Saving ----
let dirty = false, busy = false;
async function load() {
  const res = await fetch("api/data");
  const body = await res.json();
  if (!res.ok) throw new Error(body.error);
  if (!body.data && rev) { // the file is gone: this window still has everything
    rev = body.rev;
    synced = JSON.stringify(L.emptyState());
    dirty = true;
    return;
  }
  rev = body.rev;
  const mine = state, was = synced;
  state = L.normalise(body.data);
  synced = JSON.stringify(state);
  if (dirty && was) state = L.merge(JSON.parse(was), mine, state); // something was entered while this was loading
}
async function flush() {
  if (busy) return;
  busy = true;
  while (dirty) {
    dirty = false;
    try {
      const sent = JSON.stringify(state);
      const res = await fetch("api/data", { method: "POST", body: `{"rev":${rev},"data":${sent}}` });
      if (res.status === 409 && boardHeld()) { // sort it out when the learner has finished the step
        dirty = true;
        setTimeout(flush, 500);
        break;
      } else if (res.status === 409) { // an agent or another window saved first: keep both changes
        const base = JSON.parse(synced), mine = state;
        await load();
        state = L.merge(base, mine, state);
        dirty = true;
        render();
      } else if (!res.ok) throw new Error((await res.json()).error);
      else {
        rev = (await res.json()).rev;
        synced = sent;
      }
    } catch {
      dirty = true;
      toast(tr("Speichern hat nicht geklappt. Lass das Fenster offen, ich versuche es weiter."), [tr("Sicherung speichern"), exportData]);
      setTimeout(flush, 5000);
      break;
    }
  }
  busy = false;
}
// ---- The flame: time spent learning languages, day by day (flamme.mjs) ----
const watch = F.stopwatch(), windowId = uid().slice(0, 8), others = new BroadcastChannel("know-what-flame");
others.onmessage = () => watch.elsewhere();
const withFlame = () => state.settings.flame !== "";
let goalJustReached = false, learnedTimer;
/** An answer was given: the time since the one before counts for today. */
function answered(cap) {
  const seconds = watch.take(cap), t = today(), key = `${t}~${windowId}`;
  others.postMessage(0);
  if (!seconds || !withFlame()) return;
  const before = F.isReached(state.learned, state.flameGoals, t);
  state.learned[key] = (state.learned[key] || 0) + seconds;
  if (!before && F.isReached(state.learned, state.flameGoals, t)) goalJustReached = true;
  dirty = true;
  learnedTimer ||= setTimeout(() => { learnedTimer = null; flush(); }, 1000);
}
/** Say that the goal is reached, but not over a running level or a text being typed. */
function showGoal(now) {
  if (!goalJustReached || (!now && ($("game") || $("typing")))) return;
  goalJustReached = false;
  if (withFlame()) F.celebrate(state, today());
}
const flameRow = () => withFlame() && F.flamePanel(state, today(), { round: shortRound, about: () => F.aboutFlame(state, today(), $("dialog"), () => settings("sprachen")) });
/** One tap: a handful of what is due, or else new words. */
function shortRound() {
  const queue = () => L.studyQueue(state, today()).slice(0, L.BATCH);
  if (queue().length) begin(queue(), () => queue().length > 0, shortRound); else learnLanguage();
}

function commit() { dirty = true; tidy(state, today()); try { render(); } finally { flush(); } }
/** Show what an agent has entered, but never while the user is typing. */
async function refresh() {
  const idle = () => !study && !moving && !openBook && !shelf && !$("typing") && !$("game") && !boardBusy() && !dirty && !busy && !document.querySelector("dialog[open]") && !$("quick")?.value && !$("quick2")?.value && !document.activeElement?.matches("main input[type=number], #memo, #memo-title");
  if (!idle()) return;
  try {
    const res = await fetch("api/rev");
    if (!res.ok || (await res.json()).rev === rev || !idle()) return;
    busy = true;
    try { await load(); } finally { busy = false; }
    const typing = document.activeElement === $("quick");
    render();
    if (typing) $("quick")?.focus();
    flush();
  } catch { /* the next try is in a few seconds */ }
}
setInterval(refresh, 3000);

// ---- Forms ----
/** fields: {key, label, type, options, required, min, max}. onSave gets the typed values. */
function fileBtn(text, accept, onfile, cls) {
  return btn(text, () => h("input", { type: "file", accept, onchange: (e) => onfile(e.target.files[0]) }).click(), cls);
}
/** Say at the field what is wrong with it, until it is changed. */
function complain(el, text) {
  el.setCustomValidity(text);
  el.addEventListener("input", () => el.setCustomValidity(""), { once: true });
  el.reportValidity();
}
function form(title, fields, values, onSave, onDelete, action = tr("Speichern")) {
  const dlg = $("dialog");
  const inputs = {};
  const body = fields.map((f) => {
    const common = { name: f.key, required: f.required, min: f.min ?? (f.type === "date" ? FIRST_DAY : undefined), max: f.max ?? (f.type === "date" ? LAST_DAY : undefined), step: f.step, placeholder: f.placeholder };
    const value = values[f.key] ?? "";
    let el;
    if (f.options) {
      el = h("select", common, f.options.map(([v, t]) => h("option", { value: v }, t)));
      el.value = value;
      if (el.selectedIndex < 0) el.selectedIndex = 0;
    } else if (f.type === "textarea") el = h("textarea", { ...common, rows: f.rows || 3, value });
    else el = h("input", { ...common, type: f.type || "text", value });
    inputs[f.key] = el;
    const side = f.options || ["number", "date", "time"].includes(f.type);
    return h("label", { class: side ? "side" : null }, h("span", null, f.label), el);
  });
  const submit = (e) => {
    e.preventDefault();
    const out = {};
    for (const f of fields) {
      const raw = inputs[f.key].value.trim();
      if (f.required && !raw) { complain(inputs[f.key], tr("Bitte „{name}“ ausfüllen.", { name: f.label })); return; }
      const wrong = f.check?.(raw);
      if (wrong) { complain(inputs[f.key], wrong); return; }
      out[f.key] = f.type === "number" ? (raw === "" ? 0 : Number(raw)) : raw;
    }
    dlg.close();
    onSave(out);
  };
  dlg.replaceChildren(h("form", { onsubmit: submit }, h("h2", { id: "dialog-title" }, title), h("div", { class: "fields" }, body),
    h("div", { class: "foot" },
      onDelete && btn(tr("Löschen"), () => onDelete(() => dlg.close()), "danger"),
      h("span"), btn(tr("Abbrechen"), () => dlg.close()), h("button", { class: "main" }, action))));
  dlg.showModal();
}
const NAMES = () => ({ plans: [tr("Plan"), tr("Pläne"), "planung"], ideas: [tr("Idee"), tr("Ideen"), "ideen"], deadlines: [tr("Deadline"), tr("Deadlines"), "deadlines"], blocks: [tr("Termin im Wochenplan"), tr("Termine im Wochenplan"), "plan"], todos: [tr("To-do"), tr("To-dos"), "todos"],
  cards: [tr("Wort"), tr("Wörter"), "sprachen"], reading: [tr("Leseeintrag"), tr("Leseeinträge"), "buecher"], practice: [tr("Übungseintrag"), tr("Übungseinträge"), "instrument"], notes: [tr("Schritt"), tr("Schritte"), "planung"] });
/** Ask, then delete entries of a list and what hangs on them. The tick decides what goes, and all of it can come back.
    off: lists that are only offered. done() runs after a yes, before the page is drawn. */
function remove(list, items, done, off = {}) {
  const dlg = $("ask"), name = items.length === 1 && (items[0].title || items[0].front || (list === "memos" && (L.memoTitle(items[0]) || tr("Neue Notiz"))) || (list === "workouts" && sportName(items[0])) || (list === "decks" ? deckName(items[0]) : ""));
  const parts = [...Object.entries(L.linked(state, list, items)).map(([key, found]) => ({ key, found, on: true })), ...Object.entries(off).filter(([, found]) => found.length).map(([key, found]) => ({ key, found, on: false }))];
  const boxes = parts.map(({ key, found, on }) => {
    const [one, more, tileName] = NAMES()[key], titles = found.map((x) => x.title || x.front).filter(Boolean);
    return h("label", { class: "also" }, h("input", { type: "checkbox", checked: on, disabled: key === "cards" }), tile(tileName),
      h("span", null, h("b", null, `${found.length} ${found.length === 1 ? one : more}`), titles.length > 0 && h("small", null, titles.slice(0, 3).join(" · ") + (titles.length > 3 ? " …" : ""))));
  });
  const stars = list === "decks" ? Object.entries(state.game).filter(([key]) => items.some((d) => key.startsWith(`${d.course || d.id}:`))) : [];
  const yes = () => {
    dlg.close();
    const gone = [[list, items], ...parts.filter((_, i) => boxes[i].querySelector("input").checked).map(({ key, found }) => [key, found])];
    const back = JSON.parse(JSON.stringify(gone.filter(([key]) => key !== "notes")));
    const wall = list === "notes" && state.plans.find((p) => p.notes.some((n) => n.id === items[0].id)), before = wall && JSON.parse(JSON.stringify({ notes: wall.notes, links: wall.links }));
    done?.();
    for (const [key] of stars) delete state.game[key];
    for (const [key, found] of gone) if (key !== "notes") { const ids = new Set(found.map((x) => x.id ?? x)); state[key] = state[key].filter((x) => !ids.has(x.id ?? x)); }
    commit();
    toast(name ? tr("„{name}“ gelöscht.", { name: name.length > 40 ? `${name.slice(0, 40)} …` : name }) : tr("Gelöscht."), back.length || wall ? [tr("Rückgängig"), () => {
      const plan = wall && byId(state.plans, wall.id);
      if (plan) {
        const there = new Set(plan.notes.map((n) => n.id)), added = plan.links.filter((l) => ![l.from, l.to].every((x) => before.notes.some((n) => n.id === x)));
        plan.notes.push(...before.notes.filter((n) => !there.has(n.id) && items.some((x) => x.id === n.id)));
        const all = new Set(plan.notes.map((n) => n.id));
        plan.links = [...before.links.filter((l) => all.has(l.from) && all.has(l.to)), ...added];
      }
      state.game = { ...Object.fromEntries(stars), ...state.game };
      for (const [key, found] of back) { const there = new Set(state[key].map((x) => x.id).filter(Boolean)); state[key].push(...found.filter((x) => !there.has(x.id))); }
      commit();
    }] : null);
  };
  const sure = parts.some((p) => p.on);
  dlg.replaceChildren(h("h2", { id: "ask-title" }, name ? tr("„{name}“ wirklich löschen?", { name }) : tr("{n} Einträge wirklich löschen?", { n: items.length })),
    ...(parts.length ? [h("p", { class: "soft" }, sure ? tr("Das hängt daran und wird mit gelöscht. Nimm das Häkchen weg, wenn etwas bleiben soll.") : tr("Soll das auch weg?")), h("div", { class: "alsos" }, boxes)] : []),
    ...(stars.length ? [h("p", { class: "soft" }, tr("Deine Sterne im Spiel gehen auch mit."))] : []),
    h("div", { class: "foot" }, btn(tr("Abbrechen"), () => dlg.close()), btn(tr("Löschen"), yes, "main danger")));
  dlg.showModal();
}
/** A small menu at a button: [icon, text, what happens, class]. */
function menu(anchor, rows) {
  document.querySelector(".menu")?.remove();
  const el = h("div", { class: "menu", popover: "auto", role: "menu" }, rows.map(([name, text, onpick, cls]) => btn([icon(name), text], () => { el.hidePopover(); onpick(); }, cls, { role: "menuitem" })));
  el.addEventListener("toggle", (e) => { if (e.newState === "closed") el.remove(); });
  el.addEventListener("keydown", (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = [...el.children];
    if (step) { e.preventDefault(); all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus(); }
  });
  document.body.append(el);
  el.showPopover();
  const at = anchor.getBoundingClientRect(), below = at.bottom + 6 + el.offsetHeight < innerHeight;
  el.style.left = `${Math.max(8, Math.min(at.right - el.offsetWidth, innerWidth - el.offsetWidth - 8))}px`;
  el.style.top = `${below ? at.bottom + 6 : Math.max(8, at.top - 6 - el.offsetHeight)}px`;
  el.firstElementChild.focus();
}
/** A window with one thing to pick: [name, line below it, what happens]. */
function choose(title, rows) {
  const dlg = $("dialog");
  dlg.replaceChildren(h("h2", { id: "dialog-title" }, title),
    h("div", { class: `choices ${rows.length > 6 ? "many" : ""}` }, rows.filter(Boolean).map(([name, below, onpick]) => btn([h("span", { class: "grow" }, h("b", null, name), below && h("small", null, below)), icon("right")], () => { dlg.close(); onpick(); }))),
    h("div", { class: "foot" }, h("span"), btn(tr("Abbrechen"), () => dlg.close())));
  dlg.showModal();
  dlg.scrollTop = 0;
}
/** Add to or change an entry in one of the lists. */
function edit(list, item, title, fields, defaults, off) {
  const was = { ...item };
  form(title, fields, item || defaults, (typed) => {
    // Only what was changed here, so a change from another window stays.
    const v = item ? Object.fromEntries(Object.entries(typed).filter(([key, x]) => String(was[key] ?? "") !== String(x))) : typed;
    const { page, pages } = { ...item, ...v };
    if (pages && page > pages) v.page = pages;
    if (item) {
      const now = byId(state[list], item.id) || item;
      if (list === "blocks" && "minutes" in v) delete now.auto; // set by hand, so the weekly goal leaves it alone
      if (list === "deadlines" && "title" in v) for (const b of state.blocks) if (b.deadlineId === now.id && b.title === now.title) b.title = v.title;
      if ("planId" in v && v.planId !== (now.planId || "")) { delete now.stepId; now.ideaId = byId(state.plans, v.planId)?.ideaId || ""; }
      if (list === "books" && "page" in v && now.place) { const { direction, vertical, spread, shift, fit } = now.place; now.place = { direction, vertical, spread, shift, fit, page: v.page }; } // the reader opens at the page typed here
      Object.assign(now, v);
    } else state[list].push({ id: uid(), ...defaults, ...v });
    commit();
    if (list === "blocks" && L.inWork(state.settings, { ...item, ...v })) toast(tr("Achtung, das liegt in deiner Arbeitszeit ({a} bis {b}).", { a: L.WORK[0], b: L.WORK[1] }));
  }, item && ((close) => remove(list, [item], close, off?.())));
}
/** The plan an entry belongs to, to choose and to open. */
const planField = () => (state.plans.length ? [{ key: "planId", label: tr("Plan"), options: [["", tr("Kein Plan")], ...state.plans.map((p) => [p.id, p.title])] }] : []);
function planChip(x) {
  const plan = byId(state.plans, x.planId) || (x.ideaId && state.plans.find((p) => p.ideaId === x.ideaId));
  return plan && btn([icon("planung"), h("span", null, plan.title)], () => showPlan(plan), "chip", { title: tr("Plan öffnen") });
}

const editDeadline = (d) => edit("deadlines", d, d ? tr("Deadline bearbeiten") : tr("Neue Deadline"), [
  { key: "title", label: tr("Was ist fällig?"), required: true },
  { key: "area", label: tr("Fach oder Bereich") },
  { key: "due", label: tr("Fällig am"), type: "date", required: true },
  { key: "effort", label: tr("Geschätzter Aufwand in Stunden"), type: "number", min: 0, max: 1000, step: 0.5 },
  ...planField(),
  { key: "note", label: tr("Notiz"), type: "textarea" },
], { title: "", area: "", due: L.addDays(today(), 7), effort: 0, note: "", done: null });

const editBlock = (b, date, more) => edit("blocks", b, b ? tr("Termin bearbeiten") : tr("Neuer Termin"), [
  { key: "title", label: tr("Was machst du?"), required: true },
  { key: "date", label: tr("Datum"), type: "date", required: true },
  { key: "time", label: tr("Uhrzeit (optional)"), type: "time" },
  { key: "minutes", label: tr("Dauer in Minuten"), type: "number", min: 5, max: 720, required: true },
  { key: "deadlineId", label: tr("Gehört zu"), options: [["", tr("Keiner Deadline")],
    ...state.deadlines.filter((d) => !d.done || d.id === b?.deadlineId).map((d) => [d.id, d.title])] },
  ...planField(),
], { title: "", date: date || today(), time: "", minutes: 45, deadlineId: "", done: false, ...more }, () => ({ blocks: L.series(state, b) }));

// A language is a "deck" and a word a "card" in the data, so older files still open.
function langName(code) {
  if (!code) return tr("Andere Sprache");
  try { return capital(new Intl.DisplayNames([locale()], { type: "language" }).of(code.split("-")[0])); } catch { return code; } // no such code
}
const deckName = (d) => d.name || langName(d.lang);
const editDeck = (d) => edit("decks", d, d ? tr("Sprache bearbeiten") : tr("Neue Sprache"), [
  { key: "lang", label: tr("Sprache"), options: [...LANGS.map((c) => [c, langName(c)]), ["", tr("Andere Sprache")]] },
  { key: "level", label: tr("Niveau"), options: [["", tr("Keine Angabe")], ...LEVELS.map((x) => [x, x])] },
  { key: "mode", label: tr("Abfragen"), options: [["mix", tr("Gemischt")], ["vor", tr("Fremdwort zeigen")], ["rueck", tr("Bedeutung zeigen")]] },
  { key: "name", label: tr("Eigener Name (optional)") },
], { name: "", lang: "en-GB", level: "", mode: "mix" });

const editCard = (c, deckId) => edit("cards", c, c ? tr("Wort bearbeiten") : tr("Neues Wort"), [
  { key: "front", label: tr("Wort oder Satz"), required: true },
  { key: "back", label: tr("Bedeutung (mehrere mit Komma trennen)"), required: true },
  { key: "reading", label: tr("Aussprache (optional)") },
  { key: "group", label: tr("Thema (optional)") },
  { key: "example", label: tr("Beispielsatz (optional)") },
  { key: "exampleBack", label: tr("Bedeutung des Beispiels (optional)") },
], { ...L.newCard("", ""), reading: "", group: typeof openTopic === "string" ? openTopic : "", example: "", exampleBack: "", deckId });

const base = (code) => code.toLowerCase().split("-")[0];
async function readText(file) { // Excel often saves in the old Windows encoding
  const bytes = await file.arrayBuffer(), [a, b] = new Uint8Array(bytes);
  if ((a === 0xff && b === 0xfe) || (a === 0xfe && b === 0xff)) return new TextDecoder(a === 0xff ? "utf-16le" : "utf-16be").decode(bytes); // Excel's "Unicode text"
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}
function importCards(deck) {
  const have = new Set(state.decks.map((d) => base(d.lang || "")));
  const options = [...state.decks.map((d) => [d.id, deckName(d)]), ...LANGS.filter((c) => !have.has(base(c))).map((c) => [`new:${c}`, tr("{name} (neu)", { name: langName(c) })]), ["new:", tr("Andere Sprache")]];
  form(tr("Wörter importieren"), [
    { key: "target", label: tr("Sprache"), options },
    { key: "text", label: tr("Liste einfügen oder Datei wählen"), type: "textarea", rows: 7, required: true, check: (text) => !L.parseCards(text).cards.length && tr("Keine Wörter erkannt. Jede Zeile braucht ein Wort und eine Bedeutung."), placeholder: tr("hola; hallo; ; Begrüßung\nel pan; das Brot; ; Essen") },
  ], { target: deck?.id }, ({ target, text }) => {
    const { cards, bad } = L.parseCards(text);
    let id = target;
    if (target.startsWith("new:")) { id = uid(); state.decks.push({ id, name: "", lang: target.slice(4), level: "", mode: "mix" }); }
    const fresh = L.addCards(state.cards, cards, id);
    state.cards.push(...fresh.map((c) => ({ id: uid(), ...c })));
    openPage(() => { view = "sprachen"; openDeck = id; openCourse = openLesson = openTopic = null; });
    commit();
    const old = cards.length - fresh.length;
    toast([tr("{x} hinzugefügt", { x: many(fresh.length, "Wort", "Wörter") }), old && tr("{n} schon vorhanden", { n: old }),
      bad.length && tr("{x} nicht erkannt: „{line}“", { x: many(bad.length, "Zeile", "Zeilen"), line: bad[0].slice(0, 40) })].filter(Boolean).join(", "));
  }, null, tr("Importieren"));
  const dlg = $("dialog"), area = dlg.querySelector("textarea"), target = dlg.querySelector("select");
  const found = h("p", { class: "soft found", role: "status" });
  const look = () => {
    const { cards, bad, language: code } = L.parseCards(area.value);
    const mine = code && [...target.options].find((o) => base(o.value.startsWith("new:") ? o.value.slice(4) : byId(state.decks, o.value)?.lang || "") === base(code));
    if (code && !mine) target.append(h("option", { value: `new:${code}` }, tr("{name} (neu)", { name: langName(code) })));
    if (code && !deck) target.value = mine ? mine.value : `new:${code}`;
    const topics = [...L.byGroup(cards).keys()].filter(Boolean).length;
    found.textContent = !area.value.trim() ? "" : [many(cards.length, "Wort", "Wörter"), topics && many(topics, "Thema", "Themen"),
      bad.length && tr("{x} nicht erkannt: „{line}“", { x: many(bad.length, "Zeile", "Zeilen"), line: bad[0].slice(0, 40) })].filter(Boolean).join(" · ");
  };
  area.addEventListener("input", look);
  dlg.querySelector(".fields").before(h("p", { class: "soft lead" }, tr("Ein Wort pro Zeile, die Spalten durch Semikolon getrennt:")),
    h("p", { class: "format" }, h("b", null, tr("Wort")), "; ", h("b", null, tr("Bedeutung")), `; ${tr("Aussprache")}; ${tr("Thema")}; ${tr("Beispiel")}; ${tr("Bedeutung des Beispiels")}`),
    h("p", { class: "soft lead" }, tr("Nur Wort und Bedeutung sind nötig. Aus Excel kannst du die Spalten direkt kopieren.")));
  dlg.querySelector(".foot").before(found, h("div", { class: "line" }, fileBtn(tr("Datei wählen"), ".csv,.tsv,.txt", async (file) => { area.value = await readText(file); look(); }),
    btn(tr("Vorlage speichern"), () => download("know-what-vorlage.csv", `\uFEFF${L.COLUMNS.join(";")}\n${tr("hola;hallo;;Begrüßung;¡Hola, Ana!;Hallo, Ana!")}\n`, "text/csv"))));
}

// ---- A new language: an AI builds the word list, the file comes back through the import ----
const GOALS = () => [["everyday talk", tr("Alltag und Gespräche")], ["travel", tr("Reisen")], ["school and university", tr("Schule und Studium")], ["work", tr("Arbeit")]];
const english = (code) => new Intl.DisplayNames(["en"], { type: "language" }).of(code);
const addLanguage = () => choose(tr("Sprache hinzufügen"), [
  [tr("Grundwortschatz mit KI erstellen"), tr("Fertiger Prompt: Texte auszählen, statistisch prüfen, nach Themen sortieren"), askPrompt],
  [tr("Wörter importieren"), tr("Aus einer Datei oder einer kopierten Liste"), () => importCards()],
  [tr("Leer anfangen"), tr("Du trägst die Wörter selbst ein"), () => editDeck()],
]);
function askPrompt() {
  form(tr("Grundwortschatz mit KI erstellen"), [
    { key: "code", label: tr("Sprache"), options: LANGS.map((c) => [c, langName(c)]).sort((a, b) => a[1].localeCompare(b[1])) },
    { key: "size", label: tr("Wie viele Wörter?"), options: ["300", "500", "1000", "1500"].map((n) => [n, n]) },
    { key: "goal", label: tr("Wofür?"), options: GOALS() },
  ], { code: "ja-JP", size: "1000", goal: "everyday talk" }, async ({ code, size, goal }) => {
    const values = { language: english(code), code, meanings: english(language()), size, goal };
    const res = await fetch("prompt-sprache.md").catch(() => null);
    if (!res?.ok) { toast(tr("Der Prompt lässt sich nicht öffnen.")); return; }
    showPrompt(L.fillPrompt(await res.text(), values), `Read the file {ordner}\\prompt-sprache.md and follow it step by step. Its placeholders: ${Object.entries(values).map(([k, v]) => `{${k}} = ${v}`).join(", ")}.`, langName(code));
  }, null, tr("Prompt anzeigen"));
}
function showPrompt(text, link, name) {
  const dlg = $("dialog");
  dlg.replaceChildren(h("h2", { id: "dialog-title" }, tr("Prompt für {name}", { name })),
    h("p", { class: "soft lead" }, tr("Der Prompt ist auf Englisch, die KI antwortet in deiner Sprache. Sie braucht Internet und muss Programme ausführen können, zum Beispiel Claude Code. Am Ende bekommst du eine Datei, die du hier importierst.")),
    h("textarea", { class: "prompt", rows: 14, readonly: true, "aria-label": tr("Prompt"), value: text }),
    h("div", { class: "foot" }, btn(tr("Schließen"), () => dlg.close()), h("span"),
      btn(tr("Kopieren"), () => navigator.clipboard.writeText(text).then(() => toast(tr("Prompt kopiert.")), () => { dlg.querySelector("textarea").select(); toast(tr("Kopieren ging nicht. Der Text ist markiert, drück Strg+C.")); })),
      btn(tr("In Claude öffnen"), () => openClaude(link), "main")));
  dlg.showModal();
  dlg.querySelector("textarea").setSelectionRange(0, 0);
  dlg.querySelector("textarea").scrollTop = dlg.scrollTop = 0;
}

const editPiece = (p) => edit("pieces", p, p ? tr("Stück bearbeiten") : tr("Neues Stück"), [
  { key: "title", label: tr("Stück oder Übung"), required: true },
  { key: "instrument", label: tr("Instrument") },
  { key: "status", label: tr("Stand"), options: choices(PIECE) },
  { key: "bpm", label: tr("Aktuelles Tempo (BPM)"), type: "number", min: 0, max: 300 },
  { key: "target", label: tr("Zieltempo (BPM)"), type: "number", min: 0, max: 300 },
  { key: "note", label: tr("Woran arbeitest du?"), type: "textarea" },
], { title: "", instrument: state.pieces.at(-1)?.instrument || "", status: "neu", bpm: 0, target: 0, note: "" });

const editBook = (b, title = "") => edit("books", b, b ? tr("Buch bearbeiten") : tr("Neues Buch"), [
  { key: "title", label: tr("Titel"), required: true },
  { key: "author", label: tr("Autor oder Autorin") },
  { key: "status", label: tr("Stand"), options: choices(BOOK) },
  { key: "pages", label: tr("Seiten insgesamt"), type: "number", min: 0, max: 20000 },
  { key: "page", label: tr("Aktuelle Seite"), type: "number", min: 0, max: 20000 },
  { key: "target", label: tr("Fertig bis (optional)"), type: "date" },
  { key: "rating", label: tr("Bewertung"), options: [["", tr("Keine")], ...[1, 2, 3, 4, 5].map((n) => [String(n), tr("{a} von {b}", { a: n, b: 5 })])] },
  { key: "note", label: tr("Notizen"), type: "textarea" },
], { title, author: "", status: "lese", pages: 0, page: 0, target: "", rating: "", note: "" });

// ---- Views ----
const views = {
  heute: ["Heute", viewToday],
  deadlines: ["Deadlines", viewDeadlines],
  todos: ["To-dos", viewTodos],
  plan: ["Wochenplan", viewWeek],
  ideen: ["Ideen", viewIdeas],
  planung: ["Planung", viewPlanning],
  notizen: ["Notizen", () => notesPage(notesApp)],
  sprachen: ["Sprachen", viewLanguages],
  tippen: ["Tippen", viewTyping],
  instrument: ["Instrument", viewPractice],
  buecher: ["Bücher", viewBooks],
  einkauf: ["Einkaufsliste", viewShopping],
  sport: ["Sport", () => sportPage(sportApp)],
  vorsaetze: ["Neujahrsvorsätze", viewResolutions],
  apps: ["Apps", viewApps],
};
const APPS = Object.keys(views).filter((key) => key !== "apps");
const inBar = () => L.barOf(state.settings, APPS), uses = (key) => inBar().includes(key);
const openDeadlines = () => state.deadlines.filter((d) => !d.done).sort((a, b) => a.due.localeCompare(b.due));
const dayBlocks = (day) => state.blocks.filter((b) => b.date === day)
  .sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
const practiceToday = () => sum(state.practice.filter((p) => p.date === today()), "minutes");
function enter() {
  const main = $("main");
  main.scrollTop = 0;
  main.classList.remove("enter");
  void main.offsetWidth; // restarts the animation
  main.classList.add("enter");
}
$("main").addEventListener("animationend", () => $("main").classList.remove("enter"));
function go(name) {
  if (name === view) openDeck = openCourse = openLesson = openTopic = openPlan = null; // a second click leads back to the start of the tab
  leaveTyping();
  $("game")?.remove();
  view = name;
  arranging = false;
  leaveBoard();
  leaveLanes();
  study = adding = openBook = null;
  shutBook();
  render();
  enter();
  if (name === "einkauf") $("quick")?.focus({ preventScroll: true });
  $("nav").querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function render() {
  setLanguage(state.settings.language);
  setSound(state.settings);
  document.documentElement.lang = language();
  dress(state.settings.design);
  showIcon();
  $("nav").setAttribute("aria-label", tr("Bereiche"));
  const counts = {
    deadlines: state.deadlines.filter((d) => !d.done && d.due <= today()).length,
    sprachen: L.studyQueue(state, today()).length,
    todos: state.todos.filter((t) => !t.done).length,
    ideen: state.ideas.filter((t) => !t.done).length,
    einkauf: state.shopping.filter((t) => !t.done).length,
  };
  const entry = (key, name, onclick, extra) => h("button", { type: "button", onclick, ...extra }, tile(key), h("span", { class: "name" }, tr(name)), counts[key] ? h("span", { class: `num ${key === "deadlines" ? "badge" : "count soft"}` }, String(counts[key])) : null);
  const shown = inBar(), here = shown.includes(view) ? view : "apps";
  if (!moving) $("nav").replaceChildren(
    ...shown.map((key, n) => {
      const el = entry(key, views[key][0], (e) => (!arranging ? go(key) : e.target.closest(".mark") ? takeOut(key) : barMenu(el, key)), { "aria-current": here === key ? "page" : null, "data-key": key, oncontextmenu: (e) => { e.preventDefault(); barMenu(el, key); }, onkeydown: (e) => { const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key]; if (arranging && by) { e.preventDefault(); moveBy(key, by); $("nav").querySelector(`[data-key=${key}]`).focus(); } } });
      if (arranging) { el.append(h("span", { class: "mark", title: tr("Aus der Leiste nehmen") }, icon("minus"))); el.style.setProperty("--n", n); }
      return el;
    }),
    h("div", { class: "gap" }), radio(state.settings, (tuned) => { state.settings.radio = tuned; dirty = true; flush(); }, uses("sprachen") ? gameSound : null),
    entry("apps", "Apps", () => go("apps"), { "aria-current": here === "apps" ? "page" : null }), entry("einstellungen", "Einstellungen", () => settings()));
  $("nav").classList.toggle("arranging", arranging);
  const onWall = !study && ((view === "planung" && byId(state.plans, openPlan)) || (view === "ideen" && onNotes("ideas"))), field = document.activeElement?.matches("#pad, #memo, #memo-title, #memo-search") && document.activeElement, typing = field && [field.selectionStart, field.selectionEnd, field.scrollTop];
  const onBook = !study && ((view === "instrument" && openBook) || (view === "buecher" && shelf));
  if (!onWall && !onBook && wide) setWide(false);
  showGoal();
  if ((view === "tippen" && $("typing")) || $("game")) return; // these look after themselves
  if (onBook && ($("reader") || $("leser"))) return; // it looks after itself and keeps its place
  const back = keepPlace();
  $("main").className = $("main").classList.contains("enter") ? `enter c-${view}` : `c-${view}`;
  if (onWall || onBook) $("main").classList.add("full");
  const page = (study ? viewStudy() : views[view][1]()).filter(Boolean);
  whileRedrawing(() => $("main").replaceChildren(...page));
  const again = typing && $(field.id);
  if (again) { again.focus(); again.setSelectionRange(typing[0], typing[1]); again.scrollTop = typing[2]; }
  back();
  glass($("nav"), $("dialog"), $("ask"), $("toast"), $("main").querySelector(".head"));
  if (study && !document.querySelector("dialog[open]")) ($("answer") || $("next"))?.focus();
}

// What the notes need from here (notizen.mjs)
let notesTimer;
const notesApp = { get state() { return state; }, today, uid, fmt, head, commit, remove, render, keep: () => { dirty = true; clearTimeout(notesTimer); notesTimer = setTimeout(flush, 700); } };

// What the sport page needs from here (sport.mjs)
const sportApp = { get state() { return state; }, today, uid, fmt, shortDay, time, many, head, panel, editBtn, menu, form, toast, commit, remove, render,
  uses: (key) => uses(key), choose, go, bar, editBlock: (b) => editBlock(b), hold: (on) => { moving = on; }, inWeek: () => view === "plan", goals: (key, kind) => weekGoals(sportApp, key, kind), trainingPlan: () => sportGoals(sportApp),
  languages: () => allLanguages().map((x) => [x.course || x.deck.id, x.name]),
  /** Start what a session of the week plan is about. */
  open: (b) => {
    if (b.area === "sprachen") { const x = allLanguages().find((l) => (l.course || l.deck.id) === b.ref); if (x) learnWhat(x); else go("sprachen"); return; }
    const book = byId(state.books, b.ref);
    if (book?.file) readBook(book); else if (book) readTo(book); else go("buecher");
  } };

// ---- The apps: which are in the bar, and in which order ----
const ABOUT = () => ({ heute: tr("Dein Tag auf einen Blick"), deadlines: tr("Was wann fertig sein muss"), todos: tr("Aufgaben auf Zetteln oder als Liste"), plan: tr("Termine und Kalender der Woche"), ideen: tr("Einfälle festhalten und ausbauen"), planung: tr("Vorhaben in Schritten auf einer Tafel"), notizen: tr("Aufschreiben und wiederfinden"),
  sprachen: tr("Wörter lernen mit Karten und Spiel"), tippen: tr("Schneller schreiben mit zehn Fingern"), instrument: tr("Stücke, Noten und Übungszeit"), buecher: tr("Was du liest und wie weit du bist"), einkauf: tr("Was du noch brauchst"), sport: tr("Gym, Joggen und Bouldern"), vorsaetze: tr("Was du dir fürs Jahr vornimmst") });
const setBar = (keys) => { state.settings.bar = keys; commit(); };
function takeOut(key) {
  const before = state.settings.bar;
  setBar(inBar().filter((x) => x !== key));
  if (arranging) return; // it is seen landing in the corner
  toast(tr("„{name}“ findest du weiter unter „Apps“.", { name: tr(views[key][0]) }), [tr("Rückgängig"), () => { if (before) setBar(before); else { delete state.settings.bar; commit(); } }]);
}
function moveBy(key, step) {
  const keys = inBar(), at = keys.indexOf(key), to = at + step;
  if (to < 0 || to >= keys.length) return;
  keys.splice(to, 0, ...keys.splice(at, 1));
  setBar(keys);
}
function barMenu(el, key) {
  const keys = inBar(), at = keys.indexOf(key);
  menu(el, [at > 0 && ["up", tr("Nach oben"), () => moveBy(key, -1)], at < keys.length - 1 && ["down", tr("Nach unten"), () => moveBy(key, 1)],
    ["cross", tr("Aus der Leiste nehmen"), () => takeOut(key)], !arranging && ["apps", tr("Leiste anpassen"), () => { go("apps"); setArranging(true); }]].filter(Boolean));
}
let arranging = false; // the entries of the bar jiggle and can be taken out
const setArranging = (on) => { arranging = on; render(); };
/** Carry an app: along the bar, from the desktop into it, or out of it. box holds elements with a data-key. */
function carrying(box) {
  box.addEventListener("pointerdown", (e) => {
    const from = e.target.closest("[data-key]"), nav = $("nav");
    if (!from || e.button || (e.pointerType !== "mouse" && !arranging)) return;
    const key = from.dataset.key, had = inBar().includes(key), before = String(inBar());
    let ghost, slot;
    const items = () => [...nav.querySelectorAll("[data-key]")], keys = () => items().map((x) => x.dataset.key);
    const move = (m) => {
      if (!moving) {
        if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 6) return;
        moving = true;
        slot = items().find((x) => x.dataset.key === key) || h("button", { type: "button", "data-key": key }, tile(key), h("span", { class: "name" }, tr(views[key][0])));
        slot.classList.add("slot");
        ghost = h("div", { class: "ghost", "aria-hidden": "true" }, tile(key));
        document.body.append(ghost);
        document.body.classList.add("carrying");
      }
      ghost.style.translate = `${m.clientX}px ${m.clientY}px`;
      const r = nav.getBoundingClientRect(), over = m.clientX > r.left - 20 && m.clientX < r.right + 20 && m.clientY > r.top - 20 && m.clientY < r.bottom + 20;
      nav.classList.toggle("drop", over);
      if (!over) { slot.remove(); return; }
      const row = getComputedStyle(nav).flexDirection === "row";
      const next = items().find((x) => { if (x === slot) return false; const q = x.getBoundingClientRect(); return row ? m.clientX < q.left + q.width / 2 : m.clientY < q.top + q.height / 2; }) || nav.querySelector(".gap");
      if (slot.parentNode !== nav || slot.nextElementSibling !== next) nav.insertBefore(slot, next);
    };
    const end = (u) => {
      for (const [type, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) removeEventListener(type, f);
      if (!moving) return;
      moving = false;
      ghost.remove();
      document.body.classList.remove("carrying");
      nav.classList.remove("drop");
      const stop = (c) => { c.stopPropagation(); c.preventDefault(); };
      addEventListener("click", stop, { capture: true, once: true }); // letting go is not a click
      setTimeout(() => removeEventListener("click", stop, { capture: true }));
      const now = keys();
      if (u.type !== "pointerup" || String(now) === before || (!now.includes(key) && (!had || box !== nav))) render(); // an icon put down on the desktop changes nothing
      else if (!now.includes(key)) takeOut(key);
      else setBar(now);
    };
    for (const [type, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) addEventListener(type, f);
  });
  return box;
}
carrying($("nav"));
/** All apps, always, like the icons on a desktop. What is needed often is put into the bar. */
function viewApps() {
  const shown = inBar(), about = ABOUT(), name = (key) => tr(views[key][0]);
  const app = (key) => {
    const add = arranging && !shown.includes(key);
    return h("div", { class: `app ${arranging && !add ? "in" : ""}`, "data-key": key }, btn([tile(key), h("b", null, name(key)), add && h("span", { class: "mark add" }, icon("plus"))].filter(Boolean),
      () => (add ? setBar([...inBar(), key]) : !arranging && go(key)), "appicon", { title: about[key], ...(add && { "aria-label": tr("{name} in die Leiste", { name: name(key) }) }) }));
  };
  return [head(tr("Apps"), arranging && state.settings.bar && btn(tr("Zurücksetzen"), () => { delete state.settings.bar; commit(); }), btn(arranging ? tr("Fertig") : tr("Leiste anpassen"), () => setArranging(!arranging), arranging && "main", { "aria-pressed": String(arranging) })),
    carrying(h("div", { class: `desk ${arranging ? "arranging" : ""}` }, APPS.map(app))),
    h("p", { class: "soft deskhint" }, tr("Hier liegen alle Apps. Was du oft brauchst, ziehst du in die Leiste."))];
}
addEventListener("keydown", (e) => { if (e.key === "Escape" && arranging && !document.querySelector("dialog[open], .menu")) setArranging(false); });
/** Someone new: nothing chosen and nothing entered yet. */
const isNew = () => !state.settings.bar && ["deadlines", "blocks", "todos", "ideas", "memos", "cards", "decks", "books", "pieces", "shopping", "resolutions", "workouts", "training", "goals"].every((key) => !state[key].length);
const welcome = () => panel(tr("Wofür willst du Know What benutzen?"), hint(tr("Du siehst dann nur, was du brauchst. Unter „Apps“ kannst du es jederzeit ändern.")),
  h("div", { class: "line" }, [[tr("Alltag und Planung"), ["heute", "todos", "plan", "deadlines", "ideen", "planung", "notizen", "einkauf", "buecher", "sport", "vorsaetze"]], [tr("Lernen"), ["heute", "deadlines", "plan", "todos", "notizen", "sprachen", "tippen", "instrument", "buecher"]], [tr("Alles"), APPS]].map(([name, keys]) => btn(name, () => setBar([...keys])))));

/** Drawing makes all elements new. This remembers the half-typed line and the focus and gives both back. */
let quickList = null;
function keepPlace() {
  const currentList = view === "einkauf" ? "shopping" : adding;
  const typed = currentList === quickList ? ["quick", "quick2"].map((id) => $(id)).filter(Boolean).map((el) => [el.id, el.value, el.type !== "text" ? null : [el.selectionStart, el.selectionEnd]]) : [];
  const el = document.activeElement, same = () => [...$("main").querySelectorAll(el.tagName)].filter((x) => name(x) === name(el));
  const name = (x) => x.id || x.getAttribute("aria-label") || x.textContent;
  const at = $("main").contains(el) && el.matches("button, input, select, summary") ? same().indexOf(el) : -1;
  quickList = currentList;
  const grid = $("main").querySelector(".week"), seen = grid && [grid.scrollLeft, grid.scrollTop], half = $("answer"), marked = half && [half.selectionStart, half.selectionEnd];
  return () => {
    if (half?.value && $("answer")?.dataset.card === half.dataset.card) { $("answer").value = half.value; $("answer").setSelectionRange(...marked); }
    const now = $("main").querySelector(".week");
    if (now && seen) [now.scrollLeft, now.scrollTop] = seen; else if (now) scrollToNow();
    for (const [id, value, marked] of typed) if ($(id)) { $(id).value = value; if (currentList === "shopping") $(id).dispatchEvent(new Event("input")); if (marked) $(id).setSelectionRange(...marked); }
    if (at < 0 || document.activeElement !== document.body) return;
    const found = same();
    found[Math.min(at, found.length - 1)]?.focus({ preventScroll: true });
  };
}

/** Tick a session. After a sport that was only ticked, one tap leads to its values: the suggestions live on them. */
function tickSession(b, on) {
  b.done = on;
  delete b.logged;
  L.followEntry(state, b);
  commit();
  if (on && L.SPORTS.includes(b.area) && uses("sport") && !state.workouts.some((w) => w.blockId === b.id)) toast(tr("Erledigt. Auch die Werte eintragen?"), [tr("Eintragen"), () => startSession(sportApp, b)]);
}
function blockRow(b) {
  const goes = b.area && uses(appOf(b.area)) && !b.done;
  return h("div", { class: `row ${b.done ? "done" : ""}` },
    h("input", { type: "checkbox", checked: b.done, "aria-label": tr("{name} erledigt", { name: b.title }), onchange: (e) => { tickSession(b, e.target.checked); } }),
    h("div", { class: "grow" }, h("h3", null, b.title), h("p", { class: "soft" }, [L.fromTo(b), time(b.minutes)].filter(Boolean).join(" · ")), planChip(b)),
    goes && btn({ sprachen: tr("Lernen"), buecher: tr("Lesen") }[b.area] || tr("Eintragen"), () => startSession(sportApp, b)),
    editBtn(b.title, () => editBlock(b)));
}
function deadlineRow(d, full) {
  const spent = sum(state.blocks.filter((b) => b.deadlineId === d.id && b.done), "minutes");
  const open = L.openMinutes(state, d, today());
  return h("div", { class: `row ${d.done ? "done" : ""}` },
    h("input", { type: "checkbox", checked: !!d.done, "aria-label": tr("{name} erledigt", { name: d.title }), onchange: (e) => { d.done = e.target.checked ? today() : null; L.followEntry(state, d); commit(); } }),
    h("div", { class: "grow" }, h("h3", null, d.title),
      h("p", { class: "soft" }, [d.area, shortDay(d.due)].filter(Boolean).join(" · "),
        !d.done && !full && [" · ", h("span", { class: d.due <= today() ? "alert" : null }, dueText(d.due))]),
      full && d.effort > 0 && !d.done && [bar(spent, d.effort * 60),
        h("p", { class: "soft" }, [tr("{a} von {b} geschafft", { a: time(spent), b: time(Math.round(d.effort * 60)) }), open && tr("{a} noch nicht eingeplant", { a: time(open) })].filter(Boolean).join(", "))],
      full && d.note && h("p", { class: "text" }, d.note), planChip(d)),
    full && h("div", { class: "acts" },
      !d.done && h("b", { class: `left num ${d.due <= L.addDays(today(), 2) ? "alert" : ""}` }, dueText(d.due)),
      !d.done && open > 0 && d.due >= today() && btn(tr("Einplanen"), () => plan(d)),
      editBtn(d.title, () => editDeadline(d))));
}
function plan(d) {
  const { blocks, rest } = L.planDeadline(state, d, today());
  state.blocks.push(...blocks.map((b) => ({ id: uid(), title: d.title, time: "", deadlineId: d.id, ...(d.planId && { planId: d.planId }), done: false, ...b })));
  commit();
  const done = blocks.length ? tr("{x} im Wochenplan eingetragen.", { x: many(blocks.length, "Termin", "Termine") }) : "";
  toast(rest ? `${done} ${tr("{x} passen nicht mehr vor die Deadline. Erhöhe das Tageslimit oder kürze den Aufwand.", { x: time(rest) })}`.trim() : done);
}

/** The thinker in the middle, with what makes his mood on both sides. */
function upcoming() {
  const d = new Date(), now = d.getHours() * 60 + d.getMinutes();
  for (const b of dayBlocks(today())) {
    const start = L.minuteOf(b.time);
    if (!b.done && start !== null && start + b.minutes > now)
      return { b, label: start <= now ? tr("Jetzt") : tr("In {time}", { time: time(start - now) }) };
  }
}
function refreshUpcoming() {
  const banner = document.querySelector(".stage.s-fokus");
  if (!uses("plan") || view !== "heute" || $("dialog").open) return;
  if (!banner) {
    const next = upcoming();
    for (const row of document.querySelectorAll(".dayboard [data-session-id]"))
      row.classList.toggle("upcoming", row.dataset.sessionId === next?.b.id);
    return;
  }
  const next = upcoming();
  if (banner.dataset.session !== (next?.b.id || "")) render();
  else if (next) banner.querySelector(".when").textContent = next.label;
}
function stage(up) {
  const t = today(), open = uses("deadlines") ? openDeadlines() : [], blocks = uses("plan") ? dayBlocks(t) : [];
  const late = open.filter((d) => d.due < t), near = open.filter((d) => d.due >= t && d.due <= L.addDays(t, 2)), week = open.filter((d) => d.due >= t && d.due <= L.addDays(t, 7));
  const words = uses("sprachen"), music = uses("instrument"), waiting = words ? L.studyQueue(state, t).length : 0, answered = words ? state.reviews[t] || 0 : 0, played = music ? practiceToday() : 0;
  const finished = blocks.filter((b) => b.done).length + (uses("deadlines") ? state.deadlines.filter((d) => d.done === t).length : 0) + (answered && !waiting ? 1 : 0) + (played && played >= state.settings.practiceGoal ? 1 : 0) + (uses("sport") ? state.workouts.filter((w) => w.date === t && !w.blockId).length : 0);
  const day = L.dayMood({ late: late.length, near: near.length, week: week.length, finished, openTodos: uses("todos") ? openTodos().filter((x) => x.due && x.due <= t).length : 0, hour: new Date().getHours(),
    goals: [[sum(blocks.filter((b) => b.done), "minutes"), sum(blocks, "minutes")], [answered, answered + waiting], [played, music && (state.pieces.length || played) ? state.settings.practiceGoal : 0]] });
  const first = late[0] || near[0] || week[0], next = up?.b || blocks.find((b) => !b.done && !b.time);
  const [name, text] = {
    legende: [tr("Legende"), tr("Alles für heute geschafft. Genieß es.")],
    lauf: [tr("Im Lauf"), tr("Mehr als die Hälfte ist geschafft. Zieh durch.")],
    fokus: [tr("Im Fokus"), next ? tr("Als Nächstes: {title}", { title: next.title }) : tr("Der Tag gehört dir. Fang klein an.")],
    ruhe: [tr("Ruhe"), tr("Heute steht nichts an.")],
    druck: [tr("Unter Druck"), first && tr("{title} ist {when}.", { title: first.title, when: dueText(first.due) })],
    alarm: [tr("Alarm"), first && tr("{title} ist {when}.", { title: first.title, when: dueText(first.due) })],
    nacht: [tr("Nachtwache"), tr("Es ist spät. Morgen geht es weiter.")],
  }[day.mood];
  const fact = (n, label, cls) => h("p", { class: cls }, h("b", { class: "num" }, String(n)), h("span", null, label));
  const featured = day.mood === "fokus" && up;
  return h("section", { "data-session": featured ? next.id : "", class: `stage s-${day.mood}`, "aria-label": tr("So läuft dein Tag") },
    h("div", { class: "say" }, featured && h("div", { class: "focus-time" }, name, " · ", h("span", { class: "when" }, up.label)),
      h("h2", null, featured ? L.fromTo(next) : name), h("p", null, featured ? next.title : text), ["alarm", "druck"].includes(day.mood) && btn(tr("Deadlines ansehen"), () => go("deadlines")), day.mood === "fokus" && uses("plan") && btn(tr("Wochenplan"), () => go("plan"))),
    figure(day, [...late.map(() => "late"), ...near.map(() => "near"), ...week.slice(near.length).map(() => "far")], name),
    h("div", { class: "facts" }, fact(`${Math.round(day.share * 100)} %`, tr("vom Tag geschafft")), fact(finished, tr("heute erledigt"), "good"), uses("deadlines") && fact(week.length, tr("fällig in 7 Tagen")), late.length > 0 && fact(late.length, tr("überfällig"), "bad")));
}
function goalsPanel() {
  const t = today();
  const blocks = dayBlocks(t);
  const planned = sum(blocks, "minutes"), learned = sum(blocks.filter((b) => b.done), "minutes");
  const waiting = L.studyQueue(state, t).length, answered = state.reviews[t] || 0;
  const played = practiceToday(), goal = state.settings.practiceGoal;
  const line = (name, title, text, action) => h("div", { class: `row c-${name}` }, h("div", { class: "grow" }, h("b", null, title), h("p", { class: "num" }, text)), action);
  const goals = [
    [["plan", learned, planned], () => line("plan", tr("Geplante Zeit"), planned ? tr("{a} von {b} Min.", { a: learned, b: planned }) : tr("Nichts eingeplant"), btn(tr("Wochenplan"), () => go("plan")))],
    [["sprachen", answered, answered + waiting], () => line("sprachen", tr("Sprachen"), waiting ? many(waiting, "Wort wartet", "Wörter warten") : state.cards.length ? tr("Alles geübt") : tr("Noch keine Wörter"),
      waiting ? btn(tr("Lernen"), () => startStudy(null)) : btn(tr("Öffnen"), () => go("sprachen")))],
    [["instrument", played, goal], () => line("instrument", tr("Instrument"), tr("{a} von {b} Min.", { a: played, b: goal }), btn(state.timer ? tr("Übung läuft") : tr("Üben"), () => go("instrument")))],
  ].filter(([[key]]) => uses(key));
  return goals.length > 0 && h("section", { class: "panel goals", "aria-label": tr("Tagesziele") }, rings(goals.map(([ring]) => ring)), h("div", { class: "list" }, goals.map(([, row]) => row())));
}
function viewToday() {
  const up = uses("plan") && upcoming();
  const blocks = dayBlocks(today());
  const events = dayEvents(today()), works = L.worksOn(state.settings, today());
  const soon = openDeadlines().filter((d) => d.due <= L.addDays(today(), 7));
  const reading = state.books.filter((b) => b.status === "lese");
  const todos = openTodos(); // the nearest date first, those without one last
  return [
    head(capital(fmt(today(), { weekday: "long", day: "numeric", month: "long" })), uses("deadlines") && btn(tr("Deadline"), () => editDeadline()), uses("plan") && btn(tr("Neuer Termin"), () => editBlock(), "main")),
    isNew() && welcome(),
    stage(up),
    h("div", { class: "dayboard" },
      h("div", { class: "stack" }, uses("plan") && panel(tr("Dein Plan"), works && h("div", { class: "row" }, h("div", { class: "grow" }, h("h3", null, tr("Arbeit")), h("p", { class: "soft num" }, workTime()))), events.map((e) => h("div", { class: "row" }, h("div", { class: "grow" }, h("h3", null, e.title), h("p", { class: "soft" }, `${tr("Kalender")} · ${eventTime(e)}`)))),
        blocks.map((b) => {
          const row = blockRow(b);
          row.dataset.sessionId = b.id;
          if (b === up?.b) row.classList.add("upcoming");
          return row;
        }), !works && !blocks.length && !events.length && hint(tr("Für heute ist nichts eingeplant."))),
        uses("sport") && todayPanel(sportApp)),
      h("div", { class: "stack" }, uses("todos") && panel(tr("To-dos"), todos.length ? todos.slice(0, 6).map(todoRow) : hint(tr("Nichts offen.")),
        todos.length > 6 && h("div", { class: "line" }, btn(tr("Alle {n} zeigen", { n: todos.length }), () => go("todos"))))),
      h("div", { class: "stack" }, uses("deadlines") && panel(tr("Nächste 7 Tage"), soon.length ? soon.map((d) => deadlineRow(d)) : hint(tr("Keine Deadline in den nächsten 7 Tagen."))),
      uses("buecher") && h("section", { class: "panel c-buecher" }, h("h2", null, tr("Bücher")), reading.length ? reading.map(bookRow) : hint(tr("Du liest gerade kein Buch."))))),
    goalsPanel(),
    uses("sprachen") && flameRow(),
  ];
}

function viewDeadlines() {
  const done = state.deadlines.filter((d) => d.done).sort((a, b) => b.done.localeCompare(a.done));
  const open = openDeadlines();
  return [head(tr("Deadlines"), btn(tr("Neue Deadline"), () => editDeadline(), "main")),
    ...(open.length ? [[tr("Diese Woche fällig"), open.filter((d) => d.due <= L.addDays(today(), 7))], [tr("Später"), open.filter((d) => d.due > L.addDays(today(), 7))]].map(([name, list]) => list.length > 0 && panel(name, list.map((d) => deadlineRow(d, true))))
      : [panel(null, empty("deadlines", tr("Trag ein, was wann fertig sein muss. Mit einem geschätzten Aufwand verteilt „Einplanen“ die Arbeit auf die Tage davor.")))]),
    done.length > 0 && panel(tr("Erledigt"), done.map((d) => deadlineRow(d, true)))];
}

// ---- To-dos and shopping: type, press Enter, tick off ----
const openTodos = () => state.todos.filter((t) => !t.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
const editTodo = (t) => edit("todos", t, tr("To-do bearbeiten"), [
  { key: "title", label: tr("Aufgabe"), required: true },
  { key: "due", label: tr("Bis wann (optional)"), type: "date" },
  ...planField(),
], {});
const editItem = (t) => edit("shopping", t, tr("Eintrag bearbeiten"), [{ key: "title", label: tr("Was brauchst du?"), required: true }], {});
const tick = (t) => h("input", { type: "checkbox", checked: t.done, "aria-label": tr("{name} erledigt", { name: t.title }), onchange: (e) => { t.done = e.target.checked; L.followEntry(state, t); commit(); } });
function todoRow(t) {
  return h("div", { class: `row ${t.done ? "done" : ""}` }, tick(t),
    h("div", { class: "grow" }, h("h3", null, t.title), t.due && !t.done && h("p", { class: t.due <= today() ? "alert" : "soft" }, `${shortDay(t.due)}, ${dueText(t.due)}`), planChip(t)),
    editBtn(t.title, () => editTodo(t)));
}
const itemRow = (t) => h("div", { class: `row ${t.done ? "done" : ""}` }, tick(t), h("h3", { class: "grow" }, t.title), editBtn(t.title, () => editItem(t)));
// The line to add something stays away until the button in the bar above is pressed.
let adding = null, popped = false; // the list whose line is open; popped plays its movement once
const openLine = (list) => { adding = adding === list ? null : list; popped = true; render(); popped = false; $("quick")?.focus(); };
/** split: a comma separates several entries, as in "Milch, Brot". */
function quickAdd(list, placeholder, split) {
  const input = h("input", { id: "quick", placeholder, "aria-label": split ? tr("Neuer Eintrag") : placeholder });
  const entries = () => (split ? input.value.split(/(?<!\d),|,(?!\d)/) : [input.value]).map((x) => x.trim()).filter(Boolean);
  const add = h("button", { class: "main" }, tr("Hinzufügen"));
  if (split) {
    const update = () => {
      const n = entries().length;
      add.disabled = !n;
      add.textContent = n ? tr("{n} hinzufügen", { n }) : tr("Hinzufügen");
    };
    input.addEventListener("input", update);
    update();
  }
  const more = list === "todos" ? h("input", { id: "quick2", type: "date", min: FIRST_DAY, max: LAST_DAY, "aria-label": tr("Bis wann (optional)"), title: tr("Bis wann (optional)") }) : list === "resolutions" ? h("input", { id: "quick2", type: "number", min: 0, max: 9999, placeholder: tr("Wie oft? (optional)"), "aria-label": tr("Wie oft? (optional)"), title: tr("Wie oft? (optional)") }) : list === "ideas" && h("input", { id: "quick2", placeholder: tr("Notiz (optional)"), "aria-label": tr("Notiz (optional)") });
  return h("form", { class: `quick ${popped ? "popped" : ""}`, onkeydown: (e) => { if (e.key === "Escape") { if (split) input.blur(); else openLine(list); } }, onsubmit: (e) => {
    e.preventDefault();
    const titles = entries();
    if (!titles.length) return;
    state[list].push(...titles.map((title) => ({ id: uid(), title, done: false, ...(list === "todos" && { due: more.value }), ...(list === "ideas" && { note: more.value.trim(), plan: "" }), ...(list === "resolutions" && { year: shownYear(), goal: Math.round(Number(more.value)) || 0, count: 0, note: "" }) })));
    input.value = "";
    if (more) more.value = "";
    commit();
    $("quick").focus();
  } }, input, more, add, !split && iconBtn("cross", tr("Schließen"), () => openLine(list), "round"));
}
function checklist(title, list, open, row, [action, placeholder], split, nothing = tr("Die Liste ist leer.")) { // to-dos and ideas also have a wall
  const done = state[list].filter((t) => t.done);
  return [head(title, list !== "shopping" && viewSwitch(list), !split && btn(action, () => openLine(list), "main", { "aria-expanded": String(adding === list) })),
    split ? h("section", { class: "panel shop-add" }, h("h2", null, tr("Was brauchst du?")), quickAdd(list, placeholder, true),
      h("p", { class: "soft" }, tr("Mehrere Artikel mit Kommas trennen."))) : adding === list && quickAdd(list, placeholder),
    !split || open.length || done.length ?
    h("div", { class: list === "shopping" ? "two" : null }, panel(null, open.length ? open.map(row) : empty(view, nothing)),
      done.length > 0 && panel(tr("Erledigt"), done.map(row),
        h("div", { class: "line" }, btn(tr("Erledigte entfernen"), () => remove(list, done))))) : null];
}
// ---- New Year's resolutions: one list per year. With a number they are counted, without one ticked off ----
let pickedYear = null;
const shownYear = () => pickedYear ?? L.resolutionYear(today());
const editResolution = (r) => edit("resolutions", r, tr("Vorsatz bearbeiten"), [
  { key: "title", label: tr("Was nimmst du dir vor?"), required: true },
  { key: "goal", label: tr("Wie oft im Jahr? (0 = nur abhaken)"), type: "number", min: 0, max: 9999 },
  { key: "count", label: tr("Schon geschafft"), type: "number", min: 0, max: 9999 },
  { key: "year", label: tr("Jahr"), type: "number", min: 2000, max: 2199, required: true },
  { key: "note", label: tr("Warum ist dir das wichtig?"), type: "textarea" },
], {});
let fresh = null; // the resolution that was just marked: its stroke is drawn once
function markResolution(r, done, el) {
  const box = el.getBoundingClientRect();
  r.done = done;
  fresh = r.id;
  commit();
  fresh = null;
  if (done) throwPaper(box);
}
/** One mark more. The tally is easily hit by accident, so the mark can be taken back. */
function addMark(r, el) {
  r.count += 1;
  markResolution(r, r.count >= r.goal, el);
  toast(`${r.title}: ${tr("{a} von {b}", { a: r.count, b: r.goal })}`, [tr("Rückgängig"), () => {
    const now = byId(state.resolutions, r.id);
    if (now) { now.count = Math.max(0, now.count - 1); now.done = false; commit(); }
  }]);
}
const MOST_MARKS = 200; // more than that and only the number is shown
function resolutionRow(r) {
  const count = r.goal > 0, now = fresh === r.id, amount = tr("{a} von {b}", { a: r.count, b: r.goal });
  const marks = count ? [...(r.goal <= MOST_MARKS && r.count <= MOST_MARKS ? tally(r.count, r.goal, now, !r.done) : r.done ? [] : tally(0, 1, false, true)), h("b", { class: "num" }, amount)] : [];
  return h("article", { class: `goal ${r.done ? "done" : ""} ${now ? "fresh" : ""}` },
    h("input", { type: "checkbox", checked: r.done, "aria-label": tr("{name} erledigt", { name: r.title }), onchange: (e) => markResolution(r, e.target.checked, e.target) }),
    h("div", null, h("h3", null, h("span", null, r.title)), r.note && h("p", { class: "text" }, r.note)),
    editBtn(r.title, () => editResolution(r)),
    count && (r.done ? h("div", { class: "tally" }, marks) : btn(marks, (e) => addMark(r, e.currentTarget), "tally", { "aria-label": `${r.title} +1`, "aria-description": amount, title: tr("Strich machen") })));
}
/** The clock runs to the start of the year, and once it has begun to its end. */
const clockEnd = (year) => { const start = new Date(year, 0, 1); return start > Date.now() ? start : new Date(year + 1, 0, 1); };
function showCountdown(root = $("main")) {
  const el = root.querySelector(".countdown");
  if (!el) return;
  const left = Math.floor((Number(el.dataset.end) - Date.now()) / 1000), two = (n) => String(n).padStart(2, "0");
  if (left < 0) { if (!document.querySelector("dialog[open]")) { const box = el.getBoundingClientRect(); render(); throwPaper(box, 400); } return; } // happy new year
  const text = `${many(Math.floor(left / 86400), "Tag", "Tage")} ${two(Math.floor(left / 3600) % 24)}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`;
  el.textContent = "ahead" in el.dataset ? tr("Noch {time} bis zum Start", { time: text }) : tr("Noch {time} bis zum Jahresende", { time: text });
}
setInterval(showCountdown, 1000);
/** The designs of the whole app, chosen in the settings; their looks are in welten.mjs and welten.css. */
const DESIGNS = () => [["", tr("Standard")], ["nebel", tr("Nebelstadt")], ["bizarr", tr("Bizarr")], ["neon", tr("Neonstadt")], ["westen", tr("Wilder Westen")], ["regen", tr("Regentage")]];
/** The app's icons: [setting, name, file of the icon, its picture]. */
const ICONS = () => [["", tr("Linolschnitt"), "icon-linol.ico", "icon-linol.webp"], ["schwarz", tr("Schwarz"), "icon-schwarz.ico", "icon-schwarz.webp"], ["gips", tr("Gips"), "icon-gips.ico", "icon-gips.webp"], ["terrakotta", tr("Terrakotta"), "icon-terrakotta.ico", "icon-terrakotta.webp"], ["denker", tr("Bisheriges"), "denker.ico", "logo.png"]];
const appIcon = () => ICONS().find(([key]) => key === (state.settings.icon || "")) || ICONS()[0];
/** The icon of the window and the taskbar. A new element, because some browsers overlook a changed address. */
function showIcon() {
  const old = $("icon"), file = appIcon()[2];
  if (old.getAttribute("href") !== file) old.replaceWith(h("link", { id: "icon", rel: "icon", href: file, sizes: "any" }));
}
const inDesign = () => Boolean(document.documentElement.dataset.design);
const POSTERS = () => [inDesign() && ["app", tr("Wie die App")], ["nacht", tr("Nacht")], ["papier", tr("Papier")], ["wald", tr("Wald")], ["flieder", tr("Flieder")]].filter(Boolean);
const posterLook = () => (POSTERS().some(([key]) => key === state.settings.posterLook) ? state.settings.posterLook : inDesign() ? "app" : "nacht");
const posterBtn = () => { const el = iconBtn("drop", tr("Aussehen"), () => menu(el, POSTERS().map(([key, name]) => [key === posterLook() ? "check" : "drop", name, () => setSetting("posterLook", key)])), "round end"); return el; };
function viewResolutions() {
  const year = shownYear(), all = state.resolutions.filter((r) => r.year === year), done = all.filter((r) => r.done);
  const move = (n) => () => { pickedYear = year + n; render(); }, end = clockEnd(year);
  const share = all.length ? all.reduce((s, r) => s + (r.done ? 1 : r.goal ? Math.min(1, r.count / r.goal) : 0), 0) / all.length : 0;
  const poster = h("section", { class: `poster p-${posterLook()}` }, bigYear(year, share),
    h("div", { class: "until num" }, end > Date.now() && h("span", { class: "countdown", role: "timer", "data-end": String(end.getTime()), "data-ahead": end.getFullYear() === year }), all.length > 0 && h("span", null, tr("{a} von {b} geschafft", { a: done.length, b: all.length }))),
    all.length ? [...all.filter((r) => !r.done), ...done].map(resolutionRow) : h("p", { class: "start" }, tr("Was soll dieses Jahr anders werden? Mit einer Zahl zählst du mit, ohne hakst du einfach ab.")),
    btn(tr("Neuer Vorsatz"), () => openLine("resolutions"), "more"));
  showCountdown(poster);
  return [
    head(tr("Vorsätze für {year}", { year }), h("div", { class: "segment" }, iconBtn("left", String(year - 1), move(-1), "round"), iconBtn("right", String(year + 1), move(1), "round")), posterBtn(),
      btn(tr("Neuer Vorsatz"), () => openLine("resolutions"), "main", { "aria-expanded": String(adding === "resolutions") })),
    adding === "resolutions" && quickAdd("resolutions", tr("12 Bücher lesen")), poster];
}
// ---- Ideas and to-dos as sticky notes on a wall; the list stays one click away ----
const onNotes = (list) => state.settings[`${list}View`] !== "liste", wallLook = () => (LOOKS().some(([key]) => key === state.settings.notesLook) ? state.settings.notesLook : inDesign() ? "app" : "detektiv");
const viewSwitch = (list) => h("div", { class: "segment", role: "group", "aria-label": tr("Ansicht") }, [["tafel", tr("Tafel")], ["liste", tr("Liste")]].map(([key, name]) =>
  btn(name, () => { state.settings[`${list}View`] = key; adding = null; leaveBoard(); leaveLanes(); commit(); }, null, { "aria-pressed": String(onNotes(list) === (key === "tafel")) })));
const lookBtn = () => { const el = iconBtn("drop", tr("Aussehen"), () => menu(el, LOOKS().map(([key, name]) => [key === wallLook() ? "check" : "drop", name, () => { state.settings.notesLook = key; commit(); }])), "round end"); return el; };
function finishNote(t) {
  t.done = true;
  L.followEntry(state, t);
  commit();
  toast(tr("Erledigt: {name}", { name: t.title }), [tr("Rückgängig"), () => { const list = [...state.todos, ...state.ideas], now = byId(list, t.id); if (now) { now.done = false; L.followEntry(state, now); commit(); } }]);
}
function todoWall() {
  const done = state.todos.filter((t) => t.done), t0 = today(), now = (t) => byId(state.todos, t.id) || t;
  return [head(tr("To-dos"), viewSwitch("todos"), btn(tr("Neues To-do"), () => { writeTodo("ohne"); render(); }, "main"), lookBtn()),
    lanes(openTodos(), t0, wallLook(), { draw: render, finish: (t) => finishNote(now(t)), edit: (t) => editTodo(now(t)), recolor: (t, color) => { now(t).color = color; commit(); },
      add: (title, lane) => { state.todos.push({ id: uid(), title, done: false, due: L.laneDue(lane, t0) }); commit(); },
      move: (t, lane) => {
        now(t).due = L.laneDue(lane, t0);
        commit();
        if (lane === "spaeter") toast(tr("Bis {day}.", { day: shortDay(now(t).due) }), [tr("Datum ändern"), () => editTodo(now(t))]);
      },
      dueText: (t) => `${shortDay(t.due)}, ${dueText(t.due)}`, extra: planChip }),
    done.length > 0 && panel(tr("Erledigt"), done.map(todoRow), h("div", { class: "line" }, btn(tr("Erledigte entfernen"), () => remove("todos", done))))];
}
function viewTodos() {
  if (onNotes("todos")) return todoWall();
  return checklist(tr("To-dos"), "todos", openTodos(), todoRow, [tr("Neues To-do"), tr("Neue Aufgabe")], false);
}
function viewShopping() { return checklist(tr("Einkaufsliste"), "shopping", state.shopping.filter((t) => !t.done), itemRow, [tr("Neuer Eintrag"), tr("Milch, Brot, Äpfel")], true); }

// ---- Ideas: Claude turns them into a plan ----
const editIdea = (t) => edit("ideas", t, tr("Idee bearbeiten"), [
  { key: "title", label: tr("Idee"), required: true },
  { key: "note", label: tr("Notiz"), type: "textarea", rows: 4 },
  { key: "plan", label: tr("Plan"), type: "textarea", rows: 8, placeholder: tr("Schreibt Claude hier hinein, wenn du zustimmst.") },
], {});
async function askClaude(idea) {
  const prompt = L.ideaPrompt(idea, state.settings.ideaPrompt, language());
  if (!prompt) { toast(tr("Titel oder Vorgabe für Claude ist zu lang. Die Vorgabe kürzt du in den Einstellungen.")); return; }
  await openClaude(prompt);
}
async function openClaude(prompt) {
  toast(tr("Claude wird geöffnet. Lies den Text dort und schick ihn ab."));
  const res = await fetch("api/claude", { method: "POST", body: JSON.stringify({ prompt }) }).catch(() => null);
  if (!res?.ok) toast(tr("Claude ließ sich nicht öffnen. Ist die Claude-App installiert?"));
}
function ideaRow(t) {
  return h("div", { class: `row ${t.done ? "done" : ""}` }, tick(t),
    h("div", { class: "grow" }, h("h3", null, t.title), t.note && h("p", { class: "soft text" }, t.note),
      t.plan && h("details", null, h("summary", null, tr("Plan ansehen")), h("p", { class: "text" }, t.plan))),
    h("div", { class: "acts" }, !t.done && [btn(planOf(t) ? tr("Plan öffnen") : tr("Planen"), () => planIdea(t)), btn(planOf(t) || t.plan ? tr("Plan mit Claude ändern") : tr("Mit Claude planen"), () => askClaude(t))], editBtn(t.title, () => editIdea(t))));
}
let newIdea = null; // a note that is still being written and belongs to the list once it has a text
function ideaWall() {
  const open = state.ideas.filter((t) => !t.done), now = (t) => byId(state.ideas, t.id) || t;
  if (L.placeIdeas(open)) { dirty = true; setTimeout(flush); }
  if (!boardWriting()) newIdea = null;
  const notes = newIdea && !open.includes(newIdea) ? [...open, newIdea] : open;
  for (const t of notes) t.color ||= "gelb";
  const free = {
    make: (t) => { newIdea = t; },
    keep: (t) => { if (t === newIdea) { state.ideas.push(Object.assign(t, { note: "", plan: "", done: false })); newIdea = null; } },
    drop: () => { newIdea = null; },
    body: (t) => h("div", null, h("p", null, t.title), t.note && h("p", { class: "more" }, t.note), planOf(t) && btn([icon("planung"), tr("Plan")], () => planIdea(now(t)), "planned", { "aria-label": tr("Plan öffnen") })),
    acts: (t) => [iconBtn("planung", planOf(t) ? tr("Plan öffnen") : tr("Planen"), () => planIdea(now(t))), iconBtn("ideen", planOf(t) || t.plan ? tr("Plan mit Claude ändern") : tr("Mit Claude planen"), () => askClaude(now(t))),
      iconBtn("pen", tr("{name} bearbeiten", { name: t.title }), () => editIdea(now(t))), iconBtn("check", tr("{name} erledigt", { name: t.title }), () => finishNote(now(t)))],
  };
  const wall = board({ id: "ideas", style: wallLook(), notes: [], links: [], stickies: notes }, { save: commit, toast, uid, remove: (t) => remove("ideas", [now(t)]), free });
  if (!notes.length) wall.append(h("p", { class: "nonotes" }, tr("Doppelklick auf die Tafel hängt einen Zettel auf.")));
  return [head(tr("Ideen"), viewSwitch("ideas"), btn(tr("Neue Idee"), () => wall.stickInView(), "main"), lookBtn(), iconBtn("full", wide ? tr("Vollbild beenden") : tr("Vollbild"), () => setWide(!wide), "round end")), h("div", { class: "wallrow" }, wall)];
}
function viewIdeas() {
  if (onNotes("ideas")) return ideaWall();
  return checklist(tr("Ideen"), "ideas", state.ideas.filter((t) => !t.done), ideaRow, [tr("Neue Idee"), tr("Was ist deine Idee?")], false,
    tr("Schreib eine Idee auf. „Planen“ öffnet eine Tafel mit Notizzetteln, „Mit Claude planen“ einen Chat, der die Schritte für dich auf die Tafel legt."));
}

// ---- Planning: plans are walls of linked sticky notes ----
let openPlan = null;
const COLORS = () => [["gelb", tr("Gelb")], ["blau", tr("Blau")], ["gruen", tr("Grün")], ["rosa", tr("Rosa")], ["lila", tr("Lila")], ["grau", tr("Grau")]];
const planOf = (idea) => state.plans.find((p) => p.ideaId === idea.id);
const showPlan = (plan, write) => openPage(() => { leaveBoard(); view = "planung"; openPlan = plan.id; if (write) startWriting(write); });
function addPlan(title, ideaId, first) {
  const note = { id: uid(), x: 0, y: 0, title: "", note: "", minutes: 0, color: "gelb", done: false, ...first };
  const plan = { id: uid(), title, ideaId, style: inDesign() ? "app" : "glas", notes: [note], links: [], stickies: [], pad: "" };
  state.plans.push(plan);
  showPlan(plan, !note.title && note);
  commit();
}
const newPlan = () => form(tr("Neuer Plan"), [{ key: "title", label: tr("Was hast du vor?"), required: true }], {}, ({ title }) => addPlan(title, "", {}), null, tr("Zur Tafel"));
const planIdea = (idea) => { const plan = planOf(idea); if (plan) showPlan(plan); else addPlan(idea.title, idea.id, { title: idea.title, note: idea.note, color: "lila" }); };
const planFromIdea = () => choose(tr("Plan aus Idee"), [
  ...state.ideas.filter((t) => !t.done).map((t) => [t.title, planOf(t) ? tr("Plan öffnen") : t.note.slice(0, 80), () => planIdea(t)]),
  [tr("Neue Idee"), tr("Erst aufschreiben, dann planen"), () => form(tr("Neue Idee"), [{ key: "title", label: tr("Idee"), required: true }, { key: "note", label: tr("Notiz"), type: "textarea" }], {}, (v) => {
    const idea = { id: uid(), plan: "", done: false, ...v };
    state.ideas.push(idea);
    planIdea(idea);
  }, null, tr("Zur Tafel"))]]);
const editPlan = (plan) => form(tr("Plan bearbeiten"), [{ key: "title", label: tr("Titel"), required: true }], plan, ({ title }) => { (byId(state.plans, plan.id) || plan).title = title; commit(); }, (close) => removePlan(plan, close));
/** An idea can outlive its plan, so it is only offered. */
const removePlan = (plan, close) => remove("plans", [plan], () => { close?.(); leaveBoard(); openPlan = null; }, { ideas: state.ideas.filter((t) => t.id === plan.ideaId) });
const removeStep = (plan, note, close) => remove("notes", [note], () => { close?.(); L.removeNote(plan, note.id); });
const planMenu = (plan, anchor) => menu(anchor, [["planung", tr("Öffnen"), () => showPlan(plan)],
  ["pen", tr("Name ändern"), () => form(tr("Name ändern"), [{ key: "title", label: tr("Titel"), required: true }], plan, ({ title }) => { (byId(state.plans, plan.id) || plan).title = title; commit(); })],
  ["ideen", tr("Mit Claude planen"), () => claudeForPlan(plan)], ["bin", tr("Löschen"), () => removePlan(plan), "danger"]]);
const editNote = (plan, note) => form(tr("Schritt bearbeiten"), [
  { key: "title", label: tr("Schritt"), required: true },
  { key: "note", label: tr("Notiz"), type: "textarea", rows: 4 },
  { key: "minutes", label: tr("Dauer in Minuten"), type: "number", min: 0, max: 10000 },
  { key: "color", label: tr("Farbe"), options: COLORS() },
], note, (v) => {
  for (const key of L.ENTRIES) for (const x of state[key]) if (x.stepId === note.id && x.title === note.title) x.title = v.title;
  Object.assign(plan.notes.find((n) => n.id === note.id) || note, v);
  commit();
}, (close) => removeStep(plan, note, close));
function claudeForPlan(plan) {
  const idea = byId(state.ideas, plan.ideaId);
  if (idea) { askClaude(idea); return; }
  const prompt = L.ideaPrompt({ title: plan.title, id: plan.id, note: "" }, L.PLAN_PROMPTS[language()], language());
  if (prompt) openClaude(prompt); else toast(tr("Der Titel ist zu lang für Claude."));
}
/** One finished plan to look at. It comes only once, so it stays away after deleting it. */
function addExample() {
  const step = (id, title, note, minutes, color, done = false) => ({ id, title, note, minutes, color, done });
  const plan = { id: "example", title: tr("Beispielplan"), ideaId: "", style: inDesign() ? "app" : "glas", notes: [
    step("thema", tr("Thema aussuchen"), tr("Erledigte Schritte hakst du ab."), 30, "lila", true),
    step("quellen", tr("Quellen suchen"), tr("Diese drei Schritte gehen parallel."), 90, "blau", true),
    step("gliederung", tr("Gliederung schreiben"), "", 60, "gelb"),
    step("termin", tr("Sprechstunde ausmachen"), "", 10, "rosa"),
    step("text", tr("Ersten Entwurf schreiben"), tr("Wartet, bis alles davor fertig ist."), 240, "gelb"),
    step("lesen", tr("Gegenlesen lassen"), "", 45, "rosa"),
    step("abgabe", tr("Abgeben"), "", 15, "gruen"),
  ], links: [["thema", "quellen"], ["thema", "gliederung"], ["thema", "termin"], ["quellen", "text"], ["gliederung", "text"], ["termin", "text"], ["text", "lesen"], ["lesen", "abgabe"]].map(([from, to]) => ({ from, to })) };
  L.placeNotes(plan);
  state.plans.unshift(plan);
  state.settings.exampleShown = true;
  dirty = true;
  setTimeout(flush);
}
// Undo: what the wall looked like before, for as long as the app is open.
const pasts = new Map();
const wallOf = ({ notes, links, stickies, form }) => JSON.stringify({ notes, links, stickies, form });
function track(plan) {
  if (boardWriting()) return; // an empty note that is just being written is no state to return to
  const now = wallOf(plan), past = pasts.get(plan.id);
  if (!past) pasts.set(plan.id, { now, undo: [], redo: [] });
  else if (past.now !== now) { past.undo = [...past.undo.slice(-80), past.now]; past.redo = []; past.now = now; }
}
function step(plan, from, to) {
  const past = pasts.get(plan.id);
  if (!past?.[from].length) { toast(tr("Hier geht es nicht weiter.")); return; }
  past[to].push(past.now);
  past.now = past[from].pop();
  const was = new Map(plan.notes.map((n) => [n.id, n.done]));
  Object.assign(plan, { form: undefined, ...JSON.parse(past.now) });
  for (const n of plan.notes) if (was.has(n.id) && was.get(n.id) !== n.done) L.followStep(state, n, today());
  commit();
}
document.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase(), plan = view === "planung" && !study && byId(state?.plans || [], openPlan);
  if (!plan || !(e.ctrlKey || e.metaKey) || !["z", "y"].includes(key) || document.querySelector("dialog[open]") || document.activeElement?.matches("textarea, input:not([type=checkbox])")) return;
  e.preventDefault();
  if (key === "y" || e.shiftKey) step(plan, "redo", "undo"); else step(plan, "undo", "redo");
});
let wide = false, padTimer;
/** Only the wall on the whole screen. Without permission for that it at least fills the window. */
function setWide(on) {
  wide = on;
  document.body.classList.toggle("wide", on);
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (on || ["planung", "ideen"].includes(view)) setTimeout(() => { if (!boardBusy() && !document.querySelector("dialog[open]")) render(); });
}
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && wide) setWide(false); });
function viewPlanning() {
  const plan = byId(state.plans, openPlan);
  if (!plan) {
    if (!state.settings.exampleShown) addExample();
    return [head(tr("Planung"), btn(tr("Plan aus Idee"), planFromIdea), btn(tr("Neuer Plan"), newPlan, "main")),
      state.plans.length ? h("div", { class: "plans" }, [...state.plans].reverse().map((p) => {
        L.placeNotes(p);
        const done = p.notes.filter((n) => n.done).length;
        const open = btn([p.notes.length + p.stickies.length ? thumbnail(p) : h("span", { class: "thumb" }), h("b", null, p.title), h("small", { class: "num" }, [tr("{a} von {b} Schritten", { a: done, b: p.notes.length }), byId(state.ideas, p.ideaId) && tr("aus einer Idee")].filter(Boolean).join(" · ")), bar(done, p.notes.length)], () => showPlan(p), "card");
        const dots = iconBtn("dots", tr("Optionen für {name}", { name: p.title }), () => planMenu(p, dots), "round dots");
        return h("div", { class: "planbox", oncontextmenu: (e) => { e.preventDefault(); planMenu(p, dots); } }, open, dots);
      })) : panel(null, empty("planung", tr("Hier planst du mit Notizzetteln an einer Tafel. Du verbindest Schritte nacheinander oder nebeneinander und siehst, was als Nächstes dran ist.")))];
  }
  if (L.placeNotes(plan)) { dirty = true; setTimeout(flush); } // steps from an agent come without a place
  track(plan);
  const tick = (n) => { L.followStep(state, n, today()); commit(); };
  const wall = board(plan, { save: commit, undo: () => step(plan, "undo", "redo"), redo: () => step(plan, "redo", "undo"), record: () => track(plan), edit: (n) => editNote(plan, n), toast, uid,
    remove: (n) => removeStep(plan, n), tick });
  const tools = side(plan, wall, { save: commit, toast, colors: COLORS(),
    keep: () => { dirty = true; clearTimeout(padTimer); padTimer = setTimeout(flush, 700); },
    schedule: (n) => editBlock(null, today(), { title: n.title, minutes: Math.min(720, Math.max(5, n.minutes || 45)), planId: plan.id, stepId: n.id }), tick,
    when: (n) => state.blocks.filter((b) => b.stepId === n.id && !b.done).map((b) => shortDay(b.date)).sort()[0] });
  return [head(plan.title, iconBtn("left", tr("Alle Pläne"), () => { leaveBoard(); openPage(() => { openPlan = null; }); }, "round"), btn(tr("Bearbeiten"), () => editPlan(plan)),
    btn(tr("Mit Claude planen"), () => claudeForPlan(plan)), btn(tr("Neuer Schritt"), () => wall.addInView(), "main"), tools.button,
    iconBtn("full", wide ? tr("Vollbild beenden") : tr("Vollbild"), () => setWide(!wide), "round end")), h("div", { class: "wallrow" }, wall, tools.el)];
}

const workTime = () => L.WORK.join("–");
/** The one switch of the work mode; it stands above the week and in the settings. */
const workSwitch = () => h("input", { type: "checkbox", role: "switch", name: "work", checked: state.settings.work, onchange: (e) => setSetting("work", e.target.checked) });

function viewWeek() {
  const days = Array.from({ length: 7 }, (_, i) => L.addDays(week, i));
  const late = state.blocks.filter((b) => !b.done && b.date < today() && !(b.goalId && b.date < L.monday(today()))); // weekly goals start anew every week
  const move = (n) => () => { week = L.addDays(week, n); render(); }, goalful = ["sport", "sprachen", "buecher"].some(uses);
  return [
    head(tr("{a} bis {b}", { a: fmt(days[0], { day: "numeric", month: "short" }), b: fmt(days[6], { day: "numeric", month: "short", year: "numeric" }) }),
      h("div", { class: "segment" }, iconBtn("left", tr("Vorige Woche"), move(-7), "round"), btn(tr("Diese Woche"), () => { week = L.monday(today()); render(); scrollToNow(); }), iconBtn("right", tr("Nächste Woche"), move(7), "round")),
      h("label", { class: "worksw", title: tr("Montag bis Freitag, {time}", { time: workTime() }) }, tr("Arbeitsmodus"), workSwitch()),
      btn(tr("Kalender"), calendarDialog),
      btn(tr("Neuer Termin"), () => editBlock(null, days.includes(today()) ? today() : days[0]), "main")),
    late.length > 0 && h("div", { class: "panel row" }, h("p", { class: "grow" }, tr(late.length === 1 ? "{n} alter Termin ist noch offen." : "{n} alte Termine sind noch offen.", { n: late.length })),
      btn(tr("Auf heute verschieben"), () => { late.forEach((b) => { b.date = today(); }); commit(); })),
    goalful ? dragging(sportApp, h("div", { class: "weekwrap" }, weekGrid(days), weekPad(sportApp, week)), week) : weekGrid(days),
  ];
}
/** The week over 24 hours: what has no time stands above, the rest where it happens. */
let taskDay;
function weekGrid(days) {
  const tickBlock = (b) => h("input", { type: "checkbox", checked: b.done, "aria-label": tr("{name} erledigt", { name: b.title }), onchange: (e) => tickSession(b, e.target.checked) });
  const name = (text, onclick) => h("button", { type: "button", onclick }, text);
  const block = (b) => h("div", { class: `block ${b.area ? `goal c-${appOf(b.area)}` : ""} ${b.done ? "done" : ""}`, "data-block": b.id }, name(b.title, () => (b.area ? openSession(sportApp, b) : editBlock(b))), h("label", { class: "soft" }, tickBlock(b), L.fromTo(b) || short(b.minutes)));
  const event = (e) => h("div", { class: "block event" }, name(e.title, () => removeEvent(e)), h("div", { class: "soft" }, eventTime(e)));
  const sport = (x) => h("div", { class: `block sport ${x.workout ? "done" : ""}` }, name(sportName(x), () => openSport(sportApp, x, x.date)), h("div", { class: "soft" }, L.fromTo(x) || (x.minutes ? short(x.minutes) : "")));
  const training = (day) => (uses("sport") ? sportOn(state, day).filter((x) => !x.block).map((x) => ({ ...x, date: day })) : []);
  const untimed = (x) => L.minuteOf(x.time) === null;
  const place = (el, top, bottom) => { el.style.top = `${(top / L.DAY) * 100}%`; el.style.height = `${((bottom - top) / L.DAY) * 100}%`; return el; };
  const tasks = (day) => uses("todos") ? state.todos.filter((t) => t.due === day) : [];
  const selected = taskDay === undefined ? today() : taskDay;
  const strip = h("div", { class: "task-strip", id: "task-strip" });
  const toggle = (day) => {
    taskDay = selected === day ? null : day;
    render();
  };
  if (days.includes(selected) && tasks(selected).length) strip.append(
    h("b", null, shortDay(selected)),
    ...tasks(selected).map((t) => h("div", { class: `block todo ${t.done ? "done" : ""}` }, tick(t), name(t.title, () => editTodo(t)))));
  const top = (day) => {
    const items = tasks(day);
    const blocks = dayBlocks(day);
    return h("div", { class: `daytop ${day === today() ? "today" : ""}`, "data-day": day },
      h("header", null, h("span", { class: "soft" }, fmt(day, { weekday: "short" })), h("h2", { class: "num" }, String(Number(day.slice(8)))), h("span", { class: "soft sum num" }, blocks.length ? short(sum(blocks, "minutes")) : "")),
      h("div", { class: "untimed" }, state.deadlines.filter((d) => d.due === day && !d.done).map((d) => h("div", { class: "block due" }, name(tr("Fällig: {name}", { name: d.title }), () => editDeadline(d)))),
        items.length > 0 && btn(many(items.length, "To-do", "To-dos"), () => toggle(day), "task-count", {
          id: "tasks-" + day, "aria-controls": "task-strip", "aria-expanded": String(day === selected) }),
        uses("buecher") && state.books.filter((b) => b.target === day && b.status !== "fertig").map((b) => h("div", { class: "block book" }, name(tr("Fertig lesen: {name}", { name: b.title }), () => editBook(b)))),
        dayEvents(day).filter(untimed).map(event), training(day).filter(untimed).map(sport), blocks.filter(untimed).map(block)),
      iconBtn("plus", tr("Lerntermin am {day}", { day: shortDay(day) }), () => editBlock(null, day)));
  };
  const column = (day) => {
    const work = L.worksOn(state.settings, day) && L.WORK.map(L.minuteOf);
    const parts = [...state.events.map((x) => [x, event]), ...state.blocks.map((x) => [x, block]), ...[L.addDays(day, -1), day].flatMap(training).map((x) => [x, sport])].map(([x, draw]) => ({ x, draw, ...L.partOn(day, x) })).filter((p) => p.start !== undefined);
    const el = h("section", { class: "day", "data-day": day, "aria-label": shortDay(day), onclick: (e) => {
      if (e.target !== el && !e.target.closest(".work")) return;
      const box = el.getBoundingClientRect(), at = Math.min(47, Math.max(0, Math.floor(((e.clientY - box.top) / box.height) * 48)));
      editBlock(null, day, { time: `${String(Math.floor(at / 2)).padStart(2, "0")}:${at % 2 ? "30" : "00"}` });
    } },
      work && place(h("div", { class: "block work" }, h("b", null, tr("Arbeit")), h("div", { class: "soft num" }, workTime())), ...work),
      day !== today() && days.includes(today()) && h("div", { class: "nowfaint", "aria-hidden": "true" }), // the line of today goes on through the week, behind the entries
      L.sideBySide(parts).map((p) => {
        const part = place(p.draw(p.x), p.top, p.bottom), inset = work && p.top < work[1] && p.bottom > work[0] ? 16 : 0;
        part.title = [p.x.kind ? sportName(p.x) : p.x.title, L.fromTo(p.x), p.x.minutes && short(p.x.minutes)].filter(Boolean).join(" · ");
        part.classList.toggle("flat", p.bottom - p.top < 55);
        part.style.setProperty("--lines", Math.max(1, Math.floor((((p.bottom - p.top) / 60) * 46 - 26) / 17.6))); // the tick and the time below always keep their place
        part.classList.toggle("slim", p.lanes > 1);
        part.style.left = `calc(3px + ${inset}px + (100% - ${6 + inset}px) * ${p.lane / p.lanes})`;
        part.style.width = `calc((100% - ${6 + inset}px) / ${p.lanes} - 1px)`;
        return part;
      }),
      day === today() && h("div", { class: "now", "aria-hidden": "true" }));
    return el;
  };
  const hours = Array.from({ length: 23 }, (_, i) => { const el = h("span", { "data-minute": (i + 1) * 60 }, `${String(i + 1).padStart(2, "0")}:00`); el.style.top = `${((i + 1) / 24) * 100}%`; return el; });
  const grid = h("div", { class: "week", tabindex: "0", role: "region", "aria-label": tr("Wochenplan") }, h("div", { class: "weektop" }, h("div", { class: "corner" }), days.map(top), strip),
    h("div", { class: "hours num", "aria-hidden": "true" }, hours, days.includes(today()) && h("b", { class: "nowtime" })), days.map(column));
  showNow(grid);
  return grid;
}
/** The red line stands where the day is right now. */
function showNow(root = $("main")) {
  const d = new Date(), now = d.getHours() * 60 + d.getMinutes(), label = root.querySelector(".nowtime");
  if (!label) return;
  label.textContent = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  for (const el of root.querySelectorAll(".now, .nowfaint, .nowtime")) el.style.top = `${(now / L.DAY) * 100}%`;
  for (const el of root.querySelectorAll("[data-minute]")) el.classList.toggle("hidden", Math.abs(el.dataset.minute - now) < 18);
}
/** Scroll the week so that the current time is in the upper middle. */
function scrollToNow() {
  const grid = $("main").querySelector(".week"), day = grid?.querySelector(".day");
  if (!day) return;
  const d = new Date(), head = grid.querySelector(".weektop").offsetHeight;
  grid.scrollTop = ((d.getHours() * 60 + d.getMinutes()) / L.DAY) * day.offsetHeight - (grid.clientHeight - head) * 0.4;
  const now = grid.querySelector(".now")?.parentElement; // on a narrow window today may be out of sight
  if (now) grid.scrollLeft = now.offsetLeft - grid.querySelector(".hours").offsetWidth - Math.max(0, grid.clientWidth - now.offsetWidth * 7) / 2;
}

// ---- Appointments from Apple Calendar ----
const dayEvents = (day) => state.events.filter((e) => e.date === day).sort((a, b) => a.time.localeCompare(b.time));
const eventTime = (e) => (L.fromTo(e) || tr("ganztägig"));
function removeEvent(e) {
  ask(tr("„{name}“ entfernen?", { name: e.title }), tr("Der Termin verschwindet nur hier. In deinem Apple Kalender bleibt er."), tr("Entfernen"), () => {
    state.events = state.events.filter((x) => x !== e);
    commit();
  });
}
/** source "link" replaces everything read from the link before; a file replaces events it contains. */
function takeCalendar(text, source) {
  const { events, partial } = importIcs(text, L.addDays(today(), -7), L.addDays(today(), 365), tr("Ohne Titel"));
  const uids = new Set(events.map((e) => e.uid));
  state.events = [...state.events.filter((e) => !uids.has(e.uid) && !(source === "link" && e.source === "link")),
    ...events.map((e) => ({ ...e, source }))];
  commit();
  toast([tr("{n} Kalendertermine übernommen.", { n: events.length }), partial > 0 && tr("{n} Einträge ließen sich nur zum Teil oder gar nicht lesen.", { n: partial })].filter(Boolean).join(" "));
}
async function fromLink(url) {
  if (!url && state.calendarUrl) { state.calendarUrl = ""; commit(); toast(tr("Der Link ist gelöscht.")); return; }
  toast(tr("Kalender wird geladen …"));
  try {
    const res = await fetch("api/calendar", { method: "POST", body: JSON.stringify({ url }) });
    if (res.status === 400) { toast(tr("Das ist kein iCloud-Kalenderlink. Er beginnt mit webcal:// und enthält icloud.com.")); return; }
    if (!res.ok) throw new Error();
    state.calendarUrl = url;
    takeCalendar((await res.json()).text, "link");
  } catch { toast(tr("Der Kalender ließ sich nicht laden. Prüfe das Internet und ob der Kalender noch als öffentlich geteilt ist.")); }
}
function calendarDialog() {
  const dlg = $("dialog");
  const link = h("input", { value: state.calendarUrl, placeholder: "webcal://p01-caldav.icloud.com/published/…", "aria-label": tr("iCloud-Kalenderlink") });
  const file = fileBtn(tr("Datei wählen"), ".ics,text/calendar", async (chosen) => {
    try { takeCalendar(await chosen.text(), "file"); dlg.close(); } catch { toast(tr("Das ist keine Kalenderdatei (.ics).")); }
  });
  dlg.replaceChildren(h("h2", { id: "dialog-title" }, tr("Apple Kalender")),
    h("p", { class: "soft small" }, tr("Termine aus einer Datei holen (.ics)")), h("div", { class: "line" }, file),
    h("form", { onsubmit: (e) => { e.preventDefault(); dlg.close(); fromLink(link.value.trim()); } },
      h("label", null, tr("Oder über einen iCloud-Link"), link),
      h("p", { class: "soft small" }, tr("iPhone: Kalender öffnen, unten „Kalender“, beim gewünschten Kalender auf das i, „Öffentlicher Kalender“ einschalten und den Link kopieren. Wer den Link kennt, kann diesen Kalender lesen.")),
      h("div", { class: "line" }, h("button", null, tr("Vom Link laden")))),
    h("hr"), h("p", { class: "soft small" }, tr("Deine offenen Lerntermine und Deadlines als Kalenderdatei. Schick sie dir per Mail und öffne sie auf dem iPhone, oder öffne sie am Mac.")),
    h("div", { class: "line" }, btn(tr("Für Apple Kalender speichern"), () => { download(`know-what-${today()}.ics`, exportIcs(state, today(), new Date(), tr), "text/calendar"); dlg.close(); }, "main")),
    h("div", { class: "foot" }, (state.events.length > 0 || state.calendarUrl) && btn(tr("Geholte Termine entfernen"), () => ask(tr("Geholte Termine entfernen?"), tr("In deinem Apple Kalender bleiben sie. Der gespeicherte iCloud-Link wird hier auch gelöscht."), tr("Entfernen"), () => { state.events = []; state.calendarUrl = ""; dlg.close(); commit(); }), "quiet danger"),
      h("span"), btn(tr("Schließen"), () => dlg.close())));
  dlg.showModal();
}

// ---- Languages: words come back in growing intervals, and the answer is typed ----
let openDeck = null;
// A course is a file next to the app; what you learn from it goes into the normal trainer.
const COURSES = { chinesisch: { file: "kurs-chinesisch.json", lang: "zh-CN" }, japanisch: { file: "kurs-japanisch.json", lang: "ja-JP" }, italienisch: { file: "kurs-italienisch.json", lang: "it-IT" } };
const courses = {};
let openCourse = null, openLesson = null, openTopic = null; // a topic is a number in a course and a name in an own list; { signs: 0 } is a part of the script
let courseTab = "themen";
const openPage = (change) => { change(); render(); enter(); };
const courseDeck = (id) => state.decks.find((d) => d.course === id);
const meaning = (row, at) => row[language() === "de" ? at : at + 1];
const LEVEL_TEXT = () => ({ A1: tr("Einstieg"), A2: tr("Grundlagen"), B1: tr("Mittelstufe"), B2: tr("Gute Mittelstufe"), C1: tr("Fortgeschritten"), C2: tr("Sehr weit fortgeschritten") });
const lessonTitle = (n) => tr("Lektion {n}", { n: n + 1 });
async function loadCourse(id) {
  try {
    if (!courses[id]) {
      const res = await fetch(COURSES[id].file);
      if (!res.ok) throw new Error(res.status);
      courses[id] = await res.json();
    }
  } catch { toast(tr("Der Kurs lässt sich nicht öffnen.")); return null; }
  const deck = courseDeck(id), bare = deck && state.cards.filter((c) => c.deckId === deck.id && !c.group);
  if (bare?.length) { // cards from before there were topics
    const topic = new Map(L.newCards(courses[id], courses[id].woerter, [], deck.id, language()).map((c) => [c.front, c.group]));
    for (const c of bare) if (topic.get(c.front)) { c.group = topic.get(c.front); dirty = true; }
    flush();
  }
  return courses[id];
}
/** Where the learner is. If that has changed while a file was loading, the page they are on now stays. */
const where = () => [view, openCourse, openDeck, openLesson, openTopic, playing(), Boolean(study), Boolean(document.querySelector("dialog[open]"))].join();
async function startCourse(id) {
  const from = where(), course = await loadCourse(id);
  if (!course || where() !== from) return;
  openPage(() => { openCourse = id; openLesson = openTopic = null; });
  if (!courseDeck(id)) courseSetup(course);
}
/** The words of a language. The signs of its script are cards too, but no words. */
const wordCards = (deckId) => state.cards.filter((c) => c.deckId === deckId && !c.sign);
const wordsOf = (id) => new Map(wordCards(courseDeck(id)?.id).map((c) => [c.front, c]));
// How to learn is kept with the language, so the trainer follows it too.
// In the data "pinyin" means only the reading and "zeichen" only the script, for every language.
const SCRIPTS = (lang) => ({ pinyin: [["beides", tr("Beides")], ["pinyin", tr("Pinyin")], ["zeichen", tr("Zeichen")]], kana: [["beides", tr("Beides")], ["pinyin", tr("Nur Lesung")], ["zeichen", tr("Nur Schrift")]] })[L.readingKind(lang)];
const STYLES = () => [["romaji", tr("Rōmaji")], ["kana", tr("Kana")]]; // how a Japanese reading is written
/** Lists of one's own keep the reading as it was written. */
const styleOf = (deck) => (deck?.course && L.readingKind(deck.lang) === "kana" ? deck.reading || "romaji" : "");
const courseStyle = (id) => styleOf(courseDeck(id) || { course: id, lang: COURSES[id].lang });
const readingLang = (reading, lang) => (L.readingKind(lang) !== "kana" ? null : L.hasKana(reading) ? "ja" : "ja-Latn");
/** What stands under a word; nothing if it would say the same again. */
const under = (reading, text) => (reading.replace(/\s/g, "") === text.replace(/\s/g, "") ? "" : reading);
/** Text in the app's language with Japanese in it: that part gets its own fonts. */
const mixed = (text, lang) => (L.readingKind(lang) !== "kana" ? text : text.split(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+)/u).map((x, i) => (i % 2 ? h("span", { lang: "ja" }, x) : x)));
const scriptOf = (id) => courseDeck(id)?.script || "beides";
const perWeekOf = (id) => courseDeck(id)?.perWeek || 5;
function setupDeck(course, values = {}) {
  if (!courseDeck(course.id)) state.decks.push({ id: uid(), name: "", lang: course.sprache, level: "A1", mode: "mix", course: course.id, script: "beides", perWeek: 5 });
  return Object.assign(courseDeck(course.id), values);
}
const pick = (course, key, name, options, now) => h("div", { class: "segment script", role: "group", "aria-label": name }, options.map(([value, text]) =>
  btn(text, () => { setupDeck(course, { [key]: value }); commit(); }, null, { "aria-pressed": String(now === value) })));
const scriptPicker = (course) => { const options = SCRIPTS(course.sprache), style = courseStyle(course.id);
  return options && [pick(course, "script", tr("Was willst du lernen?"), options, scriptOf(course.id)), style && pick(course, "reading", tr("Lesung schreiben als"), STYLES(), style)]; };
const courseSetup = (course) => form(tr("Wie willst du lernen?"), [
  { key: "perWeek", label: tr("Wie oft pro Woche?"), options: [1, 2, 3, 4, 5, 6, 7].map((n) => [String(n), tr("{n}-mal", { n })]) },
  ...(SCRIPTS(course.sprache) ? [{ key: "script", label: tr("Was willst du lernen?"), options: SCRIPTS(course.sprache) }] : []),
  ...(courseStyle(course.id) ? [{ key: "reading", label: tr("Lesung schreiben als"), options: [["romaji", "Rōmaji (a, i, u)"], ["kana", "Kana (あ, い, う)"]] }] : []),
], { perWeek: String(perWeekOf(course.id)), script: scriptOf(course.id), reading: courseStyle(course.id) }, (v) => { setupDeck(course, { ...v, perWeek: Number(v.perWeek) }); commit(); });
// ---- Learning: pick a language, pick a topic, go ----
/** cards() gives the cards to choose from, prepare() may add new ones first. */
function learn(cards, prepare) {
  prepare?.();
  const queue = L.pickedQueue(cards(), today());
  if (!queue.length) { toast(tr("Hier ist für heute alles gelernt.")); return; }
  const more = () => cards().some((c) => !c.due) || Boolean(prepare?.(true));
  begin(queue, more, () => learn(cards, prepare));
}
/** Words of a course: the next ones become cards just before they are learned. */
function learnWords(course, words) {
  const deck = setupDeck(course), names = new Set(words.map(([w]) => w));
  learnFresh(() => wordCards(deck.id).filter((c) => names.has(c.front)), () => L.newCards(course, words, state.cards, deck.id, language()));
}
/** Signs of the script, in the same way. */
function learnSigns(course, n) {
  const deck = setupDeck(course), names = new Set(course.schrift[n][3].map(([x]) => x));
  learnFresh(() => signsOf(course, names), () => L.signCards(course, n, state.cards, deck.id, language()));
}
const signsOf = (course, names) => state.cards.filter((c) => c.sign && c.deckId === courseDeck(course.id)?.id && names.has(c.front));
function learnFresh(cards, news) {
  learn(cards, (justLook) => {
    const fresh = news();
    if (justLook) return fresh.length > 0;
    const room = Math.max(0, L.BATCH - cards().filter((c) => !c.due).length);
    state.cards.push(...fresh.slice(0, room).map((c) => ({ id: uid(), ...c })));
    commit();
    return true;
  });
}
const learnCards = (deckId, group) => learn(() => wordCards(deckId).filter((c) => (group === undefined || (c.group || "") === group)));
const topicName = (topic) => topic[{ de: 0, en: 1, es: 2 }[language()]];
const cardsOf = (words, byWord) => words.map(([w]) => byWord.get(w)).filter(Boolean);
const nextLesson = (course, byWord) => course.lektionen.findIndex((_, n) => L.lessonWords(course, n).some(([w]) => !byWord.has(w)));
/** The flag of a language, or a globe if it has none. */
const sign = (x) => flag(x.deck?.lang || COURSES[x.course]?.lang || "") || tile("sprachen");
const facts = (list) => h("div", { class: "facts" }, list.map(([n, name]) => h("p", null, h("b", { class: "num" }, n.toLocaleString(locale())), h("span", { class: "soft" }, name))));
/** Every language there is something for: own ones and ready-made courses not started yet. */
const allLanguages = () => [...state.decks.map((deck) => ({ deck, course: deck.course, name: deckName(deck) })),
  ...Object.entries(COURSES).filter(([id]) => !courseDeck(id)).map(([id, c]) => ({ course: id, name: langName(c.lang) }))];
function learnLanguage() {
  const all = allLanguages();
  if (all.length === 1) { learnWhat(all[0]); return; }
  choose(tr("Welche Sprache?"), all.map((x) => [[sign(x), x.name], x.deck ? many(wordCards(x.deck.id).length, "Wort", "Wörter") : tr("Fertiger Kurs"), () => learnWhat(x)]));
}
async function learnWhat({ deck, course: id }) {
  const cards = deck ? wordCards(deck.id) : [];
  const due = deck ? state.cards.filter((c) => c.deckId === deck.id && c.due && c.due <= today()) : [], signs = due.some((c) => c.sign);
  const repeat = due.length > 0 && [tr("Wiederholen"), signs ? tr("{n} heute dran", { n: due.length }) : tr("{x} heute dran", { x: many(due.length, "Wort", "Wörter") }), () => begin(L.pickedQueue(due, today()))];
  if (id) {
    const course = await loadCourse(id);
    if (!course) return;
    const byWord = wordsOf(id), next = nextLesson(course, byWord);
    choose(tr("Was willst du lernen?"), [repeat,
      next >= 0 && [lessonTitle(next), tr("Die häufigsten Wörter zuerst"), () => learnWords(course, L.lessonWords(course, next))],
      ...course.themen.map((topic, n) => { const words = L.topicWords(course, n); return [topicName(topic), scoreBar(L.score(cardsOf(words, byWord)), words.length), () => learnWords(course, L.topicWords(course, n))]; })]);
    return;
  }
  const groups = [...L.byGroup(cards)];
  if (!cards.length) { openPage(() => { openDeck = deck.id; openTopic = null; }); toast(tr("Hier gibt es noch keine Wörter.")); return; }
  if (groups.length < 2) { learnCards(deck.id); return; }
  choose(tr("Was willst du lernen?"), [repeat, [tr("Alles der Reihe nach"), many(cards.length, "Wort", "Wörter"), () => learnCards(deck.id)],
    ...groups.map(([name, list]) => [name || tr("Ohne Thema"), many(list.length, "Wort", "Wörter"), () => learnCards(deck.id, name)])]);
}
/** Tiles for topics: [name, number of words, their cards, what a click opens]. */
const topicGrid = (list) => h("div", { class: "topics" }, list.map(([name, all, cards, onopen]) =>
  btn([h("b", null, name), scoreBar(L.score(cards), all)], onopen)));

const planCourse = (course) => {
  const byWord = wordsOf(course.id), name = langName(course.sprache);
  const ahead = (b) => b.course === course.id && !b.done && b.date >= today(); // a new plan takes the place of these
  const planned = new Set(state.blocks.filter((b) => b.course === course.id && b.done).map((b) => b.lesson));
  const open = course.lektionen.map((_, n) => n).filter((n) => !planned.has(n) && L.wordsState(L.lessonWords(course, n), byWord) === "neu");
  if (!open.length) { toast(tr("Du hast schon alle Lektionen angefangen.")); return; }
  form(tr("Lektionen einplanen"), [
    { key: "start", label: tr("Ab wann?"), type: "date", required: true },
    { key: "perWeek", label: tr("Wie oft pro Woche?"), type: "number", min: 1, max: 7, required: true },
    { key: "count", label: tr("Wie viele Lektionen?"), type: "number", min: 1, max: open.length, required: true },
    { key: "minutes", label: tr("Dauer in Minuten"), type: "number", min: 5, max: 720, required: true },
    { key: "time", label: tr("Uhrzeit (optional)"), type: "time" },
  ], { start: today(), perWeek: perWeekOf(course.id), count: Math.min(20, open.length), minutes: 30, time: "" }, (v) => {
    setupDeck(course, { perWeek: v.perWeek });
    state.blocks = state.blocks.filter((b) => !ahead(b));
    const days = L.lessonDays(v.start, v.perWeek, Math.min(v.count, open.length));
    state.blocks.push(...days.map((date, i) => ({ id: uid(), title: `${name}: ${lessonTitle(open[i])}`, date, time: v.time, minutes: v.minutes, deadlineId: "", done: false, course: course.id, lesson: open[i] })));
    commit();
    toast(tr("{x} im Wochenplan eingetragen.", { x: many(days.length, "Termin", "Termine") }));
  });
  if (state.blocks.some(ahead)) $("dialog").querySelector(".foot").before(h("p", { class: "soft" }, tr("Offene Kurs-Termine ab heute werden durch den neuen Plan ersetzt.")));
};
function viewCourse(course) {
  const byWord = wordsOf(course.id), states = course.lektionen.map((_, n) => L.wordsState(L.lessonWords(course, n), byWord));
  const deck = courseDeck(course.id), perWeek = perWeekOf(course.id), script = scriptOf(course.id), style = courseStyle(course.id), reads = L.readingKind(course.sprache);
  const known = course.woerter.filter(([w]) => byWord.get(w)?.interval >= L.KNOWN_DAYS).length;
  const left = states.filter((s) => s === "neu").length;
  const list = (from, to) => h("div", { class: "lessons" }, states.slice(from, to).map((s, i) => btn([h("b", { class: "num" }, String(from + i + 1)), h("span", { lang: script === "pinyin" && style ? readingLang(style === "kana" ? "あ" : "a", course.sprache) : course.sprache }, L.lessonWords(course, from + i).slice(0, 3).map(([w, reading]) => (script === "pinyin" && reading ? L.showReading(reading, w, style) : w)).join(reads ? " " : ", "))],
    () => openPage(() => { openLesson = from + i; }), s, { "aria-label": `${lessonTitle(from + i)}, ${{ neu: tr("neu"), dabei: tr("begonnen"), sitzt: tr("sitzt") }[s]}` })));
  const tabs = h("div", { class: "segment tabs", role: "group", "aria-label": tr("Ansicht") }, [["themen", tr("Themen")], ["lektionen", tr("Lektionen").replace(/^./, (x) => x.toUpperCase())]].map(([key, name]) =>
    btn(name, () => { courseTab = key; render(); }, null, { "aria-pressed": String(courseTab === key) })));
  return [head([flag(course.sprache), langName(course.sprache)], iconBtn("left", tr("Alle Sprachen"), () => openPage(() => { openCourse = null; }), "round"), langTabs(), btn(tr("Einplanen"), () => planCourse(course)),
    btn(tr("Lernen"), () => learnWhat({ deck, course: course.id }), "main")),
  panel(null, facts([[known, tr("sitzen")], [byWord.size, tr("begonnen")], [course.woerter.length, tr("insgesamt")]]),
    scoreBar(L.score([...byWord.values()]), course.woerter.length),
    h("div", { class: "line" }, ...(scriptPicker(course) || []), btn(tr("{n}-mal pro Woche", { n: perWeek }), () => courseSetup(course)), deck && btn(tr("Meine Wörter"), () => openPage(() => { openDeck = deck.id; openCourse = null; }))),
    left > 0 && h("p", { class: "soft hintline" }, tr("Noch {x}. In diesem Tempo bist du etwa im {month} durch.", { x: many(left, "Lektion", "Lektionen"), month: fmt(L.lessonDays(today(), perWeek, left).at(-1), { month: "long", year: "numeric" }) })),
    language() === "es" && h("p", { class: "soft" }, tr("Die Bedeutungen gibt es auf Deutsch und Englisch."))),
  course.schrift?.length > 0 && panel(tr("Schrift lernen"), h("p", { class: "soft" }, tr("Lern zuerst diese Zeichen, dann kannst du jede Lesung selbst sprechen. Das kleine っ und den Strich ー erklärt Lektion 1 unter „Aussprache“.")), topicGrid(course.schrift.map((part, n) => { const names = new Set(part[3].map(([x]) => x)); return [topicName(part), names.size, signsOf(course, names), () => openPage(() => { openTopic = { signs: n }; })]; }))),
  h("div", { class: "tabline" }, tabs, h("p", { class: "soft" }, courseTab === "themen" ? tr("Nach Lebensbereichen sortiert, such dir etwas aus.") : tr("Die häufigsten Wörter zuerst, mit Satzbau und Beispielen."))),
  ...(courseTab === "themen" ? [topicGrid(course.themen.map((topic, n) => { const words = L.topicWords(course, n); return [topicName(topic), words.length, cardsOf(words, byWord), () => openPage(() => { openTopic = n; })]; }))]
    : [...L.lessonLevels(course).map(([name, from, to]) => { const words = course.woerter.slice(course.lektionen[from].von, course.lektionen[to - 1].bis);
      return panel([h("span", { class: "level" }, name), " ", LEVEL_TEXT()[name]], h("p", { class: "soft" }, tr("Lektion {a} bis {b}", { a: from + 1, b: to }), " · ", many(words.length, "Wort", "Wörter")), scoreBar(L.score(cardsOf(words, byWord)), words.length), list(from, to)); }),
    panel(tr("Extra für Alltag und Reise"), list(course.grund, states.length)),
    h("p", { class: "soft" }, tr("Die Niveaus richten sich nach der Zahl der Wörter. Sie sind eine grobe Orientierung, keine Prüfung."))]),
  h("p", { class: "soft sources" }, ...(course.quellen ? [course.quellen[language()]] : [tr("Aus Filmen, Chats und Alltagssätzen ausgezählt. In Alltags-Chats decken die Wörter rund 79 % ab."), " ", tr("Ausgezählt wurden OpenSubtitles, LCCC, Tatoeba, TED und Project Gutenberg.")]), " ", ...courseSources(course.id))].filter(Boolean);
}
const peekName = (style) => (style === "romaji" ? tr("Rōmaji zeigen") : style === "kana" ? tr("Kana zeigen") : tr("Pinyin zeigen"));
/** A line with word, reading and meaning, shown the way the learner chose. */
function courseRow(course, text, kana, back, card) {
  const script = scriptOf(course.id), style = courseStyle(course.id), reading = L.showReading(kana, text, style), only = script === "pinyin" && reading, below = !only && under(reading, text), lang = readingLang(reading, course.sprache);
  const hidden = () => { const line = h("p", { class: "reading", lang }, btn(peekName(style), () => line.replaceChildren(reading), "peek", { lang: lang && language() })); return line; };
  return h("div", { class: "row" }, h("div", { class: "grow" }, h("h3", { lang: only ? lang || "zh-Latn" : course.sprache }, only || text), below && (script === "beides" ? h("p", { class: "reading", lang }, reading) : hidden()), h("p", { class: "soft" }, back)),
    card && h("span", { class: "tag" }, card.interval >= L.KNOWN_DAYS ? tr("sitzt") : tr("begonnen")),
    iconBtn("sound", tr("{name} vorlesen", { name: text }), () => speak(text, course.sprache)));
}
/** A part of the script as a chart; signs learned already are marked. */
function viewSigns(course) {
  const [, , , signs] = course.schrift[openTopic.signs], mine = new Map(signsOf(course, new Set(signs.map(([x]) => x))).map((c) => [c.front, c]));
  return [head(topicName(course.schrift[openTopic.signs]), iconBtn("left", tr("Zurück"), () => openPage(() => { openTopic = null; }), "round"), btn(tr("Lernen"), () => learnSigns(course, openTopic.signs), "main")),
    panel(null, scoreBar(L.score([...mine.values()]), signs.length), h("div", { class: "signchart" }, signs.map(([sign, sound]) => { const c = mine.get(sign);
      return btn([h("b", { lang: course.sprache }, sign), h("span", { lang: "ja-Latn" }, sound)], () => speak(sign, course.sprache), !c?.due ? null : c.interval >= L.KNOWN_DAYS ? "sitzt" : "dabei", { "aria-label": `${sound}, ${!c?.due ? tr("neu") : c.interval >= L.KNOWN_DAYS ? tr("sitzt") : tr("begonnen")}`, title: tr("Vorlesen") }); })))];
}
function viewTopic(course) {
  if (openTopic.signs !== undefined) return viewSigns(course);
  const words = L.topicWords(course, openTopic), byWord = wordsOf(course.id);
  return [head(topicName(course.themen[openTopic]), iconBtn("left", tr("Alle Themen"), () => openPage(() => { openTopic = null; }), "round"), ...(scriptPicker(course) || []), btn(tr("Lernen"), () => learnWords(course, words), "main")),
    h("section", { class: "panel words" }, words.map((w) => courseRow(course, w[0], w[1], meaning(w, 2), byWord.get(w[0]))))];
}
const soundsOf = (lang) => ({
  "zh-CN": [tr("Der Strich über dem Buchstaben ist der Ton: ā bleibt hoch, á steigt, ǎ ist tief, à fällt. Ohne Strich ist die Silbe kurz und leicht."), tr("Zwei tiefe Töne hintereinander: Der erste steigt. Nǐ hǎo klingt also wie ní hǎo. Auch 不 und 一 ändern ihren Ton je nach Wort danach.")],
  "ja-JP": [tr("Die fünf Vokale sind kurz und klingen immer gleich: a wie in „Mann“, i wie in „Kino“, u wie in „Mut“, aber mit lockeren Lippen, e wie in „Bett“, o wie in „Post“."),
    tr("Ein Strich macht den Vokal doppelt so lang, und das ändert das Wort: obasan ist die Tante, obāsan die Großmutter. In Katakana steht dafür ー: コーヒー ist kōhī."),
    tr("Das kleine っ ist eine kurze Pause vor dem nächsten Laut, in Rōmaji ein doppelter Buchstabe: kite heißt „komm“, kitte „Briefmarke“."),
    tr("Als Partikel liest man は wa, へ e und を o. Deshalb heißt こんにちは konnichiwa.")],
  "it-IT": [tr("c und g sind vor e und i weich: cena beginnt wie „tsch“, gelato wie „dsch“. Sonst sind sie hart: casa, gatto. Mit h bleiben sie auch vor e und i hart: chi, spaghetti."),
    tr("gn klingt wie in „Champagner“ (bagno), gli fast wie „lji“ (famiglia). Ein h am Anfang hört man nicht: ho."),
    tr("Doppelte Konsonanten spricht man deutlich länger: pala ist die Schaufel, palla der Ball."),
    tr("Betont wird meist die vorletzte Silbe: amico. Ein Akzent am Ende heißt, dass die letzte betont ist: città.")],
})[lang] || [];
/** The forms of a word, as a small table. */
function formTable(course, [word, forms]) {
  const w = course.woerter.find(([x]) => x === word), lang = course.sprache, script = scriptOf(course.id), style = courseStyle(course.id), only = script === "pinyin";
  const show = (text, kana) => { const reading = L.showReading(kana, text, style), below = script === "beides" && under(reading, text), as = readingLang(reading, lang);
    return only && reading ? h("span", { lang: as }, reading) : [h("span", { lang }, text), below && h("span", { class: "reading", lang: as }, " ", reading)].filter(Boolean); };
  return h("table", { class: "wordforms" }, h("caption", null, h("b", null, show(word, w?.[1])), w && h("span", { class: "soft" }, ` ${meaning(w, 2)}`)),
    h("tbody", null, forms.map(([de, en, es, form, kana]) => h("tr", null, h("th", { scope: "row" }, mixed({ de, en, es }[language()], lang)), h("td", null, show(form, kana))))));
}
function viewLesson(course) {
  const n = openLesson, les = course.lektionen[n], lang = course.sprache, last = course.lektionen.length - 1;
  const script = scriptOf(course.id), pinyin = script === "pinyin", style = courseStyle(course.id), kana = L.readingKind(lang) === "kana";
  const families = kana && pinyin ? [] : L.wordFamilies(course, n).filter(([, own]) => own || !pinyin); // a kanji sounds different in every word
  const plainText = (text) => (!pinyin ? mixed(text, lang) : kana ? mixed(L.inKana(course, text, style).text, lang) : L.inPinyin(course, text));
  /** Who learns Japanese cannot read a pattern yet. */
  const patternReading = (text) => { const { text: reading, whole } = L.inKana(course, text, style); return kana && script === "beides" && whole && under(reading, text) && h("p", { class: "reading", lang: readingLang(reading, lang) }, reading); };
  const row = (...line) => courseRow(course, ...line);
  return [head(n < course.grund ? [lessonTitle(n), " ", h("span", { class: "level" }, L.lessonLevel(course, n))] : lessonTitle(n), iconBtn("left", tr("Alle Lektionen"), () => openPage(() => { openLesson = null; }), "round"),
    n < last && btn(tr("Nächste Lektion"), () => openPage(() => { openLesson = n + 1; })), ...(scriptPicker(course) || []), btn(tr("Lernen"), () => learnWords(course, L.lessonWords(course, n)), "main")),
  n === 0 && panel(tr("Aussprache"), soundsOf(lang).map((text, i) => h("p", { class: i ? "soft" : null }, mixed(text, lang)))),
  h("div", { class: "two" },
    panel(tr("Neue Wörter"), course.woerter.slice(les.von, les.bis).map((w) => row(w[0], w[1], meaning(w, 2)))),
    h("div", { class: "stack" },
      les.muster.length > 0 && panel(tr("Satzbau"), les.muster.flatMap((m) => [h("p", { class: "pattern" }, plainText(m[0])), patternReading(m[0]), h("p", { class: "soft" }, plainText(meaning(m, 1))), row(m[3], m[4], meaning(m, 5))].filter(Boolean))),
      les.formen?.length > 0 && panel(tr("Formen"), les.formen.map((x) => formTable(course, x))),
      les.wendungen.length > 0 && panel(tr("So sagt man es"), les.wendungen.map((w) => row(w[0], w[1], meaning(w, 2)))),
      les.saetze.length > 0 && panel(tr("Sätze"), les.saetze.map((s) => row(s[0], s[1], [meaning(s, 2), " · ", away("Tatoeba", `https://tatoeba.org/sentences/show/${s[4]}`)]))),
      families.length > 0 && panel(tr("Wortfamilien"), families.map(([char, own, words]) => h("div", { class: "row" }, h("div", { class: "grow" }, h("h3", { lang }, own ? [pinyin ? own[1] : char, h("span", { class: "soft" }, ` ${meaning(own, 2)}`)] : char),
        words.map((w) => h("p", null, h("span", { lang: kana ? lang : null }, pinyin ? w[1] : w[0]), h("span", { class: "soft" }, ` ${script === "beides" ? `${L.showReading(w[1], w[0], style)} · ` : ""}${meaning(w, 2)}`)))))))))];
}

// ---- The game: the same words on a map (spiel.mjs has the rules, abenteuer.mjs the pictures) ----
const STORIES = { chinesisch: "spiel.json", japanisch: "spiel-japanisch.json", italienisch: "spiel-italienisch.json" };
const stories = {}; // loaded when they are first opened
/** The worlds for a course. Lists of one's own are played on the maps of the first story, without its characters. */
async function loadStory(id) {
  const key = STORIES[id] ? id : "chinesisch";
  try {
    if (!stories[key]) {
      const res = await fetch(STORIES[key]);
      if (!res.ok) throw new Error(res.status);
      const { welten } = await res.json();
      if (!welten?.length || !welten.every((w) => w.weg && w.stufen && w.figur && w.farbe)) throw new Error("incomplete");
      if (key === "chinesisch") welten.forEach((w, i) => { w.bild = String(i + 1); });
      stories[key] = welten;
    }
  } catch { toast(tr("Das Spiel lässt sich nicht öffnen.")); return null; }
  return stories[key];
}
const SIGNS = { "，": ", ", "。": ". ", "！": "! ", "？": "? " };
/** The Chinese story is written without Pinyin; it comes from the words of the course. */
const spoken = (course) => (text) => L.inPinyin(course, text).replace(/[，。！？]/g, (x) => SIGNS[x]).replace(/……/g, "… ").trim();
const playing = () => state.settings.langTab === "spiel";
const langTabs = () => h("div", { class: "segment tabs langtabs", role: "group", "aria-label": tr("Wie willst du lernen?") }, [["karten", tr("Karteikarten")], ["spiel", tr("Spiel")]].map(([key, name]) =>
  btn(name, async () => { if (key === "spiel" && (openCourse || openDeck) && !(await loadStory(openCourse))) return; state.settings.langTab = key; openLesson = openTopic = null; commit(); enter(); }, null, { "aria-pressed": String(playing() === (key === "spiel")) })));
const plainWord = (c) => ({ front: c.front, reading: c.reading || "", back: c.back });
/** The loudness in the game. It counts at once and is kept when the slider is let go. */
const gameSound = { get settings() { return state.settings; }, change: (patch, keep) => { Object.assign(state.settings, patch); setSound(state.settings); if (keep) { dirty = true; flush(); } } };
/** What the game needs to know about a language: a course brings all its words, a list of one's own the words in it. */
function gameOf({ deck, course: id }) {
  const own = stories[id], names = own?.map((w) => w.figur.name) || [], worlds = own ? told(own, id === "chinesisch" ? spoken(courses[id]) : () => "") : stories.chinesisch;
  const course = id && courses[id], lang = deck?.lang || COURSES[id]?.lang || "", find = (word) => { const d = id ? courseDeck(id) : deck; return d && wordCards(d.id).find((c) => c.front === word.front); };
  return {
    id: id || deck.id, lang, course, maps: worlds, story: own ? worlds : null, get game() { return state.game; }, script: (id ? scriptOf(id) : "") || "beides", today,
    words: course ? course.woerter.map((w) => ({ front: w[0], reading: w[1], back: meaning(w, 2) })) : wordCards(deck?.id).map(plainWord),
    reads: (reading, text) => names.reduce((s, n) => s.replace(new RegExp(`\\b${n}\\b`, "gi"), n), L.showReading(reading, text, id ? courseStyle(id) : "")), readsAs: (reading) => readingLang(reading, lang), hint: (word) => answerHint(word, lang),
    render, save: () => { dirty = true; flush(); },
    sound: gameSound,
    speak: (text) => lang && speak(text, lang), speakQuiet: (text) => lang && speak(text, lang, true), hasVoice: () => hasVoice(lang),
    weak: (word) => { const c = find(word); return !c?.due ? 1 : !c.interval ? 4 : c.due <= today() ? 3 : 1 / c.interval; },
    check: (typed, word, taught = []) => { const card = (x) => ({ ...x, deckId: "", id: x.front }); return L.checkWord(typed, card(word), taught.map(card), lang); }, // another word with the same meaning is right too
    rate: (word, result) => { // counts for the flashcards too, if the word is new there or due
      let card = find(word);
      if (!card && course) { const [fresh] = L.newCards(course, course.woerter.filter(([w]) => w === word.front), state.cards, setupDeck(course).id, language()); if (fresh) state.cards.push(card = { id: uid(), ...fresh }); }
      if (!card || card.due > today()) return;
      rateCard(card, result);
      dirty = true;
      flush();
    },
    answered, open: (el) => { watch.start(); $("main").className = "c-sprachen"; $("main").replaceChildren(el); $("main").scrollTop = 0; },
    close: () => { render(); enter(); },
  };
}
async function openGame(x) {
  const from = where();
  if (!(await loadStory(x.course)) || (x.course && !(await loadCourse(x.course))) || where() !== from) return;
  state.settings.langTab = "spiel";
  openPage(() => { openCourse = x.course || null; openDeck = x.course ? null : x.deck.id; openLesson = openTopic = null; });
}
function viewGame(x) {
  return [head([sign(x), x.name], iconBtn("left", tr("Alle Sprachen"), () => openPage(() => { openCourse = openDeck = null; }), "round"), langTabs()), ...mapPage(gameOf(x))];
}
function gameList() {
  return [head(tr("Sprachen"), langTabs()), h("div", { class: "two" }, allLanguages().map((x) => {
    const id = x.course || x.deck.id, stars = Object.keys(state.game).filter((k) => k.startsWith(`${id}:`)).reduce((n, k) => n + (state.game[k].stars || 0), 0);
    return h("section", { class: "panel lang" }, h("div", { class: "top" }, sign(x), h("div", { class: "grow" }, h("h2", null, x.name), h("p", { class: "soft" }, stars ? many(stars, "Stern", "Sterne") : tr("Noch nicht angefangen")))),
      h("div", { class: "line" }, btn(stars ? tr("Weiterspielen") : tr("Spiel starten"), () => openGame(x), "main")));
  })), h("p", { class: "soft" }, tr("Lauf über die Karte, lern in jedem Level ein paar Wörter und hol dir Sterne. Was du hier kannst, zählt auch bei den Karteikarten."))];
}

const underHead = ([top, ...page]) => [top, flameRow(), ...page];
function viewLanguages() {
  if (playing()) {
    const x = allLanguages().find((l) => (openCourse ? l.course === openCourse : openDeck && l.deck?.id === openDeck && !l.course));
    if (x && (x.course ? courses[x.course] && stories[STORIES[x.course] ? x.course : "chinesisch"] : stories.chinesisch)) return viewGame(x);
    return underHead(gameList());
  }
  if (openCourse) return openLesson !== null ? viewLesson(courses[openCourse]) : openTopic !== null ? viewTopic(courses[openCourse]) : viewCourse(courses[openCourse]);
  const deck = byId(state.decks, openDeck);
  if (deck) return viewDeck(deck);
  const someDue = state.cards.some((c) => c.due && c.due <= today() && byId(state.decks, c.deckId));
  return underHead([head(tr("Sprachen"), langTabs(), btn(tr("Importieren"), () => importCards()), btn(tr("Sprache hinzufügen"), addLanguage), btn(tr("Sprache lernen"), learnLanguage, someDue ? null : "main")),
    h("div", { class: "two langs" }, allLanguages().map((x) => {
      const cards = x.deck ? state.cards.filter((c) => c.deckId === x.deck.id) : [];
      return { x, cards, due: cards.filter((c) => c.due && c.due <= today()).length };
    }).sort((a, b) => (b.due > 0) - (a.due > 0)).map(({ x, cards, due }) => {
      return h("section", { class: "panel lang" },
        h("div", { class: "top" }, sign(x), h("div", { class: "grow" }, h("h2", null, x.name), h("p", { class: "soft" }, due > 0 ? tr("{n} heute dran", { n: due }) : x.course ? tr("Fertiger Kurs") : cards.length ? tr("Alles geübt") : tr("Noch keine Wörter"))), x.deck?.level && h("span", { class: "level" }, x.deck.level)),
        h("div", { class: "line" }, btn(tr("Lernen"), () => learnWhat(x), due > 0 ? "main" : null), btn(tr("Öffnen"), () => (x.course ? startCourse(x.course) : openPage(() => { openDeck = x.deck.id; openTopic = null; })))));
    })),
    weekGoals(sportApp, "sprachen")]);
}
function viewDeck(deck) {
  const all = wordCards(deck.id), groups = L.byGroup(all);
  const inside = openTopic !== null && groups.has(openTopic), cards = inside ? groups.get(openTopic) : all, tiles = groups.size > 1 && !inside;
  const back = inside ? iconBtn("left", tr("Alle Themen"), () => openPage(() => { openTopic = null; }), "round") : iconBtn("left", tr("Alle Sprachen"), () => openPage(() => { openDeck = openTopic = null; }), "round");
  return [head(inside ? openTopic || tr("Ohne Thema") : [flag(deck.lang || ""), deckName(deck)], back, !inside && langTabs(), !inside && btn(tr("Bearbeiten"), () => editDeck(deck)), !inside && btn(tr("Importieren"), () => importCards(deck)),
    btn(tr("Neues Wort"), () => editCard(null, deck.id), all.length ? null : "main"), all.length > 0 && btn(tr("Lernen"), () => (inside ? learnCards(deck.id, openTopic) : learnWhat({ deck })), "main")),
  cards.length > 0 && panel(null, facts([[cards.filter((c) => c.interval >= L.KNOWN_DAYS).length, tr("sitzen")], [cards.filter((c) => c.due).length, tr("begonnen")], [cards.length, tr("insgesamt")]]), scoreBar(L.score(cards), cards.length)),
  tiles ? topicGrid([...groups].map(([name, list]) => [name || tr("Ohne Thema"), list.length, list, () => openPage(() => { openTopic = name; })]))
    : h("section", { class: `panel ${cards.length ? "words" : ""}` }, cards.length ? cards.map((c) => h("div", { class: "row" },
      h("div", { class: "grow" }, h("h3", { lang: deck.lang || null }, c.front), c.reading && h("p", { class: "reading", lang: readingLang(L.showReading(c.reading, c.front, styleOf(deck)), deck.lang) }, L.showReading(c.reading, c.front, styleOf(deck))), h("p", { class: "soft" }, c.back)),
      h("span", { class: "tag" }, !c.due ? tr("neu") : c.due <= today() ? tr("heute") : shortDay(c.due)),
      deck.lang && iconBtn("sound", tr("{name} vorlesen", { name: c.front }), () => speak(c.front, deck.lang)), editBtn(c.front, () => editCard(c)))) : empty("sprachen", tr("Noch keine Wörter. Importiere eine Liste oder leg einzelne Wörter an.")))];
}

/** What the answer field asks for: the word itself, or only its reading. */
const answerHint = (card, lang, only) => { const kind = L.readingKind(lang);
  return only ? (kind === "kana" ? tr("Rōmaji oder Kana") : kind ? tr("Pinyin, Töne kannst du weglassen") : tr("Umschrift")) : !card.reading ? tr("Deine Antwort") : kind === "kana" ? tr("Wort, Kana oder Rōmaji") : kind ? tr("Wort oder Pinyin, Töne kannst du weglassen") : tr("Wort oder Umschrift"); };
const newTurn = () => ({ shown: false, seen: false, typed: "", result: null, flip: Math.random() < 0.5 });
/** more() says whether there is another round to offer, again() starts it. */
function begin(cards, more, again) {
  study = { queue: cards.map((c) => c.id), whole: cards.length, first: new Map(), last: new Map(), more, again, ...newTurn() };
  watch.start();
  render();
}
const startStudy = (deckId) => begin(L.studyQueue(state, today(), deckId));
const voicesReady = new Promise((done) => { // the browser finds its voices only after being asked once
  if (!globalThis.speechSynthesis || speechSynthesis.getVoices().length) { done(); return; }
  speechSynthesis.addEventListener("voiceschanged", done, { once: true });
  setTimeout(done, 3000);
});
function voiceFor(lang) {
  const voices = globalThis.speechSynthesis?.getVoices() || [], base = lang.split("-")[0];
  const fits = [...voices.filter((v) => v.lang === lang), ...voices.filter((v) => v.lang.split(/[-_]/)[0] === base)];
  return fits.find((v) => v.localService) || fits[0]; // online voices send the text to Microsoft or Google
}
const mayUse = (voice) => Boolean(voice?.localService || (voice && state.settings.onlineVoice === "ja"));
const hasVoice = async (lang) => { if (!lang) return false; await voicesReady; return mayUse(voiceFor(lang)); };
/** quiet: say nothing at all rather than ask or complain */
async function speak(text, lang, quiet) {
  await voicesReady;
  const voice = voiceFor(lang);
  if (quiet && !mayUse(voice)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  if (!voice) { toast(tr("Für {lang} fehlt eine Stimme. Du kannst sie in den Windows-Einstellungen unter „Sprache“ hinzufügen.", { lang: langName(lang) })); return; }
  if (!voice.localService && state.settings.onlineVoice !== "ja") {
    ask(tr("Online-Stimme benutzen?"), tr("Auf diesem PC ist für {lang} keine Stimme installiert. Eine Online-Stimme schickt den vorgelesenen Text an ihren Anbieter, zum Beispiel Microsoft oder Google.", { lang: langName(lang) }), tr("Benutzen"),
      () => { state.settings.onlineVoice = "ja"; dirty = true; flush(); speak(text, lang); }, "main");
    return;
  }
  u.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
/** result: "right", "almost" (accents or small typos) or "wrong" */
function rateCard(card, result) {
  if (!card.due) state.newSeen[today()] = (state.newSeen[today()] || 0) + 1;
  state.reviews[today()] = (state.reviews[today()] || 0) + 1;
  Object.assign(card, L.rate(card, { right: 2, almost: 1, wrong: 0 }[result], today()));
}
function finishWord(card, result) {
  answered();
  rateCard(card, result);
  study.queue.shift();
  if (result === "wrong") study.queue.push(card.id);
  if (!study.first.has(card.id)) study.first.set(card.id, result);
  study.last.set(card.id, result);
  study = { ...study, ...newTurn() };
  commit();
}
const roundScore = (answers) => { const wrong = [...answers.values()].filter((x) => x === "wrong").length; return { right: answers.size - wrong, wrong }; };
/** Turn the card over on the page, so that the movement can be seen. */
function studyCard(card, front, back, listen) {
  const sides = [h("div", { class: "face" }, front), h("div", { class: "face behind" }, back)];
  const turn = () => { study.shown = !study.shown; look(); };
  const rate = (result) => () => finishWord(card, result);
  const flat = h("div", { class: "turn", id: "next", role: "button", tabindex: 0, onclick: turn, onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); turn(); } } }, sides);
  const rates = h("div", { class: "line rates" }, btn(tr("Falsch"), rate("wrong"), "no"), btn(tr("Richtig"), rate("right"), "yes"));
  const el = h("div", { class: "cardbox", onkeydown: (e) => { if (study.seen && e.key === "ArrowLeft") rate("wrong")(); if (study.seen && e.key === "ArrowRight") rate("right")(); } },
    h("div", { class: "scene" }, flat, listen), h("div", { class: "below" }, h("p", { class: "soft" }, tr("Drück auf die Karte, um sie umzudrehen.")), rates));
  function look() {
    study.seen ||= study.shown; // once the answer was seen, it can be rated from both sides
    el.classList.toggle("turned", study.shown);
    el.classList.toggle("seen", study.seen);
    sides[0].inert = study.shown;
    sides[1].inert = !study.shown;
  }
  look();
  return el;
}
function viewStudy() {
  while (study.queue.length && !byId(state.cards, study.queue[0])) study.queue.shift();
  const card = byId(state.cards, study.queue[0]);
  const end = () => { study = null; render(); };
  if (!card) return [h("div", { class: "study" }, tile("sprachen"), h("h1", null, tr("Geschafft")), h("p", { class: "soft" }, tr("Beim ersten Versuch: {a} richtig, {b} falsch", { a: roundScore(study.first).right, b: roundScore(study.first).wrong })), scoreBar(roundScore(study.first), study.first.size),
    h("div", { class: "line" }, study.again && study.more() && btn(tr("Noch eine Runde"), study.again), btn(tr("Fertig"), end, "main", { id: "next" })))];
  const deck = byId(state.decks, card.deckId) || {};
  // Characters only: always show the character, so nobody needs a Chinese keyboard.
  const pinyin = deck.script === "pinyin" && card.reading, signs = deck.script === "zeichen" && card.reading;
  const cards = state.settings.studyMode !== "abfrage";
  const flip = !signs && !(card.sign && !cards) && card.due && (deck.mode === "rueck" || (deck.mode === "mix" && study.flip));
  const said = L.showReading(card.reading, card.front, styleOf(deck)), saidLang = readingLang(said, deck.lang), wordLang = L.readingKind(deck.lang) === "pinyin" ? null : deck.lang || null;
  const own = (extra) => h("div", { class: "word", lang: pinyin ? saidLang : wordLang }, word, extra), below = !pinyin && said && (styleOf(deck) ? under(said, card.front) : said) && h("p", { class: "reading", lang: saidLang }, said);
  const word = pinyin ? said : card.front, fresh = !card.due && (card.sign ? tr("Neues Zeichen") : tr("Neues Wort"));
  const example = card.example && h("p", { class: "example" }, h("span", { lang: deck.lang || null }, card.example), card.exampleBack && h("small", null, card.exampleBack));
  const mode = (key, name) => btn(name, () => { state.settings.studyMode = key; Object.assign(study, { ...newTurn(), flip: study.flip }); commit(); }, null, { "aria-pressed": String(cards === (key === "karte")) });
  const top = [h("div", { class: "studytop" }, h("h2", null, deckName(deck)), h("div", { class: "segment", role: "group", "aria-label": tr("Lernart") }, mode("karte", tr("Umdrehen")), mode("abfrage", tr("Abfrage")))),
    scoreBar(roundScore(study.last), study.whole)];
  if (cards) {
    const other = h("div", { class: "word" }, card.back);
    return [h("div", { class: "study" }, top, studyCard(card,
      [fresh && h("p", { class: "ask" }, fresh), flip ? other : own()],
      [...(flip ? [own(), below] : [other, below]), example],
      deck.lang && iconBtn("sound", tr("Vorlesen"), () => speak(card.front, deck.lang), `round listen ${flip ? "late" : ""}`)),
    h("div", { class: "line" }, btn(tr("Beenden"), end, "quiet")))];
  }
  const wanted = flip ? word : card.back;
  const check = (typed) => (card.sign ? L.checkSign(typed, card) : flip ? L.checkWord(typed, card, state.cards, deck.lang) : pinyin ? L.checkHeard(typed, card, state.cards) : L.checkMeaning(typed, card, state.cards));
  const show = (typed, result) => { Object.assign(study, { shown: true, typed, result }); render(); };
  const skip = () => { answer.value = ""; study.queue.shift(); Object.assign(study, newTurn()); render(); }; // not rated, so it stays grey
  const answer = h("input", { id: "answer", "data-card": card.id, autocomplete: "off", autocapitalize: "off", spellcheck: "false", lang: flip ? deck.lang : null, placeholder: card.sign ? tr("Rōmaji") : flip ? answerHint(card, deck.lang, pinyin) : tr("Deine Antwort"), "aria-label": tr("Deine Antwort") });
  const listen = deck.lang && (!flip || study.shown) && iconBtn("sound", tr("Vorlesen"), () => speak(card.front, deck.lang), "round");
  const verdict = { right: tr("Richtig"), almost: tr("Fast richtig"), wrong: study.typed ? tr("Leider falsch") : tr("Kein Problem, das kommt gleich noch mal") }[study.result];
  return [h("div", { class: "study" },
    top,
    h("div", { class: `face ${study.result || ""}` },
      h("p", { class: "ask" }, [fresh, card.sign ? tr("Wie liest man das?") : flip ? tr("Wie heißt das Wort?") : tr("Was bedeutet das?")].filter(Boolean).join(" · ")), flip ? h("div", { class: "word" }, card.back, listen) : own(listen),
      study.shown && h("div", { class: "back", role: "status" }, h("p", { class: "verdict" }, verdict), h("div", { lang: flip ? (pinyin ? saidLang : wordLang) : null }, wanted), below,
        study.typed && study.result !== "right" && h("p", { class: "ask" }, tr("Deine Antwort: {x}", { x: study.typed })), example)),
    study.shown
      ? h("div", { class: "line" }, btn(tr("Weiter"), () => finishWord(card, study.result), "main", { id: "next" }),
        study.result !== "right" && study.typed && btn(tr("Meine Antwort stimmt auch"), () => finishWord(card, "right")))
      : h("form", { class: "quick", onsubmit: (e) => { e.preventDefault(); const typed = answer.value.trim(); if (typed) show(typed, check(typed)); } }, answer, h("button", { class: "main" }, tr("Prüfen"))),
    !study.shown && h("div", { class: "line rates" }, btn(tr("Weiß ich nicht"), () => show("", "wrong"), "no"), btn(tr("Überspringen"), skip, "skip")),
    h("div", { class: "line" }, btn(tr("Beenden"), end, "quiet")))];
}

// ---- Metronome: beats are scheduled ahead on the audio clock, so they stay even. ----
const metro = { bpm: 80, timer: null, next: 0, ctx: null };
function metroToggle() {
  if (metro.timer) { clearInterval(metro.timer); metro.timer = null; metro.ctx.close(); render(); return; }
  metro.ctx = new AudioContext();
  metro.next = metro.ctx.currentTime + 0.1;
  metro.timer = setInterval(() => {
    while (metro.next < metro.ctx.currentTime + 0.2) {
      const osc = metro.ctx.createOscillator(), gain = metro.ctx.createGain();
      osc.frequency.value = 1000;
      gain.gain.setValueAtTime(0.4, metro.next);
      gain.gain.exponentialRampToValueAtTime(0.001, metro.next + 0.05);
      osc.connect(gain).connect(metro.ctx.destination);
      osc.start(metro.next);
      osc.stop(metro.next + 0.06);
      metro.next += 60 / metro.bpm;
    }
  }, 50);
  render();
}
const elapsed = () => Math.max(0, Math.floor((Date.now() - state.timer.start) / 1000));
const clock = (s) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
setInterval(() => { const el = $("clock"); if (el && state.timer) el.textContent = clock(elapsed()); }, 1000);

/** stopped: the clock ran for this. Otherwise it goes on. */
function logPractice(minutes, pieceId, stopped) {
  const piece = byId(state.pieces, pieceId);
  form(tr("Übung eintragen"), [
    { key: "date", label: tr("Datum"), type: "date", required: true },
    { key: "minutes", label: tr("Minuten"), type: "number", min: 1, max: 720, required: true },
    { key: "pieceId", label: tr("Stück"), options: [["", tr("Allgemein")], ...state.pieces.map((p) => [p.id, p.title])] },
    { key: "bpm", label: tr("Erreichtes Tempo (BPM, optional)"), type: "number", min: 0, max: 300 },
    { key: "note", label: tr("Was lief gut, was noch nicht?"), type: "textarea" },
  ], { date: today(), minutes, pieceId, bpm: piece?.bpm || "" }, (v) => {
    state.practice.push({ id: uid(), ...v });
    const p = byId(state.pieces, v.pieceId);
    if (p && v.bpm) p.bpm = v.bpm;
    if (p?.status === "neu") p.status = "uebe";
    if (stopped) state.timer = null;
    commit();
  });
  const field = (name) => $("dialog").querySelector(`[name=${name}]`);
  field("pieceId").addEventListener("change", (e) => { field("bpm").value = byId(state.pieces, e.target.value)?.bpm || ""; });
}
// ---- Free method books for the instrument, see noten/QUELLEN.md ----
let openBook = null;
const SCORES = () => [
  { id: "ltc", instrument: tr("Klavier"), title: "Learning the Code, Book 1", by: "James L. King III, 2003", pages: 56, text: tr("Ganz von vorn: Sitzen, Rhythmus, erste Lieder"), licence: "GNU FDL", from: "https://archive.org/details/LearningTheCode" },
  { id: "hanon", instrument: tr("Klavier"), title: "The Virtuoso Pianist, Part I", by: "C. L. Hanon", pages: 21, text: tr("20 Fingerübungen für jeden Tag"), licence: "CC BY-SA 4.0, Mutopia", from: "https://www.mutopiaproject.org/ftp/HanonCL/virtuoso-pianist-pt1/" },
  { id: "foden", instrument: tr("Gitarre"), title: "Foden's Grand Method for Guitar, Book 1", by: "William Foden, 1920", pages: 111, text: tr("Lehrgang von den Noten bis zu ganzen Stücken"), licence: tr("gemeinfrei"), from: "https://archive.org/details/fodens-grand-method-for-guitar-book-1" },
  { id: "carcassi", instrument: tr("Gitarre"), title: "Preludes in Progressive Keys", by: "Matteo Carcassi, op. 59", pages: 7, text: tr("Kurze Stücke, eine Tonart nach der anderen"), licence: tr("gemeinfrei"), from: "https://www.mutopiaproject.org/ftp/CarcassiM/O59/CarcassiMethodPreludes/" },
  { id: "eichberg", instrument: tr("Geige"), title: "Method for the Violin", by: "Julius Eichberg, 1873", pages: 38, text: tr("Vom ersten Strich zu kleinen Duetten"), licence: tr("gemeinfrei"), from: "https://archive.org/details/loc-american-sheet-mus-2023818347-method-for-the-violin" },
];
function viewScore() {
  const { id, title, data } = openBook, close = () => { $("reader")?.save(); openPage(() => { openBook = null; }); };
  return [head(title, iconBtn("left", tr("Zurück"), close, "round")), reader({ title, data, file: `noten-${id}.pdf` }, {
    place: state.scores[id] || {}, full: () => setWide(!wide), fail: () => { toast(tr("Das PDF lässt sich nicht öffnen.")); close(); },
    keep: (place) => { if (id) { state.scores = { ...state.scores, [id]: { ...place, date: today() } }; dirty = true; flush(); } } })];
}
const ownScore = async (file) => { const data = new Uint8Array(await file.arrayBuffer()); openPage(() => { openBook = { title: file.name.replace(/\.pdf$/i, ""), data }; }); };
function scoresPanel() {
  return h("section", { class: "panel" }, h("div", { class: "top" }, h("h2", null, tr("Lernbücher")), fileBtn(tr("Eigenes PDF öffnen"), ".pdf,application/pdf", ownScore)),
    h("p", { class: "soft" }, tr("Kostenlos und auf Englisch. Beim Spielen scrollt das Buch von selbst weiter.")),
    h("div", { class: "scores" }, SCORES().map((s) => {
      const at = state.scores[s.id], pages = at?.pages || s.pages;
      return h("article", { class: "score-book" }, h("img", { src: `noten-${s.id}.png`, alt: "", loading: "lazy" }),
        h("div", null, h("span", { class: "tag" }, s.instrument), h("h3", null, s.title), h("p", { class: "soft" }, s.by), h("p", null, s.text), at && bar(at.page, pages),
          h("div", { class: "line" }, btn(at ? tr("Weiter auf Seite {n}", { n: at.page }) : tr("Start"), () => openPage(() => { openBook = s; })),
            h("a", { href: s.from, target: "_blank", rel: "noreferrer", class: "soft" }, s.licence))));
    })));
}
function viewPractice() {
  if (openBook) return viewScore();
  const goal = state.settings.practiceGoal, played = practiceToday();
  const days = L.streak(state.practice.map((p) => p.date), today());
  const weekMin = sum(state.practice.filter((p) => p.date >= L.monday(today()) && p.date <= today()), "minutes");
  const log = [...state.practice].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  const start = (pieceId) => { state.timer = { start: Date.now(), pieceId }; commit(); };
  const setTempo = (value) => { bpm.value = metro.bpm = Math.min(300, Math.max(30, Math.round(value) || 80)); };
  const taps = [];
  const tap = () => {
    const now = performance.now(), gap = now - taps.at(-1);
    if (gap > 2200) taps.length = 0;
    if (gap < 160) return;
    taps.push(now);
    if (taps.length > 5) taps.shift();
    if (taps.length > 1) setTempo(60000 * (taps.length - 1) / (now - taps[0]));
  };
  const bpm = h("input", { type: "number", min: 30, max: 300, value: metro.bpm, class: "tempo num", "aria-label": tr("Tempo in BPM"),
    onchange: () => setTempo(Number(bpm.value)) });
  const bpmLine = h("div", { class: "line tempo-controls" },
    h("div", { class: "tempo-step" }, btn("−", () => setTempo(metro.bpm - 1), "round", { "aria-label": "−1 BPM" }),
      bpm, h("span", { class: "soft" }, "BPM"), btn("+", () => setTempo(metro.bpm + 1), "round", { "aria-label": "+1 BPM" })),
    btn(tr("Takt tippen"), tap));
  return [head(tr("Instrument"), btn(tr("Übung eintragen"), () => logPractice(goal, "")), btn(tr("Neues Stück"), () => editPiece())),
    h("div", { class: "two" },
      panel(state.timer ? tr("Du übst: {name}", { name: byId(state.pieces, state.timer.pieceId)?.title || tr("Allgemein") }) : tr("Übungszeit"),
        h("p", { class: "clock num", id: "clock" }, state.timer ? clock(elapsed()) : "00:00:00"),
        h("p", { class: "soft" }, tr("Heute {a} von {b} Min. · diese Woche {week} · {days} in Folge", { a: played, b: goal, week: time(weekMin), days: many(days, "Tag", "Tage") })), bar(played, goal),
        h("div", { class: "line" }, state.timer
          ? [btn(tr("Stopp und eintragen"), () => logPractice(Math.min(720, Math.max(1, Math.round(elapsed() / 60))), state.timer.pieceId, true), "main"),
            btn(tr("Verwerfen"), () => { state.timer = null; commit(); }, "quiet")]
          : btn(tr("Start"), () => start(""), "main"))),
      panel(tr("Metronom"), bpmLine, h("p", { class: "soft" }, tr("Tempo eingeben oder im Takt tippen.")), h("div", { class: "line" }, btn(metro.timer ? tr("Stopp") : tr("Metronom starten"), metroToggle)))),
    scoresPanel(),
    panel(tr("Stücke"), state.pieces.length ? state.pieces.map((p) => h("div", { class: "row" },
      h("div", { class: "grow" }, h("h3", null, p.title),
        h("p", { class: "soft" }, [p.instrument, label(PIECE, p.status), p.bpm && (p.target ? tr("{a} von {b} BPM", { a: p.bpm, b: p.target }) : `${p.bpm} BPM`),
          time(sum(state.practice.filter((x) => x.pieceId === p.id), "minutes"))].filter(Boolean).join(" · ")),
        p.target > 0 && bar(p.bpm, p.target), p.note && h("p", { class: "text" }, p.note)),
      h("div", { class: "acts" }, !state.timer && btn(tr("Üben"), () => { if (p.bpm >= 30) metro.bpm = p.bpm; start(p.id); }), editBtn(p.title, () => editPiece(p)))))
      : empty("instrument", tr("Trag Stücke, Tonleitern oder Übungen ein und verfolge dein Tempo."))),
    log.length > 0 && panel(tr("Zuletzt geübt"), log.map((p) => h("div", { class: "row" },
      h("div", { class: "grow" }, h("h3", null, byId(state.pieces, p.pieceId)?.title || tr("Allgemein")),
        h("p", { class: "soft" }, [shortDay(p.date), time(p.minutes), p.bpm && `${p.bpm} BPM`].filter(Boolean).join(" · ")), p.note && h("p", { class: "text" }, p.note)),
      btn(tr("Löschen"), () => ask(tr("Eintrag löschen?"), tr("Das lässt sich nicht rückgängig machen."), tr("Löschen"), () => { state.practice = state.practice.filter((x) => x !== p); commit(); }), "quiet danger"))))];
}

// ---- Typing with ten fingers ----
const lessonDone = (layout, id) => state.typeLessons[`${layout}:${id}`];
const lessonKeys = (l) => ({ shift: tr("Großbuchstaben"), digits: `${tr("Ziffern")} ${l.chars[0]}–${l.chars.at(-1)}`, signs: tr("Satzzeichen") })[l.kind] || l.chars.map((c) => (/[a-zäöüñ]/.test(c) ? c.toUpperCase() : c)).join(" ");
/** The language learned most recently; a course that was chosen but not started counts too. */
function currentDeck() {
  const last = (deck) => Math.max(0, ...state.cards.filter((c) => c.deckId === deck.id && c.due).map((c) => Date.parse(c.due) / 864e5 - c.interval));
  return byId(state.decks, state.settings.typeDeck) || state.decks.filter((d) => d.course || state.cards.some((c) => c.deckId === d.id)).map((d) => [last(d), d]).sort(([a], [b]) => b - a)[0]?.[1];
}
const VOCAB = 6; // words in one round of typing
const SAY = () => ({ one: [tr("{word} heißt {meaning}."), tr("Das Wort {word} bedeutet {meaning}.")], two: [tr("{word} heißt {meaning}, und {word2} heißt {meaning2}."), tr("Erst kommt {word}, also {meaning}, dann {word2}, also {meaning2}.")],
  said: [tr("{word} heißt {meaning}. Das sagte {who}, und {who} heißt {whom}."), tr("{who} heißt {whom} und sagt gern {word}, also {meaning}.")] });
/** Vocabulary by typing: what is due comes first, then new words, then old ones to freshen up. The answers count for the flashcards. */
async function typeVocab() {
  const deck = currentDeck();
  if (!deck) { go("sprachen"); toast(tr("Fang hier mit einer Sprache an, dann kannst du ihre Wörter tippen.")); return; }
  const course = deck.course && COURSES[deck.course] ? await loadCourse(deck.course) : null, layout = state.settings.typeLayout;
  const kind = L.readingKind(deck.lang), mine = () => wordCards(deck.id), accents = kind === "kana" || (deck.accents ?? !((course && kind) || mine().some((c) => c.reading))), items = new Map();
  const take = (cards, max) => { for (const c of cards) { if (items.size >= max) break; const item = !items.has(c.id) && T.vocabItem(c, layout, accents); if (item) items.set(c.id, item); } };
  take(mine().filter((c) => c.due && c.due <= today()).sort((a, b) => a.due.localeCompare(b.due)), VOCAB);
  const room = Math.max(0, state.settings.newPerDay - (state.newSeen[today()] || 0)), wanted = Math.min(VOCAB, items.size + room);
  take(mine().filter((c) => !c.due), wanted);
  if (course && items.size < wanted) { // the next words of the course become cards now
    const fresh = L.newCards(course, course.woerter, state.cards, deck.id, language()).slice(0, wanted - items.size).map((c) => ({ id: uid(), ...c }));
    state.cards.push(...fresh);
    if (fresh.length) { dirty = true; flush(); }
    take(fresh, wanted);
  }
  take(mine().filter((c) => c.due && c.due > today()).sort((a, b) => a.interval - b.interval || a.due.localeCompare(b.due)), VOCAB);
  const unseen = mine().some((c) => !c.due) || (course && L.newCards(course, course.woerter, state.cards, deck.id, language()).length > 0);
  if (!items.size && !room && unseen) { toast(tr("Für heute sind keine neuen Wörter mehr vorgesehen. Wie viele es am Tag sind, steht in den Einstellungen.")); return; }
  if (!items.size) { toast(mine().length ? tr("Die Wörter dieser Sprache lassen sich auf deiner Tastatur nicht tippen. Eine Umschrift bei den Wörtern hilft.") : tr("Hier gibt es noch keine Wörter.")); return; }
  const words = [...items.values()], met = mine().filter((c) => c.due || items.has(c.id)).map((c) => items.get(c.id) || T.vocabItem(c, layout, accents)).filter((x) => x?.person);
  const about = (id) => { const c = byId(state.cards, id); return c && { signs: c.reading && deck.script !== "pinyin" ? c.front : "", lang: kind === "kana" ? deck.lang : null, word: L.showReading(c.reading, c.front, "romaji") || c.front, meaning: c.back, say: () => deck.lang && speak(c.front, deck.lang, true) }; };
  typeNow(() => ({ title: tr("Vokabeln: {name}", { name: deckName(deck) }), ...T.vocabText(words, met, SAY(), layout), about, next: typeVocab,
    rule: kind === "kana" && tr("Den Strich für lange Vokale tippst du nicht: tōkyō ist tokyo."),
    accents: kind !== "kana" && { title: kind ? tr("Akzente im Text zeigen. Töne wie in nǐ hǎo musst du nie tippen.") : tr("Akzente zeigen und tippen, wo deine Tastatur sie hat."), on: accents, swap: () => { const d = byId(state.decks, deck.id); if (d) d.accents = !accents; dirty = true; flush(); typeVocab(); } } }));
}
/** The words typed from memory count like answers in the trainer, but only if they were due or new. */
function rateTyped(task, run) {
  const asked = [];
  for (const w of task.words.filter((x) => x.blank)) {
    const result = T.recalled(run, w), card = byId(state.cards, w.id);
    if (!result || !card) continue;
    asked.push({ ...task.about(w.id), result });
    if (card.due > today()) continue;
    rateCard(card, result);
  }
  return asked;
}
/** Takes the running practice off the page. */
function leaveTyping() {
  const el = $("typing");
  el?.stop();
  el?.remove();
}
function typeNow(make) {
  leaveTyping();
  const set = state.settings, layout = set.typeLayout, task = make();
  if (!task.text) { toast(tr("In diesem Text ist nichts, was sich auf dieser Tastatur tippen lässt.")); render(); return; }
  $("toast").replaceChildren(); // nothing old over the keyboard
  const close = () => { leaveTyping(); render(); enter(); };
  const course = T.lessons(layout), at = task.lesson ? course.findIndex((l) => l.id === task.lesson) : -1;
  const el = practice(task, { settings: set, save: () => { Object.assign(state.settings, { typeHands: set.typeHands, typeSound: set.typeSound, typeKeys: set.typeKeys }); dirty = true; flush(); }, close, again: () => typeNow(make), next: task.next || (at >= 0 && at < course.length - 1) ? task.next || (() => typeNow(() => lessonTask(layout, at + 1))) : null,
    typed: () => task.words && answered(5), // a longer gap between two letters is a break
    done: (run, early) => {
      const { wpm, accuracy, seconds } = T.result(run), before = Math.max(0, ...state.typing.filter((x) => x.layout === layout && x.accuracy >= 90 && !x.early).map((x) => x.wpm));
      const asked = task.words && rateTyped(task, run);
      state.typing.push({ id: uid(), date: today(), layout, title: task.title, wpm, accuracy, seconds, ...(early && { early }) }); // a few quick letters are no record
      state.typing = state.typing.slice(-1000);
      state.typeKeys[layout] = T.addKeys(state.typeKeys[layout], run.keys);
      const learned = accuracy >= T.GOOD;
      if (task.lesson && !early) {
        const old = lessonDone(layout, task.lesson);
        if (!old || accuracy > old.accuracy) state.typeLessons[`${layout}:${task.lesson}`] = { accuracy, wpm };
      }
      dirty = true;
      flush();
      if (!early) showGoal(true);
      return { asked, best: !early && before > 0 && wpm > before && accuracy >= 90, learned: Boolean(task.lesson) && learned };
    } });
  $("main").className = "c-tippen";
  $("main").replaceChildren(el);
  enter();
  watch.start();
  el.start();
}
const lessonTask = (layout, n) => { const l = T.lessons(layout)[n]; return { title: `${lessonTitle(n)}: ${lessonKeys(l)}`, text: T.lessonText(layout, n), lesson: l.id }; };
const storyTask = (layout, [title, text]) => ({ title, text: T.prepareText(text, layout).text });
function ownText(layout) {
  form(tr("Eigener Text"), [{ key: "text", label: tr("Füg hier den Text ein, den du tippen willst"), type: "textarea", rows: 9, required: true }], { text: state.settings.typeText || "" }, ({ text }) => {
    const { text: ready, dropped } = T.prepareText(text.slice(0, 20000), layout);
    state.settings.typeText = text.slice(0, 20000);
    typeNow(() => ({ title: tr("Eigener Text"), text: ready }));
    if (dropped && ready) toast(tr("{n} Zeichen gibt es auf dieser Tastatur nicht. Sie sind weggelassen.", { n: dropped }));
  }, null, tr("Los"));
}
function viewTyping() {
  const set = state.settings;
  if (!T.LAYOUTS[set.typeLayout]) { // the first visit: ask the browser which keyboard this is
    set.typeLayout = T.guessLayout(null, language());
    navigator.keyboard?.getLayoutMap?.().then((map) => { const found = T.guessLayout(map, language()); if (found !== state.settings.typeLayout) { state.settings.typeLayout = found; if (view === "tippen") render(); } }).catch(() => {});
  }
  const layout = set.typeLayout, course = T.lessons(layout), mine = state.typing.filter((x) => x.layout === layout), good = mine.filter((x) => x.accuracy >= 90 && !x.early);
  const learned = (l) => lessonDone(layout, l.id)?.accuracy >= T.GOOD, open = course.findIndex((l) => !learned(l)), next = Math.max(0, open);
  const weak = T.weakKeys(state.typeKeys[layout], layout), last = mine.slice(-10), stories = T.STORIES[T.LAYOUTS[layout].words], deck = currentDeck();
  const tapped = Math.round(sum(state.typing.filter((x) => x.date === today()), "seconds") / 60), days = L.streak(state.typing.map((x) => x.date), today());
  const mode = (name, below, onclick) => btn([h("b", null, name), h("small", null, below)], onclick);
  const timed = (min) => typeNow(() => ({ title: tr("Auf Zeit: {n} Min.", { n: min }), text: T.wordsText(layout, Math.random, min * 1200), limit: min * 60 }));
  const pick = (key, name, options, value) => h("label", { class: "side" }, h("span", null, name), h("select", { "aria-label": name, onchange: (e) => { set[key] = e.target.value === "nein" ? false : e.target.value === "ja" ? true : e.target.value; commit(); } },
    options.map(([v, text]) => h("option", { value: v, selected: v === value }, text))));
  return [head(tr("Tippen"), btn(open < 0 ? tr("Wörter tippen") : tr("Weiter mit Lektion {n}", { n: next + 1 }), () => typeNow(() => (open < 0 ? { title: tr("Häufige Wörter"), text: T.wordsText(layout) } : lessonTask(layout, next))), "main")),
    panel(null, mine.length ? facts([[Math.max(0, ...good.map((x) => x.wpm)), tr("Wörter/Min. Rekord")], [last.length ? Math.round(sum(last, "accuracy") / last.length) : 0, tr("% richtig zuletzt")], [tapped, tr("Min. heute")], [days, tr(days === 1 ? "Tag in Folge" : "Tage in Folge")]])
      : h("p", null, tr("Leg die Zeigefinger auf F und J, dort spürst du kleine Erhebungen. Über dem Text siehst du immer, welcher Finger dran ist. Schau dorthin und nicht auf die Tasten."))),
    h("div", { class: "modes" },
      mode(tr("Vokabeln"), deck ? tr("{name}: Sätze tippen, dann aus dem Kopf", { name: deckName(deck) }) : tr("Tipp die Sprache, die du gerade lernst"), typeVocab),
      mode(tr("Häufige Wörter"), tr("Kurz und immer neu gemischt"), () => typeNow(() => ({ title: tr("Häufige Wörter"), text: T.wordsText(layout) }))),
      mode(tr("Texte"), tr("Kleine Geschichten mit Satzzeichen"), () => choose(tr("Texte"), stories.map((s) => [s[0], `${s[1].slice(0, 60)} …`, () => typeNow(() => storyTask(layout, s))]))),
      mode(tr("Eigener Text"), tr("Füg ein, was du lernen oder üben willst"), () => ownText(layout)),
      mode(tr("Auf Zeit"), tr("1, 2 oder 5 Minuten"), () => choose(tr("Auf Zeit"), [1, 2, 5].map((n) => [many(n, "Minute", "Minuten"), "", () => timed(n)]))),
      mode(tr("Schwierige Tasten"), weak.length ? weak.map((c) => c.toUpperCase()).join("  ") : tr("Kommt, sobald ich deine Fehler kenne"), () => (weak.length ? typeNow(() => ({ title: tr("Schwierige Tasten"), text: T.weakText(weak, layout) })) : toast(tr("Tipp erst ein paar Übungen, dann weiß ich, welche Tasten dir schwerfallen."))))),
    panel(capital(tr("Lektionen")), h("div", { class: "lessons" }, course.map((l, n) => { const at = lessonDone(layout, l.id), s = learned(l) ? "sitzt" : at ? "dabei" : "neu";
      return btn([h("b", { class: "num" }, String(n + 1)), h("span", null, lessonKeys(l))], () => typeNow(() => lessonTask(layout, n)), s, { "aria-label": `${lessonTitle(n)}, ${lessonKeys(l)}, ${{ neu: tr("neu"), dabei: tr("begonnen"), sitzt: tr("sitzt") }[s]}` }); }))),
    panel(tr("So übst du"), h("div", { class: "fields" },
      pick("typeLayout", tr("Deine Tastatur"), Object.entries(T.LAYOUTS).map(([id, l]) => [id, l.name]), layout),
      pick("typeStrict", tr("Bei einem Fehler"), [["ja", tr("Erst weiter, wenn die Taste stimmt")], ["nein", tr("Weitertippen, mit Rücktaste verbessern")]], set.typeStrict === false ? "nein" : "ja"),
      state.decks.length > 1 && pick("typeDeck", tr("Vokabeln aus"), [["", tr("Zuletzt gelernte Sprache")], ...state.decks.map((d) => [d.id, deckName(d)])], byId(state.decks, set.typeDeck) ? set.typeDeck : ""))),
    mine.length > 0 && panel(tr("Zuletzt geübt"), mine.slice(-8).reverse().map((x) => h("div", { class: "row" }, h("div", { class: "grow" }, h("h3", null, x.title), h("p", { class: "soft" }, shortDay(x.date))),
      h("p", { class: "num soft" }, `${tr("{n} Wörter/Min.", { n: x.wpm })} · ${x.accuracy.toLocaleString(locale())} %`))))];
}

function readTo(b) {
  form(b.title, [{ key: "page", label: b.pages ? tr("Auf welcher Seite bist du? (von {n})", { n: b.pages }) : tr("Auf welcher Seite bist du?"), type: "number", min: 0, max: b.pages || 20000, required: true }],
    { page: b.page }, ({ page }) => {
      b = byId(state.books, b.id) || b;
      if (page > b.page) state.reading.push({ id: uid(), date: today(), bookId: b.id, pages: page - b.page });
      for (const r of state.reading.filter((x) => x.bookId === b.id && x.date === today()).reverse()) { // a page typed wrong and corrected
        const less = Math.min(r.pages, Math.max(0, b.page - page));
        r.pages -= less;
        b.page -= less;
      }
      state.reading = state.reading.filter((r) => r.pages > 0);
      b.page = page;
      if (b.pages && page >= b.pages) { b.status = "fertig"; toast(tr("Buch fertig gelesen.")); }
      commit();
    });
}
function bookRow(b) {
  const daily = L.pagesPerDay(b, today());
  return h("div", { class: "row" }, bookCover(b), h("div", { class: "grow" }, h("h3", null, b.title),
    h("p", { class: "soft" }, [b.author, b.status === "lese" && b.pages ? `${tr("Seite {a} von {b}", { a: b.page, b: b.pages })} (${Math.round(b.page / b.pages * 100)} %)` : b.status === "lese" && b.page ? `${tr("Seite")} ${b.page}` : b.pages ? many(b.pages, "Seite", "Seiten") : "", b.rating && tr("{a} von {b}", { a: b.rating, b: 5 })].filter(Boolean).join(" · ")),
    b.status === "lese" && b.pages > 0 && bar(b.page, b.pages),
    daily > 0 && h("p", { class: b.target < today() ? "alert" : "soft" }, b.target < today() ? tr("Ziel war {day}", { day: shortDay(b.target) }) : tr("{x} pro Tag bis {day}", { x: many(daily, "Seite", "Seiten"), day: shortDay(b.target) })),
    b.note && view === "buecher" && h("p", { class: "text" }, b.note)),
  h("div", { class: "acts" }, b.file ? btn(b.place ? tr("Weiterlesen") : tr("Lesen"), () => readBook(b), b.status === "lese" ? "main" : null) : b.status === "lese" ? btn(tr("Seite eintragen"), () => readTo(b))
    : b.status === "will" && btn(tr("Anfangen"), () => { b.status = "lese"; commit(); }), view === "buecher" && editBtn(b.title, () => editBook(b))));
}
// ---- Finding a book by a few words, through Open Library ----
let finder = { query: "", hits: null };
const coverImg = (n) => picture(n && `api/cover/${n}`);
const picture = (src) => (src ? h("img", { class: "cover", src, alt: "", loading: "lazy", onerror: (e) => e.target.replaceWith(h("span", { class: "cover" }, icon("buecher"))) }) : h("span", { class: "cover" }, icon("buecher")));
function bookFinder() {
  const list = h("div", { class: "hits", "aria-live": "polite" }), input = h("input", { id: "quick", type: "search", value: finder.query, placeholder: tr("Titel, Autor oder ISBN"), "aria-label": tr("Buch suchen") });
  const take = (b, status) => {
    state.books.push({ id: uid(), title: b.title, author: b.author, status, pages: b.pages, page: 0, target: "", rating: "", note: "", cover: b.cover });
    finder = { query: "", hits: null }; adding = null;
    commit();
    toast(tr("„{name}“ hinzugefügt.", { name: b.title }));
  };
  const show = (text) => list.replaceChildren(...(text ? [h("p", { class: "soft" }, text)] : (finder.hits || []).map((b) => h("div", { class: "row" }, coverImg(b.cover),
    h("div", { class: "grow" }, h("h3", null, b.title), h("p", { class: "soft" }, [b.author, b.year || "", b.pages && many(b.pages, "Seite", "Seiten")].filter(Boolean).join(" · "))),
    h("div", { class: "acts" }, btn(tr("Lese ich"), () => take(b, "lese")), btn(tr("Will ich lesen"), () => take(b, "will")))))));
  let wait;
  const search = async () => {
    clearTimeout(wait);
    const query = input.value.trim();
    finder = { query, hits: null };
    if (query.length < 3) return show("");
    show(tr("Suche läuft …"));
    const res = await fetch("api/books", { method: "POST", body: JSON.stringify({ query, lang: locale() }) }).catch(() => null);
    if (finder.query !== query) return; // typed on meanwhile
    const hits = res?.ok ? await res.json().catch(() => null) : null;
    if (finder.query !== query) return;
    finder.hits = hits;
    show(!hits ? tr("Die Suche geht gerade nicht. Prüf dein Internet oder trag das Buch von Hand ein.") : hits.length ? "" : tr("Nichts gefunden. Versuch es mit weniger Wörtern oder trag das Buch von Hand ein."));
  };
  input.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(search, 600); });
  show("");
  return h("section", { class: `panel finder ${popped ? "popped" : ""}`, onkeydown: (e) => { if (e.key === "Escape") openLine("books"); } },
    h("form", { class: "quick", onsubmit: (e) => { e.preventDefault(); search(); } }, input, h("button", { class: "main" }, tr("Suchen")),
      btn(tr("Von Hand eintragen"), () => editBook(null, input.value.trim())), iconBtn("cross", tr("Schließen"), () => openLine("books"), "round")),
    list, h("p", { class: "soft" }, tr("Gesucht wird bei Open Library, kostenlos und ohne Konto. Deine Suchwörter gehen dorthin.")));
}
// ---- Reading in the app: own files (EPUB, manga, PDF, text) ----
let shelf = null; // the book that is open: { id, book, info }
const BOOK_FILES = ".epub,.cbz,.zip,.pdf,.txt";
const bookCover = (b) => (b.cover ? coverImg(b.cover) : picture(b.file?.cover && `api/file/cover/${b.file.id}`));
const post = async (path, body) => {
  const res = await fetch(path, { method: "POST", body }).catch(() => null), out = await res?.json().catch(() => null);
  if (!res?.ok || !out) throw Object.assign(new Error(out?.error || "offline"), { status: res?.status || 0 });
  return out;
};
function shutBook() {
  const old = shelf;
  shelf = null;
  if (old?.book) setTimeout(() => old.book.close()); // the reader saves its place first
}
function closeBook() {
  const b = byId(state.books, shelf?.id);
  $("leser")?.save();
  if (b?.status === "lese" && b.place?.at >= 0.999) { b.status = "fertig"; toast(tr("Buch fertig gelesen.")); }
  openPage(shutBook);
  commit();
}
async function readBook(b) {
  const mine = { id: b.id };
  if (b.status !== "lese") { b.status = "lese"; dirty = true; flush(); }
  view = "buecher"; adding = null;
  shutBook();
  openPage(() => { shelf = mine; });
  try {
    const lib = await import("./ebook.mjs");
    const res = await fetch(`api/file/${b.file.id}`);
    if (!res.ok) throw Object.assign(new Error("missing"), { code: "missing" });
    const book = await lib.openFile(b.file.kind, await res.blob(), b.file.name);
    if (shelf !== mine) { book.close(); return; } // gone again meanwhile
    mine.look = (await import("./leser.mjs")).leser;
    mine.book = book;
    if (shelf !== mine) { book.close(); return; }
    render();
  } catch (error) {
    if (shelf !== mine) return;
    console.error(error);
    openPage(shutBook);
    toast({ drm: tr("Dieses Buch hat einen Kopierschutz und lässt sich nur in der App des Händlers lesen."), missing: tr("Die Datei zu diesem Buch fehlt auf diesem PC. Öffne sie einfach noch einmal.") }[error.code] || tr("Das Buch lässt sich nicht öffnen."));
  }
}
function viewReading() {
  const { id, book, look } = shelf, b = byId(state.books, id);
  if (!book) return [head(b?.title || "", iconBtn("left", tr("Zurück"), closeBook, "round")), h("p", { class: "soft lead", role: "status" }, tr("Das Buch wird geöffnet …"))];
  return [look(book, { place: b?.place || {}, look: state.settings.reader || {}, full: () => setWide(!wide), close: closeBook,
    setLook: (x) => { state.settings.reader = x; dirty = true; flush(); },
    keep: (place) => { L.readOn(state, id, place, today(), uid()); dirty = true; flush(); } })];
}
/** Own files: stored next to the data, described, and put on the shelf. One file opens at once. */
async function addFiles(files) {
  files = [...files];
  let last = null, bad = "";
  for (const [i, file] of files.entries()) {
    const known = state.books.find((b) => b.file?.name === file.name && b.file.size === file.size);
    toast(files.length > 1 ? tr("Buch {a} von {b} wird geladen …", { a: i + 1, b: files.length }) : tr("Das Buch wird geladen …"));
    try {
      const saved = await post(`api/file?name=${encodeURIComponent(file.name)}`, file);
      if (known) { known.file = { ...known.file, id: saved.id }; await keepCover(known, file); last = known; continue; } // the same file again: a lost one is back
      const about = await (await import("./ebook.mjs")).describe(saved.kind, file, file.name);
      const title = about.title || file.name.replace(/\.\w+$/, ""), same = state.books.find((b) => !b.file && b.title.trim().toLowerCase() === title.trim().toLowerCase());
      const b = same || { id: uid(), title, author: about.author || "", status: "lese", pages: 0, page: 0, target: "", rating: "", note: "" };
      if (!same) state.books.push(b);
      b.file = { id: saved.id, kind: saved.kind, name: file.name, size: file.size };
      b.pages ||= about.pages || 0;
      await keepCover(b, file, about);
      last = b;
    } catch (error) {
      console.error(error);
      bad = error.code === "drm" ? tr("„{name}“ hat einen Kopierschutz und lässt sich nur in der App des Händlers lesen.", { name: file.name }) : error.status === 415 ? tr("„{name}“ kann ich nicht lesen. Es gehen EPUB, CBZ, ZIP mit Bildern, PDF und TXT.", { name: file.name }) : tr("„{name}“ lässt sich nicht öffnen.", { name: file.name });
    }
  }
  commit();
  if (bad) toast(bad); else $("toast").replaceChildren();
  if (files.length === 1 && last && view === "buecher") readBook(last);
}
async function keepCover(b, file, about) {
  about ||= await (await import("./ebook.mjs")).describe(b.file.kind, file, file.name);
  if (about.cover && await post(`api/file/cover/${b.file.id}`, about.cover).catch(() => null)) b.file.cover = true;
}
const openFiles = () => h("input", { type: "file", multiple: true, accept: BOOK_FILES, onchange: (e) => addFiles(e.target.files) }).click();
$("main").addEventListener("dragover", (e) => { if (view === "buecher" && !shelf && e.dataTransfer.types.includes("Files")) e.preventDefault(); });
$("main").addEventListener("drop", (e) => { if (view !== "buecher" || shelf || !e.dataTransfer.files.length) return; e.preventDefault(); addFiles(e.dataTransfer.files); });

function viewBooks() {
  if (shelf) return viewReading();
  const pages = sum(state.reading.filter((r) => r.date >= L.addDays(today(), -29)), "pages");
  const shelfOf = (status) => { const list = state.books.filter((b) => b.status === status); return list.length > 0 && h("section", { class: `panel c-buecher ${status === "lese" ? "now-reading" : ""}` }, h("h2", null, tr(BOOK.find(([key]) => key === status)[1])), list.map(bookRow)); };
  return [head(tr("Bücher"), btn(tr("Neues Buch"), () => openLine("books"), null, { "aria-expanded": String(adding === "books") }), btn(tr("Datei öffnen"), openFiles, "main")),
    adding === "books" && bookFinder(),
    state.books.length === 0 && !adding && panel(null, empty("buecher", tr("Öffne ein E-Book, einen Manga oder ein PDF und lies hier. Papierbücher trägst du als neues Buch ein."))),
    shelfOf("lese"),
    pages > 0 && h("p", { class: "soft below" }, tr("{x} in den letzten 30 Tagen", { x: many(pages, "Seite", "Seiten") })),
    !adding && weekGoals(sportApp, "buecher"),
    h("div", { class: "two" }, BOOK.filter(([key]) => key !== "lese").map(([key]) => shelfOf(key)))];
}

const away = (text, href) => h("a", { href, target: "_blank", rel: "noreferrer" }, text);
/** Whose work is in the course; the licences ask for these names and links. */
const COURSE_SOURCES = {
  chinesisch: () => [away("CC-CEDICT", "https://www.mdbg.net/chinese/dictionary?page=cc-cedict"), " © MDBG, Paul Andrew Denisowski (", BY_SA()],
  japanisch: () => [away("JMdict", "https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project"), " © ", away("EDRDG", "https://www.edrdg.org/edrdg/licence.html"), " (", BY_SA()],
  italienisch: () => [away("Wiktionary", "https://en.wiktionary.org/wiki/Wiktionary:Copyrights"), " (", BY_SA()],
};
const BY_SA = () => away("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/");
const courseSources = (id) => [...COURSE_SOURCES[id](), ") · Tatoeba (", away("CC BY 2.0 FR", "https://creativecommons.org/licenses/by/2.0/fr/"), ") · ",
  away(tr("Autoren und Änderungen"), `https://github.com/Boken6sha/know-what/tree/main/sprachen/${id}#lizenz`)];
const sources = () => h("div", { class: "sources" }, h("h3", null, tr("Quellen und Lizenzen")),
  h("p", { class: "soft" }, h("b", null, tr("Chinesisch-Kurs")), ": ", ...courseSources("chinesisch")),
  h("p", { class: "soft" }, h("b", null, tr("Japanisch-Kurs")), ": ", ...courseSources("japanisch")),
  h("p", { class: "soft" }, h("b", null, tr("Italienisch-Kurs")), ": ", ...courseSources("italienisch")),
  h("p", { class: "soft" }, h("b", null, tr("Lernbücher")), ": ", ...SCORES().flatMap((s, i) => [i ? " · " : "", `${s.title}, ${s.by} (`, away(s.licence, s.from), ")"])),
  h("p", { class: "soft" }, h("b", null, tr("Spielbilder, Designgrafiken, Sportillustrationen und neue App-Icons")), ": Know What, Boken6sha · ", away("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"), " · ", away("README", "https://github.com/Boken6sha/know-what#lizenz")),
  h("p", { class: "soft" }, h("b", null, tr("Musik im Sprachspiel und Lo-fi-Spieler")), ": ", tr("Alle zwölf Stücke wurden mit der Google Gemini App erzeugt."), " Know What, Boken6sha · ", away("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"), " · ", away(tr("Titel und Quellen"), "https://github.com/Boken6sha/know-what/blob/main/MUSIK.md"), " ", tr("Die Lizenz gilt für die Rechte, die das Projekt einräumen kann.")),
  h("p", { class: "soft" }, h("b", null, tr("Schriften der Designs")), ": ", away("Chakra Petch", "https://fonts.google.com/specimen/Chakra+Petch"), " (Cadson Demak), ", away("Josefin Sans", "https://fonts.google.com/specimen/Josefin+Sans"), " (Santiago Orozco), OFL 1.1 · ", h("b", null, tr("Der Denker")), ": ", tr("nach der Skulptur von Auguste Rodin")),
  h("p", { class: "soft" }, h("b", null, "Software"), ": pdf.js © Mozilla (", away("Apache 2.0", "https://github.com/mozilla/pdf.js"), ") · OpenJPEG (", away("BSD-2-Clause", "https://github.com/uclouvain/openjpeg"), ") · flag-icons (", away("MIT", "https://github.com/lipis/flag-icons"), ")"),
  h("p", { class: "soft" }, tr("Know What ist ein unabhängiges Projekt und nicht mit Apple, Anthropic, Google, Microsoft, Mozilla oder dem Internet Archive verbunden.")));

/** What can be set for an app: [key, label, options] or [key, label, "number", min, max]. */
const SETTINGS = () => ({
  plan: [["work", tr("Arbeitsmodus"), "switch"], ["dailyCap", tr("Geplante Zeit pro Tag, höchstens (Minuten)"), "number", 15, 960]],
  ideen: [["ideaPrompt", tr("Vorgabe für Claude"), "textarea"]],
  sprachen: [["newPerDay", tr("Neue Wörter pro Tag"), "number", 0, 500], ["flame", tr("Flamme: Tagesziel"), [...L.FLAME_GOALS.map((n) => [String(n), tr("{n} Minuten", { n })]), ["", tr("Aus")]]],
    ["onlineVoice", tr("Online-Stimmen beim Vorlesen"), [["", tr("Vorher fragen")], ["ja", tr("Erlaubt")]]], ["gameSound", tr("Töne im Spiel"), "sound"]],
  ...(!state.goals.some((g) => L.SPORTS.includes(g.area)) && { sport: [["sportGoal", tr("Wochenziel (Einheiten, 0 = aus)"), "number", 0, 14]] }), // the training plan says it better
  instrument: [["practiceGoal", tr("Übungsziel (Minuten pro Tag)"), "number", 1, 600]],
});
function setSetting(key, value) {
  if (key === "ideaPrompt" && Object.values(L.IDEA_PROMPTS).includes(value.replace(/\r/g, ""))) value = ""; // follow later improvements of the standard text
  if ((state.settings[key] ?? "") === value) return;
  state.settings[key] = value;
  if (key === "flame" && value) {
    state.flameGoals = F.withGoal(state.flameGoals, state.learned, today(), Number(value));
    if (F.goalOn(state.flameGoals, today()) !== Number(value)) toast(tr("Heute ist schon geschafft. Das neue Ziel gilt ab morgen."));
  }
  commit();
}
/** The settings: an overview, and one page for each app in use, the data and the app itself. Everything counts at once. */
function settings(page = "") {
  const dlg = $("dialog"), all = SETTINGS();
  const field = ([key, name, kind, min, max]) => {
    if (kind === "sound") return h("div", { class: "soundbox" }, h("span", null, name), soundRows(gameSound));
    if (kind === "switch") return h("label", { class: "side" }, h("span", null, name, h("small", { class: "soft" }, tr("Montag bis Freitag, {time}", { time: workTime() }))), workSwitch());
    const value = key === "ideaPrompt" ? state.settings.ideaPrompt || L.IDEA_PROMPTS[language()] : state.settings[key] ?? "", list = Array.isArray(kind);
    const save = () => {
      if (kind !== "number") setSetting(key, el.value.trim());
      else if (el.value === "" || !Number.isFinite(Number(el.value))) el.value = state.settings[key];
      else { el.value = Math.min(max, Math.max(min, Math.round(Number(el.value)))); setSetting(key, Number(el.value)); }
      if (key === "language") { settings(page); dlg.querySelector(`[name=${key}]`).focus(); }
    };
    const el = list ? h("select", { name: key, onchange: save }, kind.map(([v, t]) => h("option", { value: v }, t))) : kind === "textarea" ? h("textarea", { name: key, rows: 9, onchange: save, value }) : h("input", { name: key, type: kind, min, max, onchange: save, value });
    if (list) { el.value = value; if (el.selectedIndex < 0) el.selectedIndex = 0; }
    return h("label", { class: kind === "textarea" ? null : "side" }, h("span", null, name), el);
  };
  const more = (key, name, below, onclick = () => settings(key)) => btn([tile(key), h("span", { class: "grow" }, name), below && h("span", { class: "soft" }, below), icon("right")], onclick, "more");
  const group = (...rows) => h("div", { class: "fields" }, rows);
  const designs = () => h("div", { class: "designs", role: "group", "aria-label": tr("Design") }, DESIGNS().map(([key, name]) => btn([h("span", { class: `d-${key || "standard"}`, "aria-hidden": "true" }, "Aa"), name],
    () => { setSetting("design", key); settings(); dlg.querySelector(".designs [aria-pressed=true]").focus(); }, null, { "aria-pressed": String((document.documentElement.dataset.design || "") === key) })));
  const icons = () => h("div", { class: "designs icons", role: "group", "aria-label": tr("App-Icon") }, ICONS().map(([key, name, file, picture]) => btn([h("img", { src: picture, alt: "" }), name],
    () => { setSetting("icon", key); showIcon(); fetch("api/icon", { method: "POST", body: JSON.stringify({ file }) }).catch(() => {}); settings("icon"); dlg.querySelector(".icons [aria-pressed=true]").focus(); }, null, { "aria-pressed": String(appIcon()[0] === key) })));
  const pages = {
    icon: () => [tr("App-Icon"), icons(), h("p", { class: "soft lead" }, tr("Gilt für das Fenster, die Taskleiste und deine Verknüpfungen auf dem Desktop und im Startmenü."))],
    "": () => [tr("Einstellungen"), designs(), group(btn([h("img", { class: "iconnow", src: appIcon()[3], alt: "" }), h("span", { class: "grow" }, tr("App-Icon")), h("span", { class: "soft" }, appIcon()[1]), icon("right")], () => settings("icon"), "more"), field(["language", tr("Sprache der App"), Object.entries(LANGUAGES)]), more("apps", tr("Apps in der Leiste"), String(inBar().length), () => { dlg.close(); go("apps"); })),
      inBar().some((key) => all[key]) && group(...inBar().filter((key) => all[key]).map((key) => more(key, tr(views[key][0])))),
      group(more("muse", tr("Muse verbinden"), state.settings.muse ? tr("An") : tr("Aus")), more("daten", tr("Daten und Sicherung")), more("info", tr("Über Know What"), L.VERSION))],
    muse: () => [tr("Muse verbinden"), h("p", { class: "soft lead" }, tr("Muse von Meta kann dann deinen Plan lesen und To-dos, Deadlines, Ideen und Lerntermine eintragen oder ändern. Löschen kann Muse nichts. Es klappt, solange Know What offen ist.")),
      group(h("label", { class: "side" }, h("span", null, tr("Zugriff für Muse")), h("input", { type: "checkbox", role: "switch", name: "muse", checked: state.settings.muse === true, onchange: (e) => { setSetting("muse", e.target.checked); settings("muse"); dlg.querySelector("[name=muse]").focus(); } }))),
      state.settings.muse && h("ol", { class: "soft steps" }, h("li", null, tr("Erlaube Muse in seinen Einstellungen unter „Permissions“ den Zugriff auf Dateien.")), h("li", null, tr("Kopiere diesen Text und schick ihn an Muse.")), h("li", null, tr("Bestätige in Muse, dass es die Dateien lesen und schreiben darf."))),
      state.settings.muse && h("div", { class: "line" }, btn(tr("Text für Muse kopieren"), museText, "main")),
      h("p", { class: "soft lead" }, tr("Was Muse liest, geht an Meta: Termine, auch aus dem geholten Kalender, To-dos, Deadlines, Ideen und Pläne mit Notizen."))],
    daten: () => [tr("Daten und Sicherung"), h("p", { class: "soft lead" }, tr("Deine Daten liegen auf diesem PC, im Ordner „Lernplaner“ in deinem Benutzerordner. Jeden Tag wird dort eine Sicherung angelegt, geöffnete Buchdateien sind darin nicht enthalten. Nach außen geht nur etwas, wenn du den iCloud-Link, die Buchsuche, Online-Stimmen, Claude oder einen verbundenen KI-Agenten benutzt.")),
      h("div", { class: "line" }, btn(tr("Sicherung speichern"), exportData), fileBtn(tr("Sicherung laden"), ".json", restore))],
    info: () => [tr("Über Know What"), h("p", { class: "soft lead" }, `Know What ${L.VERSION}`), sources()],
  };
  const [title, ...body] = pages[page]?.() ?? [tr(views[page][0]), group(...all[page].map(field)), page === "ideen" && h("p", { class: "soft lead" }, tr("{idee}, {notiz} und {id} werden ersetzt. Leer lassen für den Standard."))];
  dlg.replaceChildren(h("div", { class: "settings", onkeydown: (e) => { if (e.key === "Escape") document.activeElement.blur(); } }, // what is still being typed counts too
    h("div", { class: "sethead" }, page && iconBtn("left", tr("Zurück"), () => settings()), h("h2", { id: "dialog-title" }, title),
      btn(tr("Fertig"), () => dlg.close(), "main")), ...body.filter(Boolean)));
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
/** What the user sends to Muse once. The folder is the one of this PC. */
async function museText() {
  try {
    const { folder } = await (await fetch("api/muse")).json();
    await navigator.clipboard.writeText(tr("Verbinde dich mit meiner App Know What auf diesem PC. Lies die Datei {file} und arbeite genau danach. Merk dir das als Skill, damit du es beim nächsten Mal gleich kannst. Sag mir dann, was heute ansteht.", { file: `${folder}\\ANLEITUNG.md` }));
    toast(tr("Kopiert. Jetzt in Muse einfügen und abschicken."));
  } catch { toast(tr("Kopieren ging nicht. Lade die App neu und versuch es noch einmal.")); }
}
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
/** Without the secret calendar link: the file may be passed on. */
const exportData = () => download(`know-what-${today()}.json`, JSON.stringify({ ...state, calendarUrl: "" }, null, 1), "application/json");
async function restore(chosen) {
  try {
    const raw = JSON.parse(await chosen.text());
    const data = raw.data && raw.rev !== undefined ? raw.data : raw; // also accepts the daily backups
    if (!Array.isArray(data.deadlines) || !Array.isArray(data.cards)) throw new Error();
    ask(tr("Sicherung laden?"), tr("Alle jetzigen Daten werden durch diese Sicherung ersetzt."), tr("Ersetzen"), async () => {
      if (broken) {
        const res = await fetch("api/repair", { method: "POST", body: JSON.stringify({ data: L.normalise(data) }) }).catch(() => null);
        const now = res?.status === 409 && await fetch("api/data").then((r) => r.json()).catch(() => null); // the file itself can be read, only its content was no good
        const saved = now ? await fetch("api/data", { method: "POST", body: JSON.stringify({ rev: now.rev, data: L.normalise(data) }) }).catch(() => null) : res;
        if (!saved?.ok) { toast(tr("Das hat nicht geklappt.")); return; }
        location.reload();
        return;
      }
      state = { ...L.normalise(data), timer: null, calendarUrl: data.calendarUrl || state.calendarUrl }; // a clock from then would show days
      $("dialog").close();
      commit();
      toast(tr("Sicherung geladen."));
    });
  } catch { toast(tr("Das ist keine Know-What-Sicherung.")); }
}

// ---- Start ----
const ping = () => fetch("api/ping", { method: "POST" }).catch(() => {});
let shownDay = today();
setInterval(() => {
  ping();
  showNow();
  refreshUpcoming();
  if (shownDay !== today()) { if (week === L.monday(shownDay)) week = L.monday(today()); shownDay = today(); if (!$("dialog").open) render(); }
}, 20000);
addEventListener("pagehide", () => navigator.sendBeacon("api/bye"));
addEventListener("beforeunload", (e) => { if (dirty || busy || boardWriting()) e.preventDefault(); });
ping();
let broken = false; // the data file cannot be read
load().then(() => {
  const folded = F.fold(state.learned, today()), tidy = folded !== state.learned;
  state.learned = folded;
  if (!uses(view)) view = inBar()[0] || "apps";
  if (state.plans.filter(L.dropEmpty).length || tidy) { dirty = true; setTimeout(flush); }
  render();
}).catch((err) => {
  broken = true;
  setLanguage(navigator.language.slice(0, 2)); // the chosen one is in the file
  $("main").replaceChildren(h("h1", null, tr("Deine Daten lassen sich nicht öffnen")),
    h("p", null, tr("Es wurde nichts überschrieben. Im Ordner „Lernplaner\\sicherungen“ in deinem Benutzerordner liegen tägliche Kopien.")), h("p", { class: "soft" }, String(err.message)),
    h("p", null, fileBtn(tr("Sicherung laden"), ".json", restore, "main")));
});
