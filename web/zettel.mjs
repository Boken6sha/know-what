// The to-dos as sticky notes in lanes: where a note hangs says when it is due.
import * as L from "./logic.mjs";
import { tr } from "./i18n.mjs";
import { btn, h, iconBtn } from "./dom.mjs";
import { holdBoard, isRedrawing, lookClass, nextColor, tiltOf } from "./board.mjs";

const LANE_COLORS = { heute: "gelb", morgen: "blau", spaeter: "gruen", ohne: "grau" };
let slip = null; // the note being written: { lane, draft }
export const writeTodo = (lane) => { slip = { lane, draft: "" }; };
export const leaveLanes = () => { slip = null; };
const NAMES = () => ({ heute: tr("Heute"), morgen: tr("Morgen"), spaeter: tr("Später"), ohne: tr("Ohne Datum") });

/** move(todo, lane), add(title, lane), finish(todo), recolor(todo, color), edit(todo), draw(), dueText(todo), extra(todo) */
export function lanes(todos, today, look, { move, add, finish, recolor, edit, draw, dueText, extra }) {
  const names = NAMES(), byId = new Map(todos.map((t) => [t.id, t])), rows = L.todoLanes(todos, today);
  const colorOf = (t) => t.color || (t.due && t.due < today ? "rosa" : LANE_COLORS[L.todoLane(t, today)]);
  const el = h("div", { class: `board lanes ${lookClass("style", look)}`, role: "group", "aria-label": tr("Tafel") });

  function note(t) {
    const done = (e) => { e.target.disabled = true; holdBoard(true); x.classList.add("peel"); setTimeout(() => { holdBoard(false); finish(t); }, 280); };
    const x = h("div", { class: `sticky n-${colorOf(t)}`, tabindex: 0, role: "group", "aria-label": `${tr("Zettel: {text}", { text: t.title })}, ${names[L.todoLane(t, today)]}`, ondblclick: (e) => { if (!e.target.closest("button, input")) edit(t); }, onkeydown: (e) => {
      if (e.target !== x) return;
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key], to = step && L.LANES[L.LANES.indexOf(L.todoLane(t, today)) + step];
      if (e.key === "Enter") edit(t); else if (to) { move(t, to); document.querySelector(`.lanes [data-id="${CSS.escape(t.id)}"]`)?.focus(); } else return;
      e.preventDefault();
    } },
    h("div", { class: "first" }, h("input", { type: "checkbox", "aria-label": tr("{name} erledigt", { name: t.title }), onchange: done }), h("p", null, t.title)),
    t.due && t.due !== today && h("p", { class: `when ${t.due < today ? "late" : ""}` }, dueText(t)), extra(t),
    h("div", { class: "acts" }, iconBtn("drop", tr("Farbe wechseln"), () => recolor(t, nextColor(colorOf(t)))), iconBtn("pen", tr("{name} bearbeiten", { name: t.title }), () => edit(t))));
    x.dataset.id = t.id;
    x.style.setProperty("--tilt", `${tiltOf(t.id) * 1.8}deg`);
    return x;
  }
  /** The empty note of a lane. Enter keeps it, Tab writes the next one. */
  function blank(lane) {
    if (slip?.lane !== lane) return btn([h("span", { "aria-hidden": "true" }, "+"), tr("Neuer Zettel")], () => { writeTodo(lane); draw(); }, "slip", { "aria-label": `${tr("Neuer Zettel")}, ${names[lane]}` });
    const end = (more) => { const title = slip?.draft.trim(); slip = more && title ? { lane, draft: "" } : null; area.value = ""; if (title) add(title, lane); else draw(); };
    const area = h("textarea", { id: "quick", rows: 2, value: slip.draft, placeholder: tr("Neue Aufgabe"), "aria-label": tr("Neue Aufgabe"), oninput: (e) => { slip.draft = e.target.value; },
      // Leaving the note keeps it. The redraw waits, or a click that ended the writing would hit nothing.
      onblur: () => { if (!isRedrawing()) setTimeout(() => { if (area.isConnected && slip?.lane === lane) end(); }, 180); },
      onkeydown: (e) => {
        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); end(); }
        if (e.key === "Tab" && !e.shiftKey && slip?.draft.trim()) { e.preventDefault(); end(true); }
        if (e.key === "Escape") { slip = null; draw(); }
      } });
    queueMicrotask(() => { if (area.isConnected && !document.querySelector("dialog[open]")) { area.focus(); area.setSelectionRange(slip?.draft.length ?? 0, slip?.draft.length ?? 0); } });
    return h("div", { class: `sticky n-${LANE_COLORS[lane]} picked` }, area);
  }

  for (const lane of L.LANES) {
    const box = h("section", { class: "lane", "aria-label": names[lane] }, h("h2", null, names[lane], h("span", { class: "num soft" }, String(rows[lane].length))), h("div", { class: "pinned" }, rows[lane].map(note), blank(lane)));
    box.dataset.lane = lane;
    el.append(box);
  }

  // Dragging a note to another lane gives it that lane's date.
  el.addEventListener("pointerdown", (e) => {
    const from = e.target.closest(".sticky[data-id]"), t = from && byId.get(from.dataset.id);
    if (!t || e.button || e.target.closest("button, input, textarea, a")) return;
    const at = from.getBoundingClientRect(), start = [e.clientX, e.clientY];
    let ghost = null, over = null;
    const drag = (m) => {
      if (!ghost && Math.hypot(m.clientX - start[0], m.clientY - start[1]) < 6) return;
      if (!ghost) {
        holdBoard(true);
        ghost = from.cloneNode(true);
        ghost.classList.add("carried");
        ghost.style.width = `${from.offsetWidth}px`;
        document.body.append(ghost);
        from.classList.add("away");
        from.setPointerCapture(m.pointerId);
      }
      ghost.style.left = `${at.left + m.clientX - start[0]}px`;
      ghost.style.top = `${at.top + m.clientY - start[1]}px`;
      over = document.elementFromPoint(m.clientX, m.clientY)?.closest(".lane");
      for (const x of el.children) x.classList.toggle("target", x === over);
    };
    const end = (u) => {
      for (const [type, f] of [["pointermove", drag], ["pointerup", end], ["pointercancel", end]]) document.removeEventListener(type, f);
      if (!ghost) return;
      ghost.remove();
      holdBoard(false);
      from.classList.remove("away");
      for (const x of el.children) x.classList.remove("target");
      if (u.type === "pointerup" && over && over.dataset.lane !== L.todoLane(t, today)) move(t, over.dataset.lane);
    };
    for (const [type, f] of [["pointermove", drag], ["pointerup", end], ["pointercancel", end]]) document.addEventListener(type, f);
  });
  return el;
}
