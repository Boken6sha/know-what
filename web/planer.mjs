// The weekly goals on the screen: the pad beside the week plan, dragging sessions into the week, and the goals inside Sport, Languages and Books. The rules are in ziele.mjs.
import { btn, h, icon, iconBtn, tile } from "./dom.mjs";
import { SPORTS, WORK, addDays, fromTo, inWork, monday } from "./logic.mjs";
import * as Z from "./ziele.mjs";
import { PARTS, kindName, openSport } from "./sport.mjs";
import { sportOn } from "./training.mjs";
import { tr } from "./i18n.mjs";

const AT = { gym: "sport", lauf: "sport", boulder: "sport", sprachen: "sprachen", buecher: "buecher" }; // the app a goal belongs to
export const appOf = (area) => AT[area];
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const badge = (area) => (SPORTS.includes(area) ? h("span", { class: `sporticon k-${area}` }, icon(area)) : tile(area));
const visible = (app) => (goal) => app.uses(AT[goal.area]);

/** Where a card stands, in words. */
function standing(app, c) {
  if (c.reached) return tr("Geschafft");
  const time = Z.isTime(c.goal), done = c.done > 0 && tr("{a} von {b} geschafft", { a: time ? app.time(c.done) : c.done, b: time ? app.time(c.whole) : c.whole });
  if (!time) return done ? [done, c.placed > c.done && tr("{n} geplant", { n: c.placed - c.done })].filter(Boolean).join(" · ") : tr("{a} von {b} eingeplant", { a: c.placed, b: c.whole });
  if (!c.parts.length) return done || tr("{x} pro Woche", { x: app.time(c.whole) });
  const even = c.parts.every((n) => n === c.parts[0]), rest = app.time(c.parts.reduce((s, n) => s + n, 0));
  return [done, even ? tr("{n} × {x} geplant", { n: c.parts.length, x: app.time(c.parts[0]) }) : tr("{x} geplant", { x: rest })].filter(Boolean).join(" · ");
}
/** One circle for each session of a sport goal: done, planned or still open. */
const pips = (c) => h("span", { class: "pips", "aria-hidden": "true" }, Array.from({ length: c.whole }, (_, i) => h("i", { class: i < c.done ? "done" : i < c.placed ? "set" : "" })));
/** More or less, as one tap: what the last weeks suggest. */
function advice(app, goal) {
  const a = Z.advise(app.state, goal, app.today());
  if (!a) return null;
  const amount = Z.isTime(goal) ? app.time(a.goal.minutes) : tr("{n}-mal pro Woche", { n: Z.timesOf(a.goal) });
  return h("div", { class: "advice" }, h("p", { class: "soft" }, a.way === "more" ? tr("Drei Wochen in Folge geschafft. Bereit für mehr?") : tr("Zuletzt war es zu viel. Nimm dir lieber weniger vor und bleib dran.")),
    btn(amount, () => { Object.assign(app.state.goals.find((g) => g.id === goal.id), a.goal); app.commit(); }));
}

// ---- The pad beside the week ----
export function weekPad(app, week) {
  const { state } = app, all = Z.cards(state, week).filter((c) => visible(app)(c.goal)), past = addDays(week, 6) < app.today();
  const add = iconBtn("plus", tr("Wochenziel hinzufügen"), () => app.menu(add, areas(app)), "round");
  const card = (c) => h("div", { class: `card c-${AT[c.goal.area]} ${c.full ? "full" : ""} ${c.reached ? "reached" : ""}` },
    btn([badge(c.goal.area), h("span", { class: "grow" }, h("b", null, c.title), h("small", { class: "num" }, standing(app, c)), Z.isTime(c.goal) && c.placed > 0 && app.bar(c.done, c.whole)), !Z.isTime(c.goal) && pips(c)], () => pickDay(app, c, week), "quiet grab", { "data-card": c.goal.id, "data-part": c.part, title: tr("In den Kalender ziehen oder antippen") }),
    editCard(app, c));
  const group = (name, list, edit) => list.length > 0 && h("section", null, h("h3", null, name, edit), list.map(card), [...new Set(list.map((c) => c.goal))].map((g) => advice(app, g)));
  const of = (key) => all.filter((c) => AT[c.goal.area] === key);
  return h("aside", { class: "pad", "aria-label": tr("Wochenziele") }, h("header", null, h("h2", null, tr("Wochenziele")), add),
    all.length ? h("p", { class: "soft" }, tr("Zieh eine Karte auf einen Tag. Zeit teilt sich von selbst auf.")) : h("p", { class: "soft" }, tr("Leg fest, was du jede Woche schaffen willst. Danach ziehst du es hier in den Kalender.")),
    all.length ? h("div", { class: "cards" }, group(tr("Sport"), of("sport"), app.editBtn(tr("Trainingsplan"), () => sportGoals(app))), group(tr("Sprachen"), of("sprachen")), group(tr("Lesen"), of("buecher")))
      : h("div", { class: "starts" }, areas(app).map(([name, text, onpick]) => btn([icon(name), text], onpick))),
    all.length > 0 && !past && btn(tr("Woche vorschlagen"), () => suggest(app, week)));
}
const areas = (app) => [["sport", tr("Sport"), () => sportGoals(app)], ["sprachen", tr("Sprache"), () => timeGoal(app, "sprachen")], ["buecher", tr("Lesen"), () => timeGoal(app, "buecher")]].filter(([key]) => app.uses(key));

/** Put the whole week together; one tap takes it back. */
function suggest(app, week) {
  const d = new Date(), found = Z.propose(app.state, week, app.today(), d.getHours() * 60 + d.getMinutes(), visible(app)).map((b) => ({ id: app.uid(), ...b })), ids = new Set(found.map((b) => b.id));
  if (!found.length) { app.toast(tr("Für diese Woche ist schon alles eingeplant.")); return; }
  settle(() => { app.state.blocks.push(...found); app.commit(); show(found); });
  app.toast(tr("{x} eingeplant.", { x: app.many(found.length, "Einheit", "Einheiten") }), [tr("Rückgängig"), () => settle(() => { app.state.blocks = app.state.blocks.filter((b) => !ids.has(b.id) || b.done); app.commit(); })]);
}
/** Without a mouse: choose the day, the app looks for a free time. */
function pickDay(app, c, week) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter((d, _, all) => d >= app.today() || all[6] < app.today()), minutes = Z.nextMinutes(app.state, c.goal, week);
  app.choose(tr("{name}: an welchem Tag?", { name: c.title }), days.map((day) => {
    const time = Z.freeTime(app.state, day, minutes);
    return [app.fmt(day, { weekday: "long", day: "numeric", month: "short" }), [fromTo({ time, minutes }), app.time(minutes)].filter(Boolean).join(" · "), () => place(app, c, day, time)];
  }));
}
function place(app, c, day, time, id = app.uid()) {
  const block = { id, ...Z.session(c.goal, c.part, day, time, Z.nextMinutes(app.state, c.goal, monday(day))) };
  settle(() => { app.state.blocks.push(block); app.commit(); show([block]); }, id);
  warn(app, block);
}
const warn = (app, block) => inWork(app.state.settings, block) && app.toast(tr("Achtung, das liegt in deiner Arbeitszeit ({a} bis {b}).", { a: WORK[0], b: WORK[1] }));

/** Do what a session is for: log the training, learn or read. */
export function startSession(app, b) {
  const sport = SPORTS.includes(b.area) && sportOn(app.state, b.date).find((x) => x.block?.id === b.id);
  if (sport) openSport(app, sport, b.date); else app.open(b);
}
/** What can be done with a session of a goal. */
export function openSession(app, b) {
  const goal = app.state.goals.find((g) => g.id === b.goalId), sport = SPORTS.includes(b.area) && sportOn(app.state, b.date).find((x) => x.block?.id === b.id);
  if (sport?.workout) { openSport(app, sport, b.date); return; }
  app.choose(b.title, [
    [sport ? tr("Training eintragen") : b.area === "sprachen" ? tr("Jetzt lernen") : tr("Jetzt lesen"), sport ? tr("Mit Vorschlag für heute") : null, () => startSession(app, b)],
    [tr("Termin bearbeiten"), [fromTo(b), app.time(b.minutes)].filter(Boolean).join(" · "), () => app.editBlock(b)],
    goal && !b.done && [tr("Aus dem Plan nehmen"), tr("Die Karte wartet dann wieder in der Seitenleiste."), () => takeBack(app, b.id)]]);
}
const takeBack = (app, id) => settle(() => { app.state.blocks = app.state.blocks.filter((b) => b.id !== id); app.commit(); });

// ---- Movement ----
const sessionsShown = () => new Map([...document.querySelectorAll("#main .week [data-block]")].map((el) => [el.dataset.block, el]));
/** Change the week and let every session glide from its old place and length to the new one. fresh: the one that has just been put down. */
function settle(change, fresh) {
  const before = new Map([...sessionsShown()].map(([id, el]) => [id, el.getBoundingClientRect()]));
  change();
  if (still()) return;
  const ease = { duration: 420, easing: "cubic-bezier(.2, 1.2, .3, 1)" };
  let n = 0;
  for (const [id, el] of sessionsShown()) {
    const old = before.get(id), now = el.getBoundingClientRect();
    if (!old) { if (id !== fresh) el.animate([{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], { ...ease, delay: 45 * n++, fill: "backwards" }); continue; }
    if (Math.abs(old.x - now.x) + Math.abs(old.y - now.y) + Math.abs(old.height - now.height) < 1) continue;
    el.animate([{ translate: `${old.x - now.x}px ${old.y - now.y}px`, height: `${old.height}px` }, { translate: "0 0", height: `${now.height}px` }], ease);
  }
}
/** Scroll the week so that the earliest of these sessions can be seen, if none of them is in sight. */
function show(blocks) {
  const grid = document.querySelector("#main .week"), head = grid.querySelector(".weektop").offsetHeight, tops = blocks.map((b) => sessionsShown().get(b.id)).filter((el) => el?.parentElement.matches(".day")).map((el) => el.offsetTop);
  if (tops.length && !tops.some((y) => y >= grid.scrollTop && y < grid.scrollTop + grid.clientHeight - head - 20)) grid.scrollTop = Math.min(...tops) - 60;
}
const STEP = 15, clock = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
/** Drag cards from the pad into the week, move sessions in it, and put them back. root holds the week and the pad. */
export function dragging(app, root, week) {
  root.addEventListener("pointerdown", (e) => {
    const card = e.target.closest("[data-card]"), el = card || e.target.closest("[data-block]");
    if (!el || e.button || e.pointerType === "touch" || e.target.closest("input")) return;
    const block = !card && app.state.blocks.find((b) => b.id === el.dataset.block), c = card && Z.cards(app.state, week).find((x) => x.goal.id === card.dataset.card && x.part === card.dataset.part);
    if (!block && !c) return;
    const minutes = block ? block.minutes : Z.nextMinutes(app.state, c.goal, week), from = el.getBoundingClientRect(), grid = root.querySelector(".week"), pad = root.querySelector(".pad");
    const hold = { x: card ? 24 : e.clientX - from.x, y: card ? 14 : Math.min(e.clientY - from.y, from.height) };
    let ghost, slot, over = null, last = e, tilt = 0, timer;
    const look = () => {
      const { clientX: x, clientY: y } = last, under = document.elementFromPoint(x, y), top = under?.closest(".daytop[data-day]"), day = !top && under?.closest(".day[data-day]"), back = block?.goalId && !block.done && under?.closest(".pad");
      root.querySelector(".daytop.over")?.classList.remove("over");
      pad.classList.toggle("over", Boolean(back));
      over = null;
      if (top) { top.classList.add("over"); over = { day: top.dataset.day, time: "" }; }
      if (back) over = { back: true };
      if (day) {
        const box = day.getBoundingClientRect(), at = Math.min(1440 - STEP, Math.max(0, Math.round(((y - hold.y - box.top) / box.height) * 1440 / STEP) * STEP));
        over = { day: day.dataset.day, time: clock(at) };
        slot.style.top = `${(at / 1440) * 100}%`;
        slot.style.height = `${(Math.max(28, minutes) / 1440) * 100}%`;
        slot.textContent = `${fromTo({ time: clock(at), minutes })} · ${app.time(minutes)}`;
        if (slot.parentNode !== day) day.append(slot);
      } else slot.remove();
    };
    const scroll = () => { // near the edge the week moves along
      const box = grid.getBoundingClientRect(), head = grid.querySelector(".weektop").offsetHeight, { clientX: x, clientY: y } = last;
      if (x < box.left || x > box.right || y > box.bottom) return;
      const by = y > box.bottom - 46 ? 9 : y > box.top + head && y < box.top + head + 40 ? -9 : 0;
      if (by) { grid.scrollTop += by; look(); }
    };
    const move = (m) => {
      if (!ghost) {
        if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 6) return;
        app.hold(true);
        ghost = h("div", { class: `flying c-${AT[c ? c.goal.area : block.area] || "plan"}`, "aria-hidden": "true" }, h("b", null, c ? c.title : block.title), h("span", { class: "num" }, app.time(minutes)));
        slot = h("div", { class: `landing num c-${AT[c ? c.goal.area : block.area] || "plan"}` });
        document.body.append(ghost);
        document.body.classList.add("planning");
        el.classList.add("lifted");
        timer = setInterval(scroll, 16);
      }
      tilt = tilt * 0.8 + Math.max(-9, Math.min(9, (m.clientX - last.clientX) * 0.9)) * 0.2;
      last = m;
      ghost.style.translate = `${m.clientX - hold.x}px ${m.clientY - hold.y}px`;
      ghost.style.rotate = `${tilt.toFixed(2)}deg`;
      look();
    };
    const end = (u) => {
      for (const [type, f] of LISTEN) removeEventListener(type, f, true);
      if (!ghost) return;
      clearInterval(timer);
      app.hold(false);
      document.body.classList.remove("planning");
      slot.remove(); el.classList.remove("lifted"); pad.classList.remove("over"); root.querySelector(".daytop.over")?.classList.remove("over");
      if (u.type !== "keydown") { // letting go is not a click
        const stop = (k) => { k.stopPropagation(); k.preventDefault(); };
        addEventListener("click", stop, { capture: true, once: true });
        setTimeout(() => removeEventListener("click", stop, { capture: true }));
      }
      const id = block ? block.id : app.uid(), now = block && app.state.blocks.find((b) => b.id === id), flown = ghost.getBoundingClientRect();
      if (u.type !== "pointerup" || !over || (block && !now)) { fly(ghost, flown, from); return; }
      if (over.back) { takeBack(app, id); fly(ghost, flown, pad.getBoundingClientRect(), true); return; }
      if (now) { settle(() => { now.date = over.day; now.time = over.time; app.commit(); }, id); warn(app, now); } else place(app, c, over.day, over.time, id);
      const landed = sessionsShown().get(id);
      if (!landed) { ghost.remove(); return; }
      for (const a of landed.getAnimations()) a.cancel(); // it comes with the hand, not from its old place
      fly(ghost, flown, landed.getBoundingClientRect(), false, landed);
    };
    const key = (k) => { if (k.key === "Escape") { k.preventDefault(); k.stopPropagation(); end(k); } };
    const LISTEN = [["pointermove", move], ["pointerup", end], ["pointercancel", end], ["keydown", key]];
    for (const [type, f] of LISTEN) addEventListener(type, f, true);
  });
  return root;
}
/** Let the carried card go to its place, and the session there appear with a small bounce. */
function fly(ghost, from, to, small, landed) {
  if (still() || document.hidden) { ghost.remove(); return; }
  if (landed) landed.style.opacity = "0";
  const done = () => {
    ghost.remove();
    if (!landed) return;
    landed.style.opacity = "";
    landed.animate([{ scale: 1.08 }, { scale: 0.97, offset: 0.5 }, { scale: 1 }], { duration: 260, easing: "ease-out" });
  };
  const move = ghost.animate([{}, { translate: `${to.x}px ${to.y}px`, rotate: "0deg", ...(landed && { width: `${to.width}px`, height: `${to.height}px` }), ...(small && { scale: 0.4, opacity: 0 }) }], { duration: 190, easing: "cubic-bezier(.2, .8, .3, 1)" });
  move.onfinish = move.oncancel = done;
}

// ---- Setting the goals ----
/** Hours a week for a language or for reading. */
export function timeGoal(app, area, goal, ref) {
  const { state } = app, taken = new Set(state.goals.filter((g) => g.area === area && g.id !== goal?.id).map((g) => g.ref));
  const options = (area === "sprachen" ? app.languages() : [["", tr("Lesen, egal welches Buch")], ...state.books.filter((b) => b.status !== "fertig" || b.id === goal?.ref).map((b) => [b.id, b.title])]).filter(([key]) => !taken.has(key));
  if (goal && !options.some(([key]) => key === goal.ref)) options.push([goal.ref, goal.title]);
  if (!options.length) { app.toast(area === "sprachen" && !taken.size ? tr("Füg zuerst eine Sprache hinzu.") : tr("Dafür hast du schon ein Wochenziel.")); return; }
  app.form(area === "sprachen" ? tr("Wochenziel für eine Sprache") : tr("Wochenziel fürs Lesen"), [
    { key: "ref", label: area === "sprachen" ? tr("Sprache") : tr("Buch"), options },
    { key: "hours", label: tr("Stunden pro Woche"), type: "number", min: 0.25, max: 60, step: 0.25, required: true },
  ], { ref: goal?.ref ?? ref ?? options[0][0], hours: goal ? Math.round(goal.minutes / 15) / 4 : 2 }, (v) => {
    const now = goal && state.goals.find((g) => g.id === goal.id), title = v.ref ? options.find(([key]) => key === v.ref)[1] : tr("Lesen"), minutes = Math.round(v.hours * 60);
    if (now) { if (now.minutes !== minutes) now.since = monday(app.today()); Object.assign(now, { ref: v.ref, title, minutes }); for (const b of state.blocks) if (b.goalId === now.id && !b.done) { b.title = title; b.ref = v.ref; } }
    else state.goals.push({ id: app.uid(), area, ref: v.ref, title, minutes, parts: [], since: monday(app.today()) });
    app.commit();
  }, goal && ((close) => app.remove("goals", [goal], close)));
}
/** Set a sport goal. What is planned from today on takes over a new length; without any part left the goal goes. */
function putGoal(app, area, list, length) {
  const { state } = app, now = state.goals.find((g) => g.area === area), wanted = list.filter((p) => p.times), later = (b) => b.goalId === now?.id && !b.done && b.date >= app.today();
  if (!wanted.length) { if (now) { state.goals = state.goals.filter((g) => g !== now); state.blocks = state.blocks.filter((b) => !later(b)); } return; }
  const next = { area, ref: "", title: kindName(area), minutes: length, parts: wanted };
  if (!now) { state.goals.push({ id: app.uid(), ...next, since: monday(app.today()) }); return; }
  if (JSON.stringify(now.parts) !== JSON.stringify(wanted)) now.since = monday(app.today());
  if (now.minutes !== length) for (const b of state.blocks) if (later(b)) b.minutes = length;
  Object.assign(now, next);
}
/** One sport goal on its own card: how often and how long, for example two runs of 30 minutes. */
function sessionGoal(app, c) {
  const { state } = app, { area } = c.goal, parts = (times) => (state.goals.find((g) => g.area === area)?.parts || []).map((p) => (p.name === c.part ? { ...p, times } : p));
  app.form(c.title, [
    { key: "times", label: tr("Wie oft pro Woche"), type: "number", min: 1, max: 7, step: 1, required: true },
    { key: "minutes", label: area === "gym" ? tr("Minuten pro Einheit (gilt fürs ganze Gym)") : tr("Minuten pro Einheit"), type: "number", min: 10, max: 480, step: 1, required: true },
  ], { times: c.whole, minutes: c.goal.minutes }, (v) => { putGoal(app, area, parts(Number(v.times)), Number(v.minutes)); app.commit(); app.toast(tr("Gespeichert. Geplante Einheiten sind angepasst.")); },
  (close) => {
    const before = structuredClone({ goals: state.goals, blocks: state.blocks });
    state.blocks = state.blocks.filter((b) => !(b.goalId === c.goal.id && (b.part || "") === c.part && !b.done && b.date >= app.today()));
    putGoal(app, area, parts(0), c.goal.minutes);
    close(); app.commit();
    app.toast(tr("„{name}“ gelöscht.", { name: c.title }), [tr("Rückgängig"), () => { Object.assign(app.state, before); app.commit(); }]);
  });
}
const editCard = (app, c) => app.editBtn(c.title, () => (Z.isTime(c.goal) ? timeGoal(app, c.goal.area, c.goal) : sessionGoal(app, c)));
/** How often which sport: gym by parts of the body, running and bouldering by sessions. */
export function sportGoals(app) {
  const { state } = app, dlg = document.getElementById("dialog"), old = (area) => state.goals.find((g) => g.area === area);
  const parts = new Map([...PARTS().map(([name]) => [name, 0]), ...(old("gym")?.parts || []).map((p) => [p.name, p.times])]), times = { lauf: old("lauf") ? Z.timesOf(old("lauf")) : 0, boulder: old("boulder") ? Z.timesOf(old("boulder")) : 0 };
  const minutes = Object.fromEntries(SPORTS.map((k) => [k, h("input", { type: "number", min: 10, max: 480, required: true, value: old(k)?.minutes || { gym: 60, lauf: 40, boulder: 90 }[k] })]));
  const sum = h("p", { class: "soft lead" }), box = h("div", { class: "grades" }), rows = Object.fromEntries(["lauf", "boulder"].map((k) => [k, h("div", { class: "grades" })]));
  const counter = (name, n, set) => h("div", { class: `grade ${n ? "on" : ""}` }, btn([h("b", null, name), h("span", { class: "num" }, `${n}×`)], () => set(Math.min(7, n + 1)), "up", { "aria-label": tr("{name}: {n}-mal pro Woche", { name, n }), title: tr("Einen mehr") }), n > 0 && iconBtn("minus", tr("{name}: einmal weniger", { name }), () => set(n - 1)));
  const again = (el, ...kids) => { const at = [...el.querySelectorAll("button.up")].indexOf(document.activeElement); el.replaceChildren(...kids); el.querySelectorAll("button.up")[at]?.focus(); };
  const draw = () => {
    again(box, ...[...parts].map(([name, n]) => counter(name, n, (x) => { parts.set(name, x); draw(); })));
    for (const k of ["lauf", "boulder"]) again(rows[k], counter(kindName(k), times[k], (x) => { times[k] = x; draw(); }));
    sum.textContent = tr("Zusammen {x} pro Woche", { x: app.many([...parts.values(), times.lauf, times.boulder].reduce((a, b) => a + b, 0), "Einheit", "Einheiten") });
  };
  const own = h("input", { placeholder: tr("Eigene Übung oder Muskelgruppe"), "aria-label": tr("Eigene Übung oder Muskelgruppe"), maxlength: 60, onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } } });
  const add = () => { const name = own.value.trim(), there = [...parts.keys()].find((x) => x.toLowerCase() === name.toLowerCase()) || name; if (!name) return; parts.set(there, Math.min(7, (parts.get(there) || 0) + 1)); own.value = ""; draw(); };
  const length = (k) => h("label", { class: "side" }, h("span", null, tr("Minuten pro Einheit")), minutes[k]);
  const dayName = (i) => app.fmt(addDays("2024-01-01", i), { weekday: "long" }); // a Monday
  const rules = () => state.training.length > 0 && h("div", { class: "rules" }, h("h3", null, tr("Feste Tage")), state.training.map((r) => { const row = h("div", { class: "row" }, h("p", { class: "grow" }, [dayName(r.day), r.title || kindName(r.kind), r.time].filter(Boolean).join(" · ")), iconBtn("bin", tr("{name} entfernen", { name: `${dayName(r.day)}, ${r.title || kindName(r.kind)}` }), () => { state.training = state.training.filter((x) => x.id !== r.id); app.commit(); row.remove(); })); return row; }));
  const save = (e) => {
    e.preventDefault();
    const put = (area, list) => putGoal(app, area, list, Number(minutes[area].value));
    put("gym", [...parts].map(([name, n]) => ({ name, times: n })));
    for (const k of ["lauf", "boulder"]) put(k, [{ name: "", times: times[k] }]);
    dlg.close();
    app.commit();
    if (!app.inWeek()) app.toast(tr("Gespeichert. Im Wochenplan ziehst du die Einheiten auf deine Tage."), [tr("Wochenplan"), () => app.go("plan")]);
  };
  draw();
  dlg.replaceChildren(h("form", { onsubmit: save }, h("h2", { id: "dialog-title" }, tr("Trainingsplan")), h("p", { class: "soft lead" }, tr("Wie oft willst du was pro Woche machen? Tippe zum Hochzählen.")),
    h("div", { class: "fields" }, h("h3", null, kindName("gym")), box, h("div", { class: "own" }, own, btn(tr("Hinzufügen"), add)), length("gym")),
    ...["lauf", "boulder"].map((k) => h("div", { class: "fields" }, rows[k], length(k))), rules() || "", sum,
    h("div", { class: "foot" }, h("span"), btn(tr("Abbrechen"), () => dlg.close()), h("button", { class: "main" }, tr("Speichern")))));
  dlg.showModal();
}

/** The goals of an app on its own page. key: "sport", "sprachen" or "buecher"; kind: only one sport. */
export function weekGoals(app, key, kind) {
  const week = monday(app.today()), all = Z.cards(app.state, week).filter((c) => AT[c.goal.area] === key && (!kind || c.goal.area === kind)), change = () => (key === "sport" ? sportGoals(app) : timeGoal(app, key));
  const say = (c) => [standing(app, c), !Z.isTime(c.goal) && app.time(c.goal.minutes)].filter(Boolean).join(" · ");
  return h("section", { class: `panel weekgoals c-${key}` },
    h("h2", null, tr("Wochenziele")),
    all.length > 0 ? h("div", { class: "goalgrid" }, all.map((c) => h("div", { class: "row" }, badge(c.goal.area), h("div", { class: "grow" }, h("h3", null, c.title), h("p", { class: "soft num" }, say(c)), Z.isTime(c.goal) && app.bar(c.done, c.whole)), !Z.isTime(c.goal) && pips(c), editCard(app, c))))
      : h("p", { class: "soft" }, key === "sport" ? tr("Leg fest, wie oft du welchen Sport machst.") : tr("Leg fest, wie viele Stunden du dir pro Woche nimmst.")),
    [...new Set(all.map((c) => c.goal))].map((g) => advice(app, g)),
    h("div", { class: "line" }, btn(all.length ? (key === "sport" ? tr("Trainingsplan") : tr("Weiteres Ziel")) : tr("Wochenziel setzen"), change), all.length > 0 && app.uses("plan") && btn(tr("Im Wochenplan verteilen"), () => app.go("plan"))));
}
