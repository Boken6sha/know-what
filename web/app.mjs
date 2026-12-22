import * as L from "./logic.mjs";
import { exportIcs, importIcs } from "./ics.mjs";

const $ = (id) => document.getElementById(id);
const LANGS = [["", "Keine (kein Sprachfach)"], ["en-GB", "Englisch"], ["es-ES", "Spanisch"], ["fr-FR", "Französisch"],
  ["pl-PL", "Polnisch"], ["it-IT", "Italienisch"], ["zh-CN", "Chinesisch"], ["ja-JP", "Japanisch"], ["de-DE", "Deutsch"]];
const PIECE = [["neu", "Neu"], ["uebe", "Übe ich"], ["kann", "Kann ich"]];
const BOOK = [["lese", "Lese ich"], ["will", "Will ich lesen"], ["fertig", "Gelesen"]];

let state = L.emptyState();
let rev = 0;
let view = "heute";
let week = L.monday(L.isoDay());
let study = null;
const today = () => L.isoDay();
const uid = () => crypto.randomUUID();
const byId = (list, id) => list.find((x) => x.id === id);
const label = (options, value) => options.find(([v]) => v === value)?.[1] ?? value;
const sum = (list, key) => list.reduce((s, x) => s + (x[key] || 0), 0);

// ---- Building elements. Text is always set as text, never as HTML. ----
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "checked" || k === "value" || k === "disabled") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
const btn = (text, onclick, cls, extra) => h("button", { type: "button", class: cls, onclick, ...extra }, text);
const panel = (title, ...kids) => h("section", { class: "panel" }, title && h("h2", null, title), ...kids);
const head = (title, ...acts) => h("div", { class: "head" }, h("h1", null, title), ...acts);
const hint = (text) => h("p", { class: "soft" }, text);
function bar(part, whole) {
  const fill = h("i");
  fill.style.width = `${Math.min(100, whole ? (100 * part) / whole : 0)}%`;
  return h("div", { class: "bar" }, fill);
}

const fmt = (day, opts) => new Intl.DateTimeFormat("de-DE", { timeZone: "UTC", ...opts }).format(new Date(`${day}T00:00:00Z`));
const shortDay = (day) => fmt(day, { weekday: "short", day: "numeric", month: "short" });
const time = (min) => (min < 60 ? `${min} Min.` : `${Math.floor(min / 60)} Std.${min % 60 ? ` ${min % 60} Min.` : ""}`);
const short = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} h`;
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
function dueText(due) {
  const n = L.daysBetween(today(), due);
  if (n < 0) return `${many(-n, "Tag", "Tage")} überfällig`;
  return n === 0 ? "heute fällig" : n === 1 ? "morgen fällig" : `noch ${n} Tage`;
}

let toastTimer;
function toast(text) {
  $("toast").textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").textContent = ""; }, 5000);
}

// ---- Saving ----
let dirty = false, busy = false;
async function load() {
  const res = await fetch("api/data");
  const body = await res.json();
  if (!res.ok) throw new Error(body.error);
  rev = body.rev;
  state = L.normalise(body.data);
}
async function flush() {
  if (busy) return;
  busy = true;
  while (dirty) {
    dirty = false;
    try {
      const res = await fetch("api/data", { method: "POST", body: JSON.stringify({ rev, data: state }) });
      if (res.status === 409) {
        await load();
        dirty = false;
        render();
        toast("In einem anderen Fenster wurde etwas geändert. Der neue Stand ist geladen, bitte die letzte Eingabe wiederholen.");
      } else if (!res.ok) throw new Error((await res.json()).error);
      else rev = (await res.json()).rev;
    } catch {
      dirty = true;
      toast("Speichern hat nicht geklappt. Lass das Fenster offen, ich versuche es weiter.");
      setTimeout(flush, 5000);
      break;
    }
  }
  busy = false;
}
function commit() { dirty = true; render(); flush(); }

// ---- Forms ----
/** fields: {key, label, type, options, required, min, max}. onSave gets the typed values. */
function form(title, fields, values, onSave, onDelete) {
  const dlg = $("dialog");
  const inputs = {};
  const body = fields.map((f) => {
    const common = { name: f.key, required: f.required, min: f.min, max: f.max, step: f.step, placeholder: f.placeholder };
    const value = values[f.key] ?? "";
    let el;
    if (f.options) {
      el = h("select", common, f.options.map(([v, t]) => h("option", { value: v }, t)));
      el.value = value;
      if (el.selectedIndex < 0) el.selectedIndex = 0;
    } else if (f.type === "textarea") el = h("textarea", { ...common, rows: f.rows || 3, value });
    else el = h("input", { ...common, type: f.type || "text", value });
    inputs[f.key] = el;
    return h("label", null, f.label, el);
  });
  const submit = (e) => {
    e.preventDefault();
    const out = {};
    for (const f of fields) {
      const raw = inputs[f.key].value.trim();
      if (f.required && !raw) { inputs[f.key].focus(); toast(`Bitte „${f.label}“ ausfüllen.`); return; }
      out[f.key] = f.type === "number" ? (raw === "" ? 0 : Number(raw)) : raw;
    }
    dlg.close();
    onSave(out);
  };
  dlg.replaceChildren(h("form", { onsubmit: submit }, h("h2", null, title), body,
    h("div", { class: "foot" },
      onDelete && btn("Löschen", () => { if (confirm("Wirklich löschen?")) { dlg.close(); onDelete(); } }),
      h("span"), btn("Abbrechen", () => dlg.close()), h("button", { class: "main" }, "Speichern"))));
  dlg.showModal();
}
/** Add to or change an entry in one of the lists. */
function edit(list, item, title, fields, defaults, onDelete) {
  form(title, fields, item || defaults, (v) => {
    if (item) Object.assign(item, v);
    else state[list].push({ id: uid(), ...defaults, ...v });
    commit();
  }, item && (() => { state[list] = state[list].filter((x) => x !== item); onDelete?.(); commit(); }));
}

const editDeadline = (d) => edit("deadlines", d, d ? "Deadline bearbeiten" : "Neue Deadline", [
  { key: "title", label: "Was ist fällig?", required: true },
  { key: "area", label: "Fach oder Bereich" },
  { key: "due", label: "Fällig am", type: "date", required: true },
  { key: "effort", label: "Geschätzter Aufwand in Stunden", type: "number", min: 0, max: 1000, step: 0.5 },
  { key: "note", label: "Notiz", type: "textarea" },
], { title: "", area: "", due: L.addDays(today(), 7), effort: 0, note: "", done: null }, () => {
  // Finished blocks stay as history; planned ones go with the deadline.
  state.blocks = state.blocks.filter((b) => b.deadlineId !== d.id || b.done);
});

const editBlock = (b, date) => edit("blocks", b, b ? "Termin bearbeiten" : "Neuer Lerntermin", [
  { key: "title", label: "Was machst du?", required: true },
  { key: "date", label: "Tag", type: "date", required: true },
  { key: "time", label: "Uhrzeit (optional)", type: "time" },
  { key: "minutes", label: "Dauer in Minuten", type: "number", min: 5, max: 720, required: true },
  { key: "deadlineId", label: "Gehört zu", options: [["", "Keiner Deadline"],
    ...state.deadlines.filter((d) => !d.done || d.id === b?.deadlineId).map((d) => [d.id, d.title])] },
], { title: "", date: date || today(), time: "", minutes: 45, deadlineId: "", done: false });

const editDeck = (d) => edit("decks", d, d ? "Stapel bearbeiten" : "Neuer Stapel", [
  { key: "name", label: "Name", required: true, placeholder: "z. B. Französisch A2" },
  { key: "lang", label: "Sprache der Vorderseite (zum Vorlesen)", options: LANGS },
  { key: "mode", label: "Abfragen", options: [["vor", "Vorderseite zeigen"], ["rueck", "Rückseite zeigen"], ["mix", "Gemischt"]] },
], { name: "", lang: "", mode: "vor" }, () => { state.cards = state.cards.filter((c) => c.deckId !== d.id); });

const editCard = (c, deckId) => edit("cards", c, c ? "Karte bearbeiten" : "Neue Karte", [
  { key: "front", label: "Vorderseite", type: "textarea", rows: 2, required: true },
  { key: "back", label: "Rückseite", type: "textarea", rows: 2, required: true },
], { ...L.newCard("", ""), deckId });

const importCards = (deck) => form(`Karten in „${deck.name}“ einfügen`, [
  { key: "text", label: "Eine Karte pro Zeile: Vorderseite; Rückseite", type: "textarea", rows: 10, required: true,
    placeholder: "la maison; das Haus\nle livre; das Buch" },
], {}, ({ text }) => {
  const { cards, bad } = L.parseCards(text);
  const known = new Set(state.cards.filter((c) => c.deckId === deck.id).map((c) => c.front));
  let added = 0;
  for (const c of cards) {
    if (known.has(c.front)) continue;
    known.add(c.front);
    state.cards.push({ id: uid(), deckId: deck.id, ...L.newCard(c.front, c.back) });
    added += 1;
  }
  commit();
  const skipped = cards.length - added;
  toast([many(added, "Karte", "Karten") + " hinzugefügt", skipped && `${skipped} schon vorhanden`,
    bad.length && `${many(bad.length, "Zeile", "Zeilen")} nicht erkannt: „${bad[0].slice(0, 40)}“`].filter(Boolean).join(", "));
});

const editPiece = (p) => edit("pieces", p, p ? "Stück bearbeiten" : "Neues Stück", [
  { key: "title", label: "Stück oder Übung", required: true },
  { key: "instrument", label: "Instrument" },
  { key: "status", label: "Stand", options: PIECE },
  { key: "bpm", label: "Aktuelles Tempo (BPM)", type: "number", min: 0, max: 300 },
  { key: "target", label: "Zieltempo (BPM)", type: "number", min: 0, max: 300 },
  { key: "note", label: "Woran arbeitest du?", type: "textarea" },
], { title: "", instrument: state.pieces.at(-1)?.instrument || "", status: "neu", bpm: 0, target: 0, note: "" });

const editBook = (b) => edit("books", b, b ? "Buch bearbeiten" : "Neues Buch", [
  { key: "title", label: "Titel", required: true },
  { key: "author", label: "Autor oder Autorin" },
  { key: "status", label: "Stand", options: BOOK },
  { key: "pages", label: "Seiten insgesamt", type: "number", min: 0, max: 20000 },
  { key: "page", label: "Aktuelle Seite", type: "number", min: 0, max: 20000 },
  { key: "target", label: "Fertig bis (optional)", type: "date" },
  { key: "rating", label: "Bewertung", options: [["", "Keine"], ...[1, 2, 3, 4, 5].map((n) => [String(n), `${n} von 5`])] },
  { key: "note", label: "Notizen", type: "textarea" },
], { title: "", author: "", status: "lese", pages: 0, page: 0, target: "", rating: "", note: "" });

// ---- Views ----
const views = {
  heute: ["Heute", viewToday],
  deadlines: ["Deadlines", viewDeadlines],
  todos: ["To-dos", viewTodos],
  plan: ["Wochenplan", viewWeek],
  karten: ["Karteikarten", viewDecks],
  instrument: ["Instrument", viewPractice],
  buecher: ["Bücher", viewBooks],
  einkauf: ["Einkaufsliste", viewShopping],
};
const openDeadlines = () => state.deadlines.filter((d) => !d.done).sort((a, b) => a.due.localeCompare(b.due));
const dayBlocks = (day) => state.blocks.filter((b) => b.date === day)
  .sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
const practiceToday = () => sum(state.practice.filter((p) => p.date === today()), "minutes");
const go = (name) => { view = name; study = null; render(); $("main").scrollTop = 0; };

function render() {
  const counts = {
    deadlines: state.deadlines.filter((d) => !d.done && d.due <= today()).length,
    karten: L.studyQueue(state, today()).length,
    todos: state.todos.filter((t) => !t.done).length,
    einkauf: state.shopping.filter((t) => !t.done).length,
  };
  $("nav").replaceChildren(
    ...Object.entries(views).map(([key, [name]]) => h("button", { type: "button", onclick: () => go(key), "aria-current": view === key ? "page" : null },
      name, counts[key] ? h("span", { class: `num ${key === "deadlines" ? "alert" : "soft"}` }, String(counts[key])) : null)),
    h("div", { class: "gap" }), btn("Einstellungen", settings, "quiet"));
  $("main").replaceChildren(...(study ? viewStudy() : views[view][1]()).filter(Boolean));
}

function blockRow(b) {
  return h("div", { class: `row ${b.done ? "done" : ""}` },
    h("input", { type: "checkbox", checked: b.done, "aria-label": `${b.title} erledigt`, onchange: (e) => { b.done = e.target.checked; commit(); } }),
    h("div", { class: "grow" }, h("h3", null, b.title), h("p", { class: "soft" }, [b.time, time(b.minutes)].filter(Boolean).join(" · "))),
    btn("Bearbeiten", () => editBlock(b), "quiet"));
}
function deadlineRow(d, full) {
  const spent = sum(state.blocks.filter((b) => b.deadlineId === d.id && b.done), "minutes");
  const open = L.openMinutes(state, d, today());
  return h("div", { class: `row ${d.done ? "done" : ""}` },
    h("input", { type: "checkbox", checked: !!d.done, "aria-label": `${d.title} erledigt`, onchange: (e) => { d.done = e.target.checked ? today() : null; commit(); } }),
    h("div", { class: "grow" }, h("h3", null, d.title),
      h("p", { class: "soft" }, [d.area, shortDay(d.due)].filter(Boolean).join(" · "),
        !d.done && [" · ", h("span", { class: d.due <= today() ? "alert" : null }, dueText(d.due))]),
      full && d.effort > 0 && !d.done && [bar(spent, d.effort * 60),
        h("p", { class: "soft" }, `${time(spent)} von ${time(Math.round(d.effort * 60))} geschafft${open ? `, ${time(open)} noch nicht eingeplant` : ""}`)],
      full && d.note && h("p", null, d.note)),
    full && h("div", { class: "acts" },
      !d.done && open > 0 && d.due >= today() && btn("Einplanen", () => plan(d)),
      btn("Bearbeiten", () => editDeadline(d), "quiet")));
}
function plan(d) {
  const { blocks, rest } = L.planDeadline(state, d, today());
  state.blocks.push(...blocks.map((b) => ({ id: uid(), title: d.title, time: "", deadlineId: d.id, done: false, ...b })));
  commit();
  const done = blocks.length ? `${many(blocks.length, "Termin", "Termine")} im Wochenplan eingetragen.` : "";
  toast(rest ? `${done} ${time(rest)} passen nicht mehr vor die Deadline. Erhöhe das Tageslimit oder kürze den Aufwand.`.trim() : done);
}

function viewToday() {
  const blocks = dayBlocks(today());
  const soon = openDeadlines().filter((d) => d.due <= L.addDays(today(), 7));
  const cards = L.studyQueue(state, today()).length;
  const played = practiceToday();
  const goal = state.settings.practiceGoal;
  const reading = state.books.filter((b) => b.status === "lese");
  const todos = openTodos().filter((t) => !t.due || t.due <= today());
  return [
    head(fmt(today(), { weekday: "long", day: "numeric", month: "long" }), btn("Deadline", () => editDeadline()), btn("Lerntermin", () => editBlock(), "main")),
    h("div", { class: "two" },
      panel("Dein Plan", dayEvents(today()).map((e) => h("div", { class: "row" }, h("div", { class: "grow" }, h("h3", null, e.title), h("p", { class: "soft" }, `Kalender · ${eventTime(e)}`)))),
        blocks.map(blockRow), !blocks.length && !dayEvents(today()).length && hint("Für heute ist nichts eingeplant.")),
      panel("To-dos", todos.length ? todos.slice(0, 6).map(todoRow) : hint("Nichts offen."),
        todos.length > 6 && h("div", { class: "line" }, btn(`Alle ${todos.length} zeigen`, () => go("todos")))),
      panel("Nächste 7 Tage", soon.length ? soon.map((d) => deadlineRow(d)) : hint("Keine Deadline in den nächsten 7 Tagen.")),
      panel("Karteikarten",
        h("p", null, cards ? `${many(cards, "Karte wartet", "Karten warten")} auf dich.` : state.cards.length ? "Für heute ist alles gelernt." : "Leg deinen ersten Stapel an."),
        h("div", { class: "line" }, cards ? btn("Jetzt lernen", () => startStudy(null), "main") : btn("Zu den Stapeln", () => go("karten")))),
      panel("Instrument", h("p", null, `${played} von ${goal} Minuten geübt`), bar(played, goal),
        h("div", { class: "line" }, btn(state.timer ? "Übung läuft" : "Üben", () => go("instrument")))),
      panel("Bücher", reading.length ? reading.map(bookRow) : hint("Du liest gerade kein Buch."))),
  ];
}

function viewDeadlines() {
  const done = state.deadlines.filter((d) => d.done).sort((a, b) => b.done.localeCompare(a.done));
  const open = openDeadlines();
  return [head("Deadlines", btn("Neue Deadline", () => editDeadline(), "main")),
    panel(null, open.length ? open.map((d) => deadlineRow(d, true))
      : hint("Trag ein, was wann fertig sein muss. Mit einem geschätzten Aufwand verteilt „Einplanen“ die Arbeit auf die Tage davor.")),
    done.length > 0 && panel("Erledigt", done.map((d) => deadlineRow(d, true)))];
}

// ---- To-dos and shopping: type, press Enter, tick off ----
const openTodos = () => state.todos.filter((t) => !t.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
const editTodo = (t) => edit("todos", t, "To-do bearbeiten", [
  { key: "title", label: "Aufgabe", required: true },
  { key: "due", label: "Bis wann (optional)", type: "date" },
], {});
const editItem = (t) => edit("shopping", t, "Eintrag bearbeiten", [{ key: "title", label: "Was brauchst du?", required: true }], {});
const tick = (t) => h("input", { type: "checkbox", checked: t.done, "aria-label": `${t.title} erledigt`, onchange: (e) => { t.done = e.target.checked; commit(); } });
function todoRow(t) {
  return h("div", { class: `row ${t.done ? "done" : ""}` }, tick(t),
    h("div", { class: "grow" }, h("h3", null, t.title), t.due && !t.done && h("p", { class: t.due <= today() ? "alert" : "soft" }, `${shortDay(t.due)}, ${dueText(t.due)}`)),
    btn("Bearbeiten", () => editTodo(t), "quiet"));
}
const itemRow = (t) => h("div", { class: `row ${t.done ? "done" : ""}` }, tick(t), h("h3", { class: "grow" }, t.title), btn("Bearbeiten", () => editItem(t), "quiet"));
/** split: a comma separates several entries, as in "Milch, Brot". */
function quickAdd(list, placeholder, split) {
  const input = h("input", { id: "quick", placeholder, "aria-label": placeholder });
  return h("form", { class: "quick", onsubmit: (e) => {
    e.preventDefault();
    const titles = (split ? input.value.split(/,(?!\d)/) : [input.value]).map((x) => x.trim()).filter(Boolean);
    if (!titles.length) return;
    state[list].push(...titles.map((title) => ({ id: uid(), title, done: false, ...(list === "todos" && { due: "" }) })));
    commit();
    $("quick").focus();
  } }, input, h("button", { class: "main" }, "Hinzufügen"));
}
function checklist(title, list, open, row, placeholder, split) {
  const done = state[list].filter((t) => t.done);
  return [head(title), quickAdd(list, placeholder, split),
    panel(null, open.length ? open.map(row) : hint("Die Liste ist leer.")),
    done.length > 0 && panel("Erledigt", done.map(row),
      h("div", { class: "line" }, btn("Erledigte entfernen", () => { state[list] = state[list].filter((t) => !t.done); commit(); })))];
}
function viewTodos() { return checklist("To-dos", "todos", openTodos(), todoRow, "Neue Aufgabe", false); }
function viewShopping() { return checklist("Einkaufsliste", "shopping", state.shopping.filter((t) => !t.done), itemRow, "Milch, Brot, Äpfel", true); }

function viewWeek() {
  const days = Array.from({ length: 7 }, (_, i) => L.addDays(week, i));
  const late = state.blocks.filter((b) => !b.done && b.date < today());
  const move = (n) => () => { week = L.addDays(week, n); render(); };
  return [
    head(`${fmt(days[0], { day: "numeric", month: "short" })} bis ${fmt(days[6], { day: "numeric", month: "short", year: "numeric" })}`,
      btn("Zurück", move(-7)), btn("Diese Woche", () => { week = L.monday(today()); render(); }), btn("Weiter", move(7)), btn("Kalender", calendarDialog),
      btn("Lerntermin", () => editBlock(null, days.includes(today()) ? today() : days[0]), "main")),
    late.length > 0 && h("div", { class: "panel row" }, h("p", { class: "grow" }, `${many(late.length, "alter Termin ist", "alte Termine sind")} noch offen.`),
      btn("Auf heute verschieben", () => { late.forEach((b) => { b.date = today(); }); commit(); })),
    h("div", { class: "week" }, days.map((day) => {
      const blocks = dayBlocks(day);
      return h("section", { class: `day ${day === today() ? "today" : ""}` },
        h("header", null, h("h2", null, fmt(day, { weekday: "short", day: "numeric" })), h("span", { class: "soft" }, blocks.length ? short(sum(blocks, "minutes")) : "")),
        state.deadlines.filter((d) => d.due === day && !d.done).map((d) => h("div", { class: "block due" }, h("button", { type: "button", onclick: () => editDeadline(d) }, `Fällig: ${d.title}`))),
        dayEvents(day).map((e) => h("div", { class: "block event" }, h("button", { type: "button", onclick: () => removeEvent(e) }, e.title), h("div", { class: "soft" }, eventTime(e)))),
        blocks.map((b) => h("div", { class: `block ${b.done ? "done" : ""}` },
          h("button", { type: "button", onclick: () => editBlock(b) }, b.title),
          h("label", { class: "soft" }, h("input", { type: "checkbox", checked: b.done, "aria-label": `${b.title} erledigt`, onchange: (e) => { b.done = e.target.checked; commit(); } }),
            [b.time, short(b.minutes)].filter(Boolean).join(" · ")))),
        btn("+", () => editBlock(null, day), "quiet", { "aria-label": `Lerntermin am ${shortDay(day)}` }));
    })),
  ];
}

// ---- Appointments from Apple Calendar ----
const dayEvents = (day) => state.events.filter((e) => e.date === day).sort((a, b) => a.time.localeCompare(b.time));
const eventTime = (e) => (e.time ? [e.time, e.minutes && short(e.minutes)].filter(Boolean).join(" · ") : "ganztägig");
function removeEvent(e) {
  if (!confirm(`„${e.title}“ nur hier im Lernplaner entfernen? In deinem Apple Kalender bleibt der Termin.`)) return;
  state.events = state.events.filter((x) => x !== e);
  commit();
}
/** source "link" replaces everything read from the link before; a file replaces events it contains. */
function takeCalendar(text, source) {
  const { events, partial } = importIcs(text, L.addDays(today(), -7), L.addDays(today(), 365));
  const uids = new Set(events.map((e) => e.uid));
  state.events = [...state.events.filter((e) => !uids.has(e.uid) && !(source === "link" && e.source === "link")),
    ...events.map((e) => ({ ...e, source }))];
  commit();
  toast(`${many(events.length, "Termin", "Termine")} übernommen.${partial ? ` Bei ${many(partial, "Serie", "Serien")} konnte ich nur den ersten Termin lesen.` : ""}`);
}
async function fromLink(url) {
  toast("Kalender wird geladen …");
  try {
    const res = await fetch("api/calendar", { method: "POST", body: JSON.stringify({ url }) });
    if (res.status === 400) { toast("Das ist kein iCloud-Kalenderlink. Er beginnt mit webcal:// und enthält icloud.com."); return; }
    if (!res.ok) throw new Error();
    state.calendarUrl = url;
    takeCalendar((await res.json()).text, "link");
  } catch { toast("Der Kalender ließ sich nicht laden. Prüfe das Internet und ob der Kalender noch als öffentlich geteilt ist."); }
}
function calendarDialog() {
  const dlg = $("dialog");
  const link = h("input", { value: state.calendarUrl, placeholder: "webcal://p01-caldav.icloud.com/published/…", "aria-label": "iCloud-Kalenderlink" });
  const file = h("input", { type: "file", accept: ".ics,text/calendar", onchange: async (e) => {
    try { takeCalendar(await e.target.files[0].text(), "file"); dlg.close(); } catch { toast("Das ist keine Kalenderdatei (.ics)."); }
  } });
  dlg.replaceChildren(h("h2", null, "Apple Kalender"),
    h("label", null, "Termine aus einer Datei holen (.ics)", file),
    h("form", { onsubmit: (e) => { e.preventDefault(); dlg.close(); fromLink(link.value.trim()); } },
      h("label", null, "Oder über einen iCloud-Link", link),
      h("p", { class: "soft small" }, "iPhone: Kalender öffnen, unten „Kalender“, beim gewünschten Kalender auf das i, „Öffentlicher Kalender“ einschalten und den Link kopieren. Wer den Link kennt, kann diesen Kalender lesen."),
      h("div", { class: "line" }, h("button", null, "Vom Link laden"))),
    h("hr"), h("p", { class: "soft small" }, "Deine offenen Lerntermine und Deadlines als Kalenderdatei. Schick sie dir per Mail und öffne sie auf dem iPhone, oder öffne sie am Mac."),
    h("div", { class: "line" }, btn("Für Apple Kalender speichern", () => { download(`lernplaner-${today()}.ics`, exportIcs(state, today()), "text/calendar"); dlg.close(); }, "main")),
    h("div", { class: "foot" }, state.events.length > 0 && btn("Geholte Termine entfernen", () => { if (confirm("Alle geholten Termine aus dem Lernplaner entfernen?")) { state.events = []; dlg.close(); commit(); } }, "quiet"),
      h("span"), btn("Schließen", () => dlg.close())));
  dlg.showModal();
}

let openDeck = null;
function viewDecks() {
  const deck = byId(state.decks, openDeck);
  if (deck) return viewDeck(deck);
  const queue = L.studyQueue(state, today()).length;
  return [head("Karteikarten", btn("Neuer Stapel", () => editDeck()), queue > 0 && btn(`Alle lernen (${queue})`, () => startStudy(null), "main")),
    panel(null, state.decks.length ? state.decks.map((d) => {
      const all = state.cards.filter((c) => c.deckId === d.id);
      const n = L.studyQueue(state, today(), d.id).length;
      return h("div", { class: "row" },
        h("div", { class: "grow" }, h("h3", null, d.name), h("p", { class: "soft" }, [d.lang && label(LANGS, d.lang), many(all.length, "Karte", "Karten"), n ? `${n} heute` : "heute fertig"].filter(Boolean).join(" · "))),
        h("div", { class: "acts" }, btn("Öffnen", () => { openDeck = d.id; render(); }), n > 0 && btn("Lernen", () => startStudy(d.id), "main")));
    }) : hint("Leg einen Stapel an, zum Beispiel für eine Sprache oder ein Prüfungsfach. Du kannst danach ganze Vokabellisten auf einmal einfügen."))];
}
function viewDeck(deck) {
  const cards = state.cards.filter((c) => c.deckId === deck.id);
  return [head(deck.name, btn("Alle Stapel", () => { openDeck = null; render(); }), btn("Stapel bearbeiten", () => editDeck(deck)),
    btn("Liste einfügen", () => importCards(deck)), btn("Neue Karte", () => editCard(null, deck.id), "main")),
  panel(null, cards.length ? cards.map((c) => h("div", { class: "row" },
    h("div", { class: "grow" }, h("h3", null, c.front), h("p", null, c.back)),
    h("span", { class: "soft" }, !c.due ? "neu" : c.due <= today() ? "heute" : shortDay(c.due)),
    btn("Bearbeiten", () => editCard(c), "quiet"))) : hint("Noch keine Karten. Füge eine Liste ein oder leg einzelne Karten an."))];
}

function startStudy(deckId) {
  study = { queue: L.studyQueue(state, today(), deckId).map((c) => c.id), shown: false, count: 0, flip: Math.random() < 0.5 };
  render();
}
function speak(text, lang) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  const voices = speechSynthesis.getVoices();
  const voice = voices.find((v) => v.lang === lang) || voices.find((v) => v.lang.slice(0, 2) === lang.slice(0, 2));
  if (!voice) { toast(`Für ${label(LANGS, lang)} fehlt eine Stimme. Du kannst sie in den Windows-Einstellungen unter „Sprache“ hinzufügen.`); return; }
  u.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
function grade(card, g) {
  if (!card.due) state.newSeen[today()] = (state.newSeen[today()] || 0) + 1;
  state.reviews[today()] = (state.reviews[today()] || 0) + 1;
  Object.assign(card, L.rate(card, g, today()));
  study.queue.shift();
  if (g === 0) study.queue.push(card.id);
  study.count += 1;
  study.shown = false;
  study.flip = Math.random() < 0.5;
  commit();
}
function viewStudy() {
  while (study.queue.length && !byId(state.cards, study.queue[0])) study.queue.shift();
  const card = byId(state.cards, study.queue[0]);
  const end = () => { study = null; render(); };
  if (!card) return [h("div", { class: "study" }, h("h1", null, "Geschafft"), h("p", { class: "soft" }, `${many(study.count, "Antwort", "Antworten")} in dieser Runde.`),
    h("div", { class: "grades line" }, btn("Fertig", end, "main")))];
  const deck = byId(state.decks, card.deckId) || {};
  const flip = deck.mode === "rueck" || (deck.mode === "mix" && study.flip);
  const [ask, answer] = flip ? [card.back, card.front] : [card.front, card.back];
  const next = (g) => { const c = L.rate(card, g, today()); return c.interval ? many(c.interval, "Tag", "Tage") : "gleich noch mal"; };
  return [h("div", { class: "study" },
    h("p", { class: "soft" }, `${deck.name || ""} · noch ${study.queue.length}`),
    h("div", { class: "face" }, h("div", null, ask), study.shown && h("div", { class: "back" }, answer)),
    study.shown
      ? h("div", { class: "grades" }, ["Nochmal", "Schwer", "Gut", "Leicht"].map((name, g) => h("button", { type: "button", class: g === 2 ? "main" : null, onclick: () => grade(card, g) }, name, h("small", null, next(g)))))
      : h("div", { class: "grades" }, btn("Antwort zeigen", () => { study.shown = true; render(); }, "main")),
    h("div", { class: "grades line" }, deck.lang && (!flip || study.shown) && btn("Vorlesen", () => speak(card.front, deck.lang), "quiet"), btn("Beenden", end, "quiet")),
    h("p", { class: "soft" }, "Leertaste zeigt die Antwort, 1 bis 4 bewertet."))];
}
document.addEventListener("keydown", (e) => {
  if (!study || $("dialog").open || e.ctrlKey || e.altKey || e.metaKey) return;
  const card = byId(state.cards, study.queue[0]);
  if (!card) return;
  if (!study.shown && e.key === " ") { e.preventDefault(); study.shown = true; render(); }
  else if (study.shown && "1234".includes(e.key)) grade(card, Number(e.key) - 1);
});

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

function logPractice(minutes, pieceId) {
  const piece = byId(state.pieces, pieceId);
  form("Übung eintragen", [
    { key: "date", label: "Tag", type: "date", required: true },
    { key: "minutes", label: "Minuten", type: "number", min: 1, max: 720, required: true },
    { key: "pieceId", label: "Stück", options: [["", "Allgemein"], ...state.pieces.map((p) => [p.id, p.title])] },
    { key: "bpm", label: "Erreichtes Tempo (BPM, optional)", type: "number", min: 0, max: 300 },
    { key: "note", label: "Was lief gut, was noch nicht?", type: "textarea" },
  ], { date: today(), minutes, pieceId, bpm: piece?.bpm || "" }, (v) => {
    state.practice.push({ id: uid(), ...v });
    const p = byId(state.pieces, v.pieceId);
    if (p && v.bpm) p.bpm = v.bpm;
    if (p?.status === "neu") p.status = "uebe";
    state.timer = null;
    commit();
  });
}
function viewPractice() {
  const goal = state.settings.practiceGoal, played = practiceToday();
  const days = L.streak(state.practice.map((p) => p.date), today());
  const weekMin = sum(state.practice.filter((p) => p.date >= L.monday(today()) && p.date <= today()), "minutes");
  const log = [...state.practice].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  const start = (pieceId) => { state.timer = { start: Date.now(), pieceId }; commit(); };
  const bpm = h("input", { type: "number", min: 30, max: 300, value: metro.bpm, "aria-label": "Tempo in BPM",
    onchange: (e) => { metro.bpm = Math.min(300, Math.max(30, Number(e.target.value) || 80)); e.target.value = metro.bpm; } });
  return [head("Instrument", btn("Übung eintragen", () => logPractice(goal, "")), btn("Neues Stück", () => editPiece(), "main")),
    h("div", { class: "two" },
      panel(state.timer ? `Du übst: ${byId(state.pieces, state.timer.pieceId)?.title || "Allgemein"}` : "Übungszeit",
        h("p", { class: "clock num", id: "clock" }, state.timer ? clock(elapsed()) : "00:00:00"),
        h("p", { class: "soft" }, `Heute ${played} von ${goal} Min. · diese Woche ${time(weekMin)} · ${many(days, "Tag", "Tage")} in Folge`), bar(played, goal),
        h("div", { class: "line" }, state.timer
          ? [btn("Stopp und eintragen", () => logPractice(Math.min(720, Math.max(1, Math.round(elapsed() / 60))), state.timer.pieceId), "main"),
            btn("Verwerfen", () => { state.timer = null; commit(); }, "quiet")]
          : btn("Start", () => start(""), "main"))),
      panel("Metronom", h("div", { class: "line" }, bpm, h("span", { class: "soft" }, "BPM"), btn(metro.timer ? "Stopp" : "Start", metroToggle)))),
    panel("Stücke", state.pieces.length ? state.pieces.map((p) => h("div", { class: "row" },
      h("div", { class: "grow" }, h("h3", null, p.title),
        h("p", { class: "soft" }, [p.instrument, label(PIECE, p.status), p.bpm ? `${p.bpm}${p.target ? ` von ${p.target}` : ""} BPM` : "",
          time(sum(state.practice.filter((x) => x.pieceId === p.id), "minutes"))].filter(Boolean).join(" · ")),
        p.target > 0 && bar(p.bpm, p.target), p.note && h("p", null, p.note)),
      h("div", { class: "acts" }, !state.timer && btn("Üben", () => { if (p.bpm >= 30) metro.bpm = p.bpm; start(p.id); }), btn("Bearbeiten", () => editPiece(p), "quiet"))))
      : hint("Trag Stücke, Tonleitern oder Übungen ein und verfolge dein Tempo.")),
    log.length > 0 && panel("Zuletzt geübt", log.map((p) => h("div", { class: "row" },
      h("div", { class: "grow" }, h("h3", null, byId(state.pieces, p.pieceId)?.title || "Allgemein"),
        h("p", { class: "soft" }, [shortDay(p.date), time(p.minutes), p.bpm && `${p.bpm} BPM`].filter(Boolean).join(" · ")), p.note && h("p", null, p.note)),
      btn("Löschen", () => { if (confirm("Diesen Eintrag löschen?")) { state.practice = state.practice.filter((x) => x !== p); commit(); } }, "quiet"))))];
}

function readTo(b) {
  form(b.title, [{ key: "page", label: `Auf welcher Seite bist du?${b.pages ? ` (von ${b.pages})` : ""}`, type: "number", min: 0, max: b.pages || 20000, required: true }],
    { page: b.page }, ({ page }) => {
      if (page > b.page) state.reading.push({ date: today(), bookId: b.id, pages: page - b.page });
      b.page = page;
      if (b.pages && page >= b.pages) { b.status = "fertig"; toast("Buch fertig gelesen."); }
      commit();
    });
}
function bookRow(b) {
  const daily = L.pagesPerDay(b, today());
  return h("div", { class: "row" }, h("div", { class: "grow" }, h("h3", null, b.title),
    h("p", { class: "soft" }, [b.author, b.status === "lese" && b.pages ? `Seite ${b.page} von ${b.pages}` : b.pages ? `${b.pages} Seiten` : "", b.rating && `${b.rating} von 5`].filter(Boolean).join(" · ")),
    b.status === "lese" && b.pages > 0 && bar(b.page, b.pages),
    daily > 0 && h("p", { class: b.target < today() ? "alert" : "soft" }, b.target < today() ? `Ziel war ${shortDay(b.target)}` : `${many(daily, "Seite", "Seiten")} pro Tag bis ${shortDay(b.target)}`),
    b.note && view === "buecher" && h("p", null, b.note)),
  h("div", { class: "acts" }, b.status === "lese" ? btn("Seite eintragen", () => readTo(b))
    : b.status === "will" && btn("Anfangen", () => { b.status = "lese"; commit(); }), view === "buecher" && btn("Bearbeiten", () => editBook(b), "quiet")));
}
function viewBooks() {
  const pages = sum(state.reading.filter((r) => r.date >= L.addDays(today(), -29)), "pages");
  return [head("Bücher", btn("Neues Buch", () => editBook(), "main")),
    state.books.length === 0 && panel(null, hint("Trag ein, was du liest oder lesen willst. Mit Zieldatum siehst du, wie viele Seiten pro Tag nötig sind.")),
    pages > 0 && h("p", { class: "soft below" }, `${many(pages, "Seite", "Seiten")} in den letzten 30 Tagen`),
    ...BOOK.map(([key, name]) => { const list = state.books.filter((b) => b.status === key); return list.length > 0 && panel(name, list.map(bookRow)); })];
}

function settings() {
  form("Einstellungen", [
    { key: "dailyCap", label: "Lernzeit pro Tag, höchstens (Minuten)", type: "number", min: 15, max: 960, required: true },
    { key: "newPerDay", label: "Neue Karteikarten pro Tag", type: "number", min: 0, max: 500, required: true },
    { key: "practiceGoal", label: "Übungsziel Instrument (Minuten pro Tag)", type: "number", min: 1, max: 600, required: true },
  ], state.settings, (v) => { state.settings = { ...state.settings, ...v }; commit(); });
  const file = h("input", { type: "file", accept: ".json", onchange: restore, "aria-label": "Sicherung laden" });
  $("dialog").firstChild.append(h("hr"), h("p", { class: "soft" }, "Deine Daten liegen nur auf diesem PC, im Ordner „Lernplaner“ in deinem Benutzerordner. Jeden Tag wird dort eine Sicherung angelegt."),
    h("div", { class: "line" }, btn("Sicherung speichern", exportData)), h("label", null, "Sicherung laden", file));
}
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
const exportData = () => download(`lernplaner-${today()}.json`, JSON.stringify(state, null, 1), "application/json");
async function restore(e) {
  try {
    const raw = JSON.parse(await e.target.files[0].text());
    const data = raw.data && raw.rev !== undefined ? raw.data : raw; // also accepts the daily backups
    if (!Array.isArray(data.deadlines) || !Array.isArray(data.cards)) throw new Error();
    if (!confirm("Alle jetzigen Daten durch diese Sicherung ersetzen?")) return;
    state = L.normalise(data);
    $("dialog").close();
    commit();
    toast("Sicherung geladen.");
  } catch { toast("Das ist keine Lernplaner-Sicherung."); }
}

// ---- Start ----
const ping = () => fetch("api/ping", { method: "POST" }).catch(() => {});
let shownDay = today();
setInterval(() => {
  ping();
  if (shownDay !== today()) { shownDay = today(); if (!$("dialog").open) render(); }
}, 20000);
addEventListener("pagehide", () => navigator.sendBeacon("api/bye"));
addEventListener("beforeunload", (e) => { if (dirty || busy) e.preventDefault(); });
ping();
load().then(render).catch((err) => {
  $("main").replaceChildren(h("h1", null, "Deine Daten lassen sich nicht öffnen"),
    h("p", null, "Es wurde nichts überschrieben. Im Ordner „Lernplaner\\sicherungen“ in deinem Benutzerordner liegen tägliche Kopien."), h("p", { class: "soft" }, String(err.message)));
});
