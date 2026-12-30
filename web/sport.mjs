// The sport page: gym, running and bouldering with a week, a plan, entries and progress. The rules are in training.mjs.
import { btn, h, icon, iconBtn, svg } from "./dom.mjs";
import { SPORTS, addDays, fromTo, monday } from "./logic.mjs";
import * as S from "./training.mjs";
import { timesOf } from "./ziele.mjs";
import { locale, tr } from "./i18n.mjs";

export const kindName = (kind) => ({ gym: tr("Gym"), lauf: tr("Joggen"), boulder: tr("Bouldern") })[kind];
export const sportName = (x) => x.title || kindName(x.kind);
const num = (n, digits = 2) => n.toLocaleString(locale(), { maximumFractionDigits: digits });
const kg = (n) => `${num(n)} kg`;
const perKm = (seconds) => `${S.writeTime(seconds)} /km`;
const set = (e) => [e.sets && e.reps ? `${e.sets} × ${e.reps}` : e.reps ? tr("{n} Wdh.", { n: e.reps }) : e.sets ? tr("{n} Serien", { n: e.sets }) : "", e.weight > 0 && kg(e.weight)].filter(Boolean).join(" · ");
const best = (e) => (e.weight > 0 ? `${kg(e.weight)}${e.reps ? ` × ${e.reps}` : ""}` : tr("{n} Wdh.", { n: e.reps }));
const climbed = (w) => Object.entries(w.climbs).sort(([a], [b]) => b - a).map(([g, n]) => `V${g} × ${n}`).join(" · ");
const badge = (kind) => h("span", { class: `sporticon k-${kind}` }, icon(kind));

let shown = ""; // "" is the overview, else one kind
let lift = ""; // the exercise whose course is drawn
let all = false; // the whole history

/** The page. app: what it needs from app.mjs. */
export function sportPage(app) {
  const { state, head, many } = app, pick = (kind) => () => { shown = kind; all = false; app.render(); };
  const add = btn(tr("Eintragen"), () => (shown ? log(app, shown) : app.menu(add, SPORTS.map((k) => [k, kindName(k), () => log(app, k)]))), "main");
  return [head(tr("Sport"), h("div", { class: "segment", role: "group", "aria-label": tr("Ansicht") }, ["", ...SPORTS].map((k) => btn(k ? kindName(k) : tr("Übersicht"), pick(k), null, { "aria-pressed": String(shown === k) }))),
    btn(tr("Trainingsplan"), app.trainingPlan), add),
  ...(shown ? { gym: gymPage, lauf: runPage, boulder: boulderPage }[shown](app) : [weekPanel(app), h("div", { class: "sports" }, SPORTS.map((k) => card(app, k, pick(k), many)))]),
  shown ? history(app) : h("div", { class: "two" }, app.goals("sport"), history(app))];
}

// ---- The week ----
/** Sessions a week: from the training plan, else the number in the settings. */
const goalOf = (state) => state.goals.filter((g) => SPORTS.includes(g.area)).reduce((s, g) => s + timesOf(g), 0) || state.settings.sportGoal;
/** How the week stands against the goal: { goal, done, say }. */
function standing({ state, today, many }) {
  const goal = goalOf(state), done = S.inWeek(S.trained(state), today()).filter((w) => w.date <= today()).length;
  return { goal, done, say: !goal ? many(done, "Einheit diese Woche", "Einheiten diese Woche") : done >= goal ? tr("Wochenziel geschafft") : done ? tr("Noch {x} bis zum Wochenziel", { x: many(goal - done, "Einheit", "Einheiten") }) : tr("Diese Woche noch kein Sport") };
}
/** For the start page: what is planned today and how the week stands. */
export function todayPanel(app) {
  const list = S.sportOn(app.state, app.today()).filter((x) => !x.block || !app.uses("plan")); // those stand in the plan of the day already
  const now = standing(app), add = btn(tr("Eintragen"), () => app.menu(add, SPORTS.map((k) => [k, kindName(k), () => log(app, k)])));
  return h("section", { class: "panel c-sport" }, h("h2", null, tr("Sport")), list.map((x) => h("div", { class: `row ${x.done ? "done" : ""}` }, badge(x.kind), h("div", { class: "grow" }, h("h3", null, sportName(x)), h("p", { class: "soft num" }, x.workout ? short(app, x.workout) : [fromTo(x), app.time(x.minutes)].filter(Boolean).join(" · "))),
    x.workout ? app.editBtn(sportName(x), () => openSport(app, x, app.today())) : btn(tr("Eintragen"), () => openSport(app, x, app.today())))), h("p", { class: "soft" }, now.say), now.goal > 0 && app.bar(now.done, now.goal), h("div", { class: "line" }, add));
}
/** The days of the running week with what was done and what is planned, and the goal. */
function weekPanel(app) {
  const { state, today, fmt } = app, { goal, done, say } = standing(app), row = S.weeksInRow(S.trained(state), goal, today());
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday(today()), i));
  return h("section", { class: `panel sportweek c-sport ${goal && done >= goal ? "reached" : ""}` },
    h("div", { class: "count" }, h("b", { class: "num" }, goal ? tr("{a} von {b}", { a: done, b: goal }) : String(done)), h("p", null, say), row > 1 && h("p", { class: "soft" }, tr("{n} Wochen in Folge geschafft", { n: row }))),
    h("div", { class: "days" }, days.map((day) => h("div", { class: day === today() ? "today" : "" }, h("span", { class: "soft" }, fmt(day, { weekday: "short" })),
      S.sportOn(state, day).map((x) => btn(icon(x.kind), () => openSport(app, x, day), `quiet mark k-${x.kind} ${x.done ? "done" : ""}`, { "aria-label": `${sportName(x)}, ${fmt(day, { weekday: "long" })}, ${x.done ? tr("gemacht") : tr("geplant")}`, title: [sportName(x), x.time, x.done ? tr("gemacht") : tr("geplant")].filter(Boolean).join(" · ") }))))));
}
/** A planned session is entered, a finished one opened. */
export const openSport = (app, x, day) => log(app, x.kind, x.workout, { date: day <= app.today() ? day : app.today(), title: x.title, minutes: x.minutes, ...(x.block && { blockId: x.block.id }) });

function card(app, kind, open, many) {
  const list = S.sessions(app.state.workouts, kind), last = list.at(-1);
  return h("article", { class: `sportcard k-${kind}` }, btn([h("h2", null, kindName(kind)), h("span", null, last ? tr("Zuletzt {day}", { day: app.shortDay(last.date) }) : tr("Noch nichts eingetragen")), last && h("span", { class: "num" }, kind === "boulder" && S.tops(last) ? `V${S.hardest(last)} · ${many(S.tops(last), "Boulder", "Boulder")}` : short(app, last))], open, "quiet open"),
    btn(tr("Eintragen"), () => log(app, kind), null, { "aria-label": `${kindName(kind)}: ${tr("Eintragen")}` }));
}
const short = (app, w) => ({ gym: () => [w.exercises.length && app.many(w.exercises.length, "Übung", "Übungen"), w.minutes && app.time(w.minutes)],
  lauf: () => [`${num(w.km)} km`, w.seconds && S.writeTime(w.seconds), S.pace(w) && perKm(S.pace(w))], boulder: () => [climbed(w), w.minutes && app.time(w.minutes)] })[w.kind]().filter(Boolean).join(" · ");

function history(app) {
  const list = S.sessions(app.state.workouts, shown).reverse(), most = shown ? 10 : 5;
  if (!list.length) return null;
  return app.panel(tr("Verlauf"), (all ? list : list.slice(0, most)).map((w) => h("div", { class: "row" }, badge(w.kind),
    h("div", { class: "grow" }, h("h3", null, sportName(w)), h("p", { class: "soft num" }, [app.shortDay(w.date), short(app, w)].filter(Boolean).join(" · ")),
      shown === "gym" && w.exercises.length > 0 && h("p", { class: "text num" }, w.exercises.map((e) => `${e.name} ${set(e)}`.trim()).join("\n")), w.note && h("p", { class: "text" }, w.note)),
    app.editBtn(sportName(w), () => log(app, w.kind, w)))),
  list.length > most && !all && h("div", { class: "line" }, btn(tr("Alle {n} zeigen", { n: list.length }), () => { all = true; app.render(); })));
}

// ---- Progress ----
const banner = (kind, facts) => h("section", { class: `sportbanner k-${kind}` }, h("div", { class: "facts" }, facts.filter(Boolean).map(([value, label]) => h("p", null, h("b", { class: "num" }, value), h("span", null, label)))));
/** The course of a value: points [{ date, value }]. low: a smaller value is better and stands higher. */
function course(app, points, text, low) {
  if (points.length < 2) return h("p", { class: "soft" }, tr("Ab dem zweiten Eintrag siehst du hier deinen Verlauf."));
  const W = 720, H = 200, values = points.map((p) => p.value), min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const from = Date.parse(points[0].date), days = Date.parse(points.at(-1).date) - from || 1;
  const at = points.map((p) => [14 + ((Date.parse(p.date) - from) / days) * (W - 28), 18 + (low ? p.value - min : max - p.value) / span * (H - 40)]);
  const line = `M${at.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}`;
  const chart = svg("svg", { class: "course", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": tr("Verlauf von {a} bis {b}", { a: text(points[0].value), b: text(points.at(-1).value) }) },
    svg("path", { class: "area", d: `${line}L${at.at(-1)[0]} ${H}L14 ${H}Z` }), svg("path", { class: "line", d: line }),
    ...at.map(([x, y], i) => { const title = svg("title", {}); title.textContent = `${app.shortDay(points[i].date)}: ${text(points[i].value)}`; return svg("circle", { cx: x, cy: y, r: 5 }, title); }));
  return h("div", null, h("p", { class: "ends soft num" }, h("span", null, tr("Bestwert {x}", { x: text(low ? min : max) })), h("span", null, tr("Zuletzt {x}", { x: text(points.at(-1).value) }))), chart,
    h("p", { class: "ends soft num" }, h("span", null, app.shortDay(points[0].date)), h("span", null, app.shortDay(points.at(-1).date))));
}
const nothing = (app, kind, text) => [banner(kind, []), app.panel(null, h("div", { class: "empty" }, badge(kind), h("p", null, text))), app.goals("sport", kind)];
/** What to do the next time, and beside it how the week stands. */
const ahead = (app, kind) => h("div", { class: "two" }, coach(app, kind), app.goals("sport", kind));

function gymPage(app) {
  const list = S.lifts(app.state.workouts), since = addDays(app.today(), -30), month = S.sessions(app.state.workouts, "gym").filter((w) => w.date > since);
  if (!list.length) return nothing(app, "gym", tr("Trag dein Training mit Übungen, Serien und Gewicht ein. Beim nächsten Mal übernimmst du alles mit einem Klick."));
  const now = list.find((x) => x.name === lift) || list[0], weighted = now.best.weight > 0;
  return [banner("gym", [[String(month.length), tr("Einheiten in 30 Tagen")], [String(list.length), app.many(list.length, "Übung", "Übungen").replace(/^\d+ /, "")], month.some((w) => w.minutes) && [app.time(month.reduce((s, w) => s + w.minutes, 0)), tr("in 30 Tagen")]]),
    ahead(app, "gym"), h("div", { class: "two" }, app.panel(now.name, course(app, now.course.map((e) => ({ date: e.date, value: weighted ? e.weight : e.reps })), weighted ? kg : (n) => tr("{n} Wdh.", { n }))),
    app.panel(tr("Bestwerte"), h("div", { class: "lifts" }, list.map((x) => btn([h("b", null, x.name), h("span", { class: "num" }, best(x.best)), h("small", { class: "num" }, tr("Zuletzt {x}", { x: set(x.last) }))], () => { lift = x.name; app.render(); }, null, { "aria-pressed": String(x === now) })))))];
}
function runPage(app) {
  const stats = S.runStats(app.state.workouts, app.today());
  if (!stats.longest) return nothing(app, "lauf", tr("Trag Strecke und Zeit ein, die Pace rechnet die App aus."));
  const weeks = S.weeklyKm(app.state.workouts, app.today()), most = Math.max(...weeks.map((w) => w.km), 1);
  return [banner("lauf", [[`${num(stats.km, 1)} km`, tr("in 30 Tagen")], [`${num(stats.longest.km)} km`, tr("Längster Lauf")], stats.fastest && [perKm(S.pace(stats.fastest)), tr("Schnellste Pace")]]), ahead(app, "lauf"),
    h("div", { class: "two" }, app.panel(tr("Pace"), course(app, stats.timed.map((w) => ({ date: w.date, value: S.pace(w) })), perKm, true)),
      app.panel(tr("Kilometer pro Woche"), h("div", { class: "weeks" }, weeks.map(({ week, km }) => { const el = h("i"); el.style.height = `${(km / most) * 100}%`; return h("div", { title: `${app.fmt(week, { day: "numeric", month: "short" })}: ${num(km)} km` }, h("span", { class: "num" }, km ? num(km, 1) : ""), h("div", null, el), h("small", { class: "num" }, app.fmt(week, { day: "numeric", month: "numeric" }))); }))))];
}
function boulderPage(app) {
  const list = S.sessions(app.state.workouts, "boulder"), rows = S.pyramid(list), most = Math.max(1, ...rows.map((r) => r.count)), graded = list.filter((w) => S.hardest(w) >= 0), since = addDays(app.today(), -30);
  if (!rows.length) return nothing(app, "boulder", tr("Zähl nach dem Bouldern, wie viele du in jedem Grad geschafft hast."));
  return [banner("boulder", [[`V${rows[0].grade}`, tr("Höchster Grad")], [String(list.filter((w) => w.date > since).reduce((s, w) => s + S.tops(w), 0)), tr("Boulder in 30 Tagen")], [String(list.filter((w) => w.date > since).length), tr("Einheiten in 30 Tagen")]]), ahead(app, "boulder"),
    h("div", { class: "two" }, app.panel(tr("Höchster Grad pro Einheit"), course(app, graded.map((w) => ({ date: w.date, value: S.hardest(w) })), (n) => `V${n}`)),
      app.panel(tr("Geschafft nach Grad"), h("div", { class: "pyramid" }, rows.map(({ grade, count }) => { const el = h("i"); el.style.width = `${(count / most) * 100}%`; return h("div", null, h("b", { class: "num" }, `V${grade}`), h("span", null, el), h("span", { class: "num" }, String(count))); }))))];
}

// ---- Getting better: what to do the next time ----
const WHY = () => ({ gewicht: tr("Alle Wiederholungen geschafft: mehr Gewicht, dafür weniger Wiederholungen"), wdh: tr("Eine Wiederholung mehr als zuletzt"), pause: tr("Nach der Pause etwas leichter einsteigen"), stau: tr("Seit Wochen gleich: einmal leichter, dann neu aufbauen"),
  start: tr("Zum Anfang ganz locker, so dass du noch reden kannst"), mehr: tr("Höchstens zehn Prozent mehr als in deinen letzten Wochen"), leicht: tr("Drei Wochen gesteigert: diese Woche etwas weniger zum Erholen") });
const RUN = () => ({ locker: tr("Lockerer Lauf"), tempo: tr("Schneller Lauf"), lang: tr("Langer Lauf") });
/** The next session, worked out from the last ones (training.mjs). */
function coach(app, kind) {
  const { state } = app, why = WHY(), row = (name, target, text) => h("div", { class: "row aim" }, h("div", { class: "grow" }, h("h3", null, name), h("p", { class: "soft" }, text)), h("b", { class: "num" }, target));
  if (kind === "gym") {
    const rows = S.lifts(state.workouts).map((x) => [x, S.nextLift(x.course, app.today())]).filter(([, n]) => n);
    return rows.length > 0 && app.panel(tr("Nächstes Mal"), rows.slice(0, 8).map(([x, n]) => row(x.name, set(n), `${why[n.why]} (${tr("Zuletzt {x}", { x: set(x.last) })})`)));
  }
  if (kind === "lauf") {
    const goal = state.goals.find((g) => g.area === "lauf"), n = S.nextRun(state.workouts, app.today(), goal ? timesOf(goal) : 2);
    return app.panel(tr("Nächstes Mal"), row(RUN()[n.type], [`${num(n.km)} km`, n.pace && perKm(n.pace)].filter(Boolean).join(" · "), `${why[n.why]}. ${tr("Diese Woche etwa {n} km.", { n: n.week })}`));
  }
  const n = S.nextBoulder(state.workouts);
  return n && app.panel(tr("Nächstes Mal"), row(tr("Aufwärmen"), `V${n.warm}`, tr("Ein paar leichte, sauber geklettert")), row(tr("Festigen"), `V${n.safe}`, tr("Vier bis sechs Boulder in dem Grad, den du sicher schaffst")), n.project > n.safe && row(tr("Projekt"), `V${n.project}`, tr("Zwei oder drei versuchen, mit langen Pausen")));
}

// ---- Entering a session ----
/** Enter a session of a kind or change one. start: what is known already, for example from the plan. */
export function log(app, kind, w, start = {}) {
  const values = { date: app.today(), title: "", note: "", minutes: 0, km: 0, seconds: 0, exercises: [], climbs: {}, ...start, ...w };
  const save = (v) => {
    const now = w && app.state.workouts.find((x) => x.id === w.id);
    const done = now || { id: app.uid(), kind, title: "", note: "", minutes: 0, km: 0, seconds: 0, exercises: [], climbs: {} };
    Object.assign(done, v);
    if (!now) {
      app.state.workouts.push(done);
      const open = app.state.blocks.filter((b) => b.area === kind && !b.done), alike = open.filter((b) => b.date === done.date), named = alike.find((b) => (b.part || "").toLowerCase() === done.title.toLowerCase());
      const block = open.find((b) => b.id === start.blockId) || (kind === "gym" ? named : alike[0]); // it is the session that stands in the week plan
      if (block) { done.blockId = block.id; block.logged = true; block.date = done.date; }
    }
    const news = S.records(app.state.workouts, done);
    app.commit();
    if (news.length) app.toast(`${tr("Neuer Bestwert")}: ${news.map(([what, x]) => ({ lift: () => `${x.name} ${best(x)}`, km: () => `${num(x)} km`, pace: () => perKm(x), grade: () => `V${x}` })[what]()).join(", ")}`);
    else if (!now) app.toast(tr("Eingetragen."));
  };
  const gone = w && ((close) => app.remove("workouts", [w], close));
  if (kind === "gym") gymForm(app, values, w, save, gone);
  else if (kind === "boulder") boulderForm(app, values, w, save, gone);
  else app.form(w ? tr("Lauf bearbeiten") : tr("Lauf eintragen"), [
    { key: "date", label: tr("Datum"), type: "date", required: true },
    { key: "km", label: tr("Strecke in km"), type: "number", min: 0.01, max: 1000, step: 0.01, required: true },
    { key: "time", label: tr("Zeit (z. B. 25:30)"), required: true, check: (text) => S.readTime(text) === null && tr("Schreib die Zeit als Minuten:Sekunden, zum Beispiel 25:30 oder 1:05:00.") },
    { key: "title", label: tr("Name (optional)") },
    { key: "note", label: tr("Notiz"), type: "textarea" },
  ], { ...values, km: values.km || "", time: values.seconds ? S.writeTime(values.seconds) : "" }, ({ time, ...v }) => save({ ...v, seconds: S.readTime(time) }), gone);
}
/** The window around the two longer forms. */
function sheet(app, title, body, onSubmit, gone) {
  const dlg = document.getElementById("dialog");
  dlg.replaceChildren(h("form", { onsubmit: (e) => { e.preventDefault(); if (onSubmit() !== false) dlg.close(); } }, h("h2", { id: "dialog-title" }, title), h("div", { class: "fields" }, body),
    h("div", { class: "foot" }, gone && btn(tr("Löschen"), () => gone(() => dlg.close()), "danger"), h("span"), btn(tr("Abbrechen"), () => dlg.close()), h("button", { class: "main" }, tr("Speichern")))));
  dlg.showModal();
}
const field = (text, el, side = true) => h("label", { class: side ? "side" : null }, h("span", null, text), el);
const dateInput = (value) => h("input", { type: "date", required: true, min: "2000-01-01", max: "2199-12-31", value });
const minutesInput = (value) => h("input", { type: "number", min: 0, max: 1440, value: value || "" });
const cell = (label, value, max, step) => h("input", { type: "number", min: 0, max, step, value: value || "", placeholder: label, "aria-label": label, title: label });

function gymForm(app, values, w, save, gone) {
  const known = S.lifts(app.state.workouts), title = h("input", { value: values.title, placeholder: tr("z. B. Push, Beine, Ganzkörper"), maxlength: 60 }), date = dateInput(values.date), minutes = minutesInput(values.minutes), note = h("textarea", { rows: 2, value: values.note });
  const names = h("datalist", { id: "lifts" }, known.map((x) => h("option", { value: x.name }))), rows = h("div", { class: "exlist" });
  const takeAll = btn(tr("Alle Vorschläge übernehmen"), () => { for (const r of rows.children) r.take?.(); }), many = () => { takeAll.hidden = [...rows.children].filter((r) => r.take).length < 2; };
  const add = (e = {}) => {
    const name = h("input", { value: e.name || "", list: "lifts", placeholder: tr("Übung"), "aria-label": tr("Übung"), maxlength: 80 }), cells = [cell(tr("Serien"), e.sets, 99), cell(tr("Wdh."), e.reps, 999), cell("kg", e.weight, 999, "any")];
    name.addEventListener("change", () => { // what it was the last time
      const old = known.find((x) => x.name.toLowerCase() === name.value.trim().toLowerCase())?.last;
      if (old && cells.every((c) => !c.value)) [old.sets, old.reps, old.weight].forEach((n, i) => { cells[i].value = n || ""; });
    });
    const aim = h("div", { class: "aim" }), row = h("div", { class: "exercise" }, name, ...cells, iconBtn("cross", tr("Übung entfernen"), () => { row.remove(); many(); }), aim);
    const target = () => { // what the last sessions suggest for today
      const old = !w && known.find((x) => x.name.toLowerCase() === name.value.trim().toLowerCase()), n = old && S.nextLift(old.course, app.today());
      row.take = n && (() => { [n.sets, n.reps, n.weight].forEach((v, i) => { cells[i].value = v || ""; }); });
      aim.replaceChildren(...(n ? [btn(tr("Übernehmen: {x}", { x: set(n) }), row.take, null, { title: WHY()[n.why] })] : []));
      many();
    };
    name.addEventListener("change", target);
    row.read = () => ({ name: name.value.trim(), sets: Number(cells[0].value) || 0, reps: Number(cells[1].value) || 0, weight: Number(cells[2].value) || 0 });
    row.name = name;
    rows.append(row);
    target();
    return row;
  };
  const fill = (x) => { title.value = x.title; rows.replaceChildren(); x.exercises.forEach(add); };
  const old = w ? [] : S.routines(app.state.workouts), planned = !w && values.title && old.find((x) => x.title.trim().toLowerCase() === values.title.trim().toLowerCase());
  const start = !w && !planned && PARTS().find(([part]) => part.toLowerCase() === values.title.trim().toLowerCase());
  if (planned) fill(planned); else if (start) start[1].forEach((name) => add({ name, ...known.find((x) => x.name === name)?.last })); else if (values.exercises.length) values.exercises.forEach(add); else add();
  sheet(app, w ? tr("Training bearbeiten") : tr("Gym eintragen"), [
    old.length > 0 && h("div", { class: "again" }, h("span", { class: "soft" }, tr("Wie beim letzten Mal")), old.map((x) => btn(x.title || app.shortDay(x.date), () => fill(x)))),
    field(tr("Name (optional)"), title), field(tr("Datum"), date), field(tr("Dauer in Minuten"), minutes), names,
    h("div", { class: "exercises" }, h("div", { class: "exercise heads", "aria-hidden": "true" }, [tr("Übung"), tr("Serien"), tr("Wdh."), "kg"].map((x) => h("span", null, x))), rows, h("div", { class: "line" }, btn(tr("Übung hinzufügen"), () => add().name.focus()), takeAll)), field(tr("Notiz"), note, false)],
  () => {
    const typed = [...rows.children], nameless = typed.find((r) => { const e = r.read(); return !e.name && (e.sets || e.reps || e.weight); });
    if (nameless) { nameless.name.setCustomValidity(tr("Wie heißt die Übung?")); nameless.name.addEventListener("input", () => nameless.name.setCustomValidity(""), { once: true }); nameless.name.reportValidity(); return false; }
    save({ title: title.value.trim(), date: date.value, minutes: Number(minutes.value) || 0, exercises: typed.map((r) => r.read()).filter((e) => e.name), note: note.value.trim() });
  }, gone);
}
function boulderForm(app, values, w, save, gone) {
  const climbs = { ...values.climbs }, date = dateInput(values.date), minutes = minutesInput(values.minutes), title = h("input", { value: values.title, maxlength: 60 }), note = h("textarea", { rows: 2, value: values.note }), box = h("div", { class: "grades" });
  let top = Math.min(S.TOP_GRADE, Math.max(8, ...S.sessions(app.state.workouts, "boulder").map((x) => S.hardest(x) + 2)));
  const draw = (focus) => {
    const change = (g, n) => () => { climbs[g] = Math.min(99, Math.max(0, (climbs[g] || 0) + n)); if (!climbs[g]) delete climbs[g]; draw(`${g}`); };
    box.replaceChildren(...Array.from({ length: top + 1 }, (_, g) => h("div", { class: `grade ${climbs[g] ? "on" : ""}` },
      btn([h("b", null, `V${g}`), h("span", { class: "num" }, String(climbs[g] || 0))], change(g, 1), "up", { "data-grade": g, "aria-label": `V${g}: ${climbs[g] || 0}`, title: tr("Einen mehr") }), climbs[g] > 0 && iconBtn("minus", tr("V{n}: einen weniger", { n: g }), change(g, -1)))),
    ...(top < S.TOP_GRADE ? [btn(tr("Höhere Grade"), () => { top = S.TOP_GRADE; draw(); }, "quiet")] : []));
    if (focus) box.querySelector(`[data-grade="${focus}"]`)?.focus();
  };
  draw();
  sheet(app, w ? tr("Bouldern bearbeiten") : tr("Bouldern eintragen"), [h("p", { class: "soft" }, tr("Tippe für jeden geschafften Boulder auf seinen Grad.")), box, field(tr("Name (optional)"), title), field(tr("Datum"), date), field(tr("Dauer in Minuten"), minutes), field(tr("Notiz"), note, false)],
    () => { save({ title: title.value.trim(), date: date.value, minutes: Number(minutes.value) || 0, climbs: { ...climbs }, note: note.value.trim() }); }, gone);
}

/** Parts of the body with exercises to start from. */
export const PARTS = () => [[tr("Beine"), [tr("Kniebeugen"), tr("Beinpresse"), tr("Wadenheben")]], [tr("Brust"), [tr("Bankdrücken"), tr("Schrägbankdrücken"), tr("Fliegende")]], [tr("Rücken"), [tr("Klimmzüge"), tr("Rudern"), tr("Kreuzheben")]],
  [tr("Arme"), [tr("Bizepscurls"), tr("Trizepsdrücken"), tr("Hammercurls")]], [tr("Schultern"), [tr("Schulterdrücken"), tr("Seitheben"), tr("Face Pulls")]], [tr("Bauch"), [tr("Crunches"), tr("Beinheben"), tr("Plank")]]];
