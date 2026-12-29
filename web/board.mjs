// The planning wall: sticky notes that are linked like a flow. Pan, zoom, drag, link.
// Looks are only a class (style-…) on the wall, so further styles need no change here.
import * as L from "./logic.mjs";
import { tr } from "./i18n.mjs";
import { btn, h, icon, iconBtn, svg } from "./dom.mjs";

const PORT = 30; // height of the link points, from the top of a note
const cams = new Map(); // where the learner looks, per plan
const ui = { picked: null, writing: null, draft: "", drag: false, focus: false, fresh: null, landed: null, color: "gelb" };
/** While this is true, nothing from outside may redraw the wall. */
export const boardBusy = () => ui.drag || ui.writing !== null || document.activeElement?.id === "pad";
/** Typing or dragging: the wall on the screen holds the only copy of it. */
export const boardHeld = () => ui.drag || ui.writing !== null;
let redrawing = false;
/** Run draw(). A text field that is replaced by it loses the focus, which does not mean that typing has ended. */
export const isRedrawing = () => redrawing;
/** Another wall is being dragged on (zettel.mjs). */
export const holdBoard = (on) => { ui.drag = on; };
const PAPER = ["gelb", "blau", "gruen", "rosa", "lila", "grau"];
export const nextColor = (color) => PAPER[(PAPER.indexOf(color) + 1) % PAPER.length];
export function whileRedrawing(draw) { redrawing = true; try { draw(); } finally { redrawing = false; } }
let pressed = null; // what the pointer is on while it is down
document.addEventListener("pointerdown", (e) => { pressed = e.target; }, true);
for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, () => { pressed = null; }, true);
export const boardWriting = () => ui.writing !== null;
export function startWriting(note) { Object.assign(ui, { writing: note.id, draft: note.title ?? note.text, picked: note.id }); }
export function leaveBoard() { Object.assign(ui, { picked: null, writing: null, drag: false, focus: false }); }

const curve = (x1, y1, x2, y2) => { const d = Math.max(46, Math.abs(x2 - x1) / 2); return `M${x1} ${y1}C${x1 + d} ${y1} ${x2 - d} ${y2} ${x2} ${y2}`; };
/** The line between two notes, from the sides that face each other: its path, arrow and middle. */
function between(a, b, form, tallA = 90, tallB = 90) {
  const W = L.NOTE_W, below = b.y > a.y + tallA + 20, above = b.y + tallB + 20 < a.y, right = b.x > a.x + W + 20, left = b.x + W + 20 < a.x;
  if ((below || above) && (form === "baum" || (!right && !left))) {
    const s = below ? 1 : -1, x1 = a.x + W / 2, y1 = below ? a.y + tallA : a.y, x2 = b.x + W / 2, y2 = (below ? b.y : b.y + tallB) - s * 3, bend = s * Math.max(30, Math.abs(y2 - y1) / 2);
    return { d: `M${x1} ${y1}C${x1} ${y1 + bend} ${x2} ${y2 - s * 8 - bend} ${x2} ${y2 - s * 8}`, tip: `M${x2} ${y2}l-5 ${-s * 9}h10z`, x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  }
  const s = left ? -1 : 1, x1 = left ? a.x : a.x + W, x2 = left ? b.x + W + 14 : b.x - 3, y1 = a.y + PORT, y2 = b.y + PORT, bend = s * Math.max(46, Math.abs(x2 - x1) / 2);
  return { d: `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - s * 8 - bend} ${y2} ${x2 - s * 8} ${y2}`, tip: `M${x2} ${y2}l${-s * 9} -5v10z`, x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
}

/** A thread hangs a little between two pins; it leaves a note at the bottom when the next one is below. */
function thread(a, b, tallA, tallB) {
  const W = L.NOTE_W, below = b.y > a.y + tallA + 20, above = b.y + tallB + 20 < a.y;
  const from = [a.x + W / 2, below ? a.y + tallA - 7 : a.y + 8], to = [b.x + W / 2, above ? b.y + tallB - 7 : b.y + 8];
  const far = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + Math.min(18, far * 0.05)];
  const t = 0.6, spot = [0, 1].map((i) => (1 - t) ** 2 * from[i] + 2 * t * (1 - t) * mid[i] + t * t * to[i]);
  const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
  return { d: `M${from}Q${mid} ${to}`, tip: "M7 0L-6 -6L-3 0L-6 6z", turn: `translate(${spot}) rotate(${angle})`, x: (from[0] + to[0]) / 2, y: (from[1] + to[1]) / 2 + Math.min(9, far * 0.025), pins: [below && from, above && to].filter(Boolean) };
}
export const tiltOf = (id) => ([...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 997, 7) / 997 - 0.5) * 2; // -1 to 1, always the same for a note

/** The look a wall really has: "app" is the wall painted for the design of the app, so without a design it is plain glass. */
export const lookOf = (style) => (style === "app" && !document.documentElement.dataset.design ? "glas" : style || "glas");
/** The painted wall holds its notes with pins and threads like the detective's; only the wall itself is another. */
export const lookClass = (start, style) => (lookOf(style) === "app" ? `${start}-detektiv ${start}-app` : `${start}-${lookOf(style)}`);

/** A small picture of a plan for the overview. */
export function thumbnail(plan) {
  const steps = plan.notes, notes = [...steps, ...plan.stickies], at = new Map(notes.map((n) => [n.id, n]));
  const x = Math.min(...notes.map((n) => n.x)), y = Math.min(...notes.map((n) => n.y));
  const w = Math.max(...notes.map((n) => n.x)) - x + L.NOTE_W, t = Math.max(...steps.map((n) => n.y + 90), ...plan.stickies.map((n) => n.y + L.STICKY)) - y;
  return svg("svg", { class: `thumb ${lookClass("s", plan.style)}`, viewBox: `${x - 20} ${y - 20} ${Math.max(w, 700) + 40} ${Math.max(t, 260) + 40}`, "aria-hidden": "true" },
    ...plan.links.filter((l) => at.has(l.from) && at.has(l.to)).map((l) => svg("path", { d: between(at.get(l.from), at.get(l.to), plan.form).d })),
    ...plan.stickies.map((n) => svg("rect", { x: n.x, y: n.y, width: L.STICKY, height: L.STICKY, class: `n-${n.color}` })),
    ...steps.map((n) => svg("rect", { x: n.x, y: n.y, width: L.NOTE_W, height: 90, rx: ["detektiv", "app"].includes(lookOf(plan.style)) ? 3 : 18, class: `n-${n.color || "gelb"} ${n.done ? "done" : ""}` })));
}

/** save() stores and redraws, edit(note) opens its form, remove(note) asks first.
 *  free: a wall of loose notes only, whose text is their title. It has make(note), keep(note), drop(note), body(note) and acts(note). */
export function board(plan, { save, edit, remove, tick, toast, uid, undo, redo, record, free }) {
  const TEXT = free ? "title" : "text";
  /** What was typed belongs to the note now. An empty one goes. */
  const settle = (s) => {
    s[TEXT] = ui.draft.trim() || s[TEXT];
    if (free) { (s.title ? free.keep : free.drop)(s); return; }
    if (!s.text) plan.stickies = plan.stickies.filter((x) => x !== s);
  };
  ui.drag = false; // a gesture on the wall before this one is over
  const at = new Map([...plan.notes, ...plan.stickies].map((n) => [n.id, n])), ropes = ["detektiv", "app"].includes(lookOf(plan.style)), states = L.noteStates(plan);
  const world = h("div", { class: "world" }), lines = svg("svg", { class: "lines", "aria-hidden": "true" }), threads = svg("svg", { class: "lines threads", "aria-hidden": "true" });
  const zoomText = h("span", { class: "num" });
  const el = h("div", { class: `board ${lookClass("style", plan.style)}`, role: "group", "aria-label": tr("Tafel") }, world);
  const els = new Map();
  let cam = cams.get(plan.id);

  function look() {
    cams.set(plan.id, cam);
    world.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})`;
    el.style.setProperty("--grid", `${24 * cam.z}px`);
    el.style.setProperty("--x", `${cam.x}px`);
    el.style.setProperty("--y", `${cam.y}px`);
    zoomText.textContent = `${Math.round(cam.z * 100)} %`;
  }
  function zoom(factor, px = el.clientWidth / 2, py = el.clientHeight / 2) {
    const z = Math.min(1.8, Math.max(0.25, cam.z * factor));
    cam = { x: px - ((px - cam.x) * z) / cam.z, y: py - ((py - cam.y) * z) / cam.z, z };
    look();
  }
  function fit() {
    const all = [...at.values()], wide = (n) => (plan.notes.includes(n) ? L.NOTE_W : L.STICKY);
    if (!all.length) { cam = { x: 60, y: 60, z: 1 }; look(); return; }
    const x = Math.min(...all.map((n) => n.x)), y = Math.min(...all.map((n) => n.y));
    const w = Math.max(...all.map((n) => n.x + wide(n))) - x, t = Math.max(...all.map((n) => n.y + els.get(n.id).offsetHeight)) - y;
    const z = Math.min(1, Math.max(0.25, Math.min((el.clientWidth - 90) / w, (el.clientHeight - 110) / t)));
    cam = { x: (el.clientWidth - w * z) / 2 - x * z, y: Math.max(30, (el.clientHeight - 40 - t * z) / 2) - y * z, z };
    look();
  }
  const spot = (e) => { const r = el.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; };
  const onWall = (e) => { const { px, py } = spot(e); return { x: (px - cam.x) / cam.z, y: (py - cam.y) / cam.z }; };

  function drawLines() {
    const tall = (n) => els.get(n.id)?.offsetHeight || 90;
    threads.replaceChildren();
    lines.replaceChildren(...plan.links.filter((l) => at.has(l.from) && at.has(l.to)).map((l) => {
      const a = at.get(l.from), b = at.get(l.to), { d, tip, x, y, turn, pins } = ropes ? thread(a, b, tall(a), tall(b)) : between(a, b, plan.form, tall(a), tall(b));
      if (ropes) threads.append(svg("path", { d, class: "shade" }), svg("path", { d, class: "rope" }), svg("path", { d: tip, class: "tip-end", transform: turn }), ...pins.map(([cx, cy]) => svg("circle", { cx, cy, r: 5 })));
      const group = svg("g", { class: `link ${a.done ? "done" : ""}` }, svg("path", { d, class: "hit" }), svg("path", { d, class: "line" }), !ropes && svg("path", { d: tip, class: "tip-end" }),
        svg("circle", { cx: x, cy: y, r: 11 }),
        svg("path", { class: "cut", d: `M${x - 3.5} ${y - 3.5}l7 7m0-7l-7 7` }));
      group.addEventListener("click", () => { plan.links = plan.links.filter((x) => x !== l); save(); toast(tr("Verbindung entfernt.")); });
      return group;
    }));
  }
  function addNote(x, y, from) {
    const note = { id: uid(), x: Math.round(x), y: Math.round(y), title: "", note: "", minutes: 0, color: from?.color || "gelb", done: false };
    plan.notes.push(note);
    if (from) L.addLink(plan, from.id, note.id);
    startWriting(note);
    save();
  }
  function stick(x, y, color, text = "") {
    const s = { id: uid(), x: Math.round(x), y: Math.round(y), [TEXT]: text, color: color || ui.color, tilt: Math.round(Math.random() * 80 - 40) / 10 };
    ui.color = s.color;
    plan.stickies.push(s);
    free?.make(s);
    ui.fresh = s.id;
    if (!text) startWriting(s);
    save();
  }
  /** Peel a sticky note off; undo brings it back. */
  function peel(s) {
    ui.drag = true; // nothing may redraw the wall while it falls
    els.get(s.id).classList.add("peel");
    setTimeout(() => { ui.drag = false; plan.stickies = plan.stickies.filter((x) => x.id !== s.id); save(); toast(tr("Zettel abgenommen. Strg + Z holt ihn zurück.")); }, 280);
  }
  const addNext = (from) => { const { x, y } = L.nextSpot(plan, from); addNote(x, y, from); };
  function finish(next) {
    const note = at.get(ui.writing);
    if (!note) return;
    ui.writing = null;
    if (plan.stickies.includes(note)) {
      settle(note);
      if (note[TEXT] && next) { const { x, y } = L.freeSpot(L.planBoxes(plan), note.x + L.STICKY + 30, note.y); stick(x, y, note.color); return; }
      ui.focus = true;
      save();
      return;
    }
    note.title = ui.draft.trim() || note.title;
    if (!note.title) L.removeNote(plan, note.id);
    else if (next) { addNext(note); return; }
    ui.focus = true;
    save();
  }
  /** Typing ended with a click on a button: keep the text now, but redraw only after the click, or it would hit nothing. */
  function finishLate() {
    const note = at.get(ui.writing);
    ui.writing = null;
    if (plan.stickies.includes(note)) {
      settle(note);
    } else if (note) {
      note.title = ui.draft.trim() || note.title;
      if (!note.title) L.removeNote(plan, note.id);
    }
    record?.();
    const redraw = () => { for (const type of ["pointerup", "pointercancel"]) document.removeEventListener(type, redraw); setTimeout(save); };
    for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, redraw);
  }
  function pick(id) {
    ui.picked = id;
    for (const [key, x] of els) x.classList.toggle("picked", key === id);
  }

  /** Typing inside a note: Enter ends it, Tab starts the next one. */
  const writeIn = (n, was, hintText, label) => h("textarea", { rows: 2, value: ui.draft, placeholder: hintText, "aria-label": label, oninput: (e) => { ui.draft = e.target.value; }, onblur: () => { if (!redrawing && ui.writing === n.id) (pressed?.closest?.("button:not(.port), input, a, label, select") ? finishLate : finish)(); },
    onkeydown: (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); finish(); }
      if (e.key === "Tab" && !e.shiftKey && ui.draft.trim()) { e.preventDefault(); finish(true); }
      if (e.key === "Escape") { ui.draft = was; finish(); }
    } });
  const keys = (n, onremove) => (e) => {
    if (e.target !== els.get(n.id)) return;
    const way = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (way) { n.x += way[0]; n.y += way[1]; } else if (e.key === "Enter") startWriting(n); else if (e.key === "Delete") { onremove(n); return; } else return;
    e.preventDefault();
    ui.picked = n.id;
    ui.focus = true;
    save();
  };
  function place(x, n) {
    x.dataset.id = n.id;
    x.style.left = `${n.x}px`;
    x.style.top = `${n.y}px`;
    return x;
  }
  function stickyEl(s) {
    const writing = ui.writing === s.id;
    const x = h("div", { class: `sticky n-${s.color} ${ui.picked === s.id ? "picked" : ""} ${ui.fresh === s.id ? "fresh" : ""} ${ui.landed === s.id ? "landed" : ""}`, tabindex: writing ? null : 0, role: "group", "aria-label": tr("Zettel: {text}", { text: s[TEXT] }), onkeydown: keys(s, free ? remove : peel), onfocus: () => pick(s.id) },
      writing ? writeIn(s, s[TEXT], tr("Idee …"), tr("Zettel")) : free ? free.body(s) : h("p", null, s.text),
      !writing && h("div", { class: "acts" }, !free && iconBtn("check", tr("Zu einem Schritt machen"), () => { L.stickyToStep(plan, s.id); save(); }),
        iconBtn("drop", tr("Farbe wechseln"), () => { s.color = nextColor(s.color); ui.color = s.color; ui.picked = s.id; save(); }),
        ...(free ? free.acts(s) : [iconBtn("cross", tr("Zettel abnehmen"), () => peel(s))])));
    x.style.setProperty("--tilt", `${s.tilt ?? tiltOf(s.id) * 4}deg`);
    return place(x, s);
  }
  function noteEl(n) {
    const state = states.get(n.id), writing = ui.writing === n.id;
    const said = { done: tr("erledigt"), ready: tr("jetzt dran"), waiting: tr("wartet") }[state];
    const title = writing
      ? writeIn(n, n.title, tr("Was ist zu tun?"), tr("Schritt"))
      : h("h3", null, n.title);
    const x = h("div", { class: `note n-${n.color || "gelb"} ${state} ${ui.picked === n.id ? "picked" : ""}`, tabindex: writing ? null : 0, role: "group", "aria-label": `${n.title}, ${said}`, "data-stamp": tr("erledigt"), onkeydown: keys(n, remove),
      onfocus: () => pick(n.id) },
    h("div", { class: "line1" }, h("input", { type: "checkbox", checked: n.done, "aria-label": tr("{name} erledigt", { name: n.title }), onchange: (e) => { n.done = e.target.checked; tick(n); } }), title,
      !writing && iconBtn("info", tr("{name} bearbeiten", { name: n.title }), () => edit(n))),
    n.note && h("p", { class: "text" }, n.note),
    h("p", { class: "state" }, said, n.minutes > 0 && ` · ${tr("{n} Min.", { n: n.minutes })}`),
    btn(icon("plus"), null, "port out", { "aria-label": tr("Nächster Schritt nach {name}", { name: n.title }), title: tr("Klicken: nächster Schritt. Ziehen: verbinden."),
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); addNext(n); } } }));
    x.style.setProperty("--tilt", `${tiltOf(n.id) * 1.6}deg`);
    return place(x, n);
  }

  // One gesture at a time: move a note, draw a link or move the wall.
  el.addEventListener("pointerdown", (e) => {
    if (e.button > 1 || e.target.closest(".tools, .link")) return;
    const port = e.target.closest(".port.out"), noteAt = e.target.closest(".note, .sticky"), note = noteAt && at.get(noteAt.dataset.id);
    if (!port && e.target.closest("button, input, textarea")) return;
    if (ui.writing) document.activeElement?.blur(); // ends writing and redraws; the next press starts the gesture
    if (!el.isConnected) return;
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY, cam: { ...cam }, nx: note?.x, ny: note?.y };
    let moved = false, line = null;
    if (note) { pick(note.id); els.get(note.id).focus({ preventScroll: true }); } else pick(null);
    el.setPointerCapture(e.pointerId);
    ui.drag = true;
    const move = (m) => {
      const dx = m.clientX - start.x, dy = m.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      if (port) {
        line ??= lines.appendChild(svg("path", { class: "line new" }));
        const to = onWall(m);
        line.setAttribute("d", curve(note.x + L.NOTE_W, note.y + PORT, to.x, to.y));
        const over = document.elementFromPoint(m.clientX, m.clientY)?.closest(".note, .sticky");
        for (const x of els.values()) x.classList.toggle("target", x === over && x !== noteAt);
      } else if (note) {
        note.x = Math.round(start.nx + dx / cam.z);
        note.y = Math.round(start.ny + dy / cam.z);
        noteAt.style.left = `${note.x}px`;
        noteAt.style.top = `${note.y}px`;
        noteAt.classList.add("moving");
        drawLines();
      } else {
        cam = { ...cam, x: start.cam.x + dx, y: start.cam.y + dy };
        el.classList.add("panning");
        look();
      }
    };
    const end = (u) => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      ui.drag = false;
      el.classList.remove("panning");
      if (port && u.type === "pointerup") {
        if (!moved) { addNext(note); return; }
        const over = document.elementFromPoint(u.clientX, u.clientY)?.closest(".note, .sticky"), to = onWall(u);
        if (!over) { addNote(to.x, to.y - PORT, note); return; }
        if (over.matches(".sticky")) L.stickyToStep(plan, over.dataset.id); // a thread turns an idea into a step
        if (over !== noteAt && !L.addLink(plan, note.id, over.dataset.id)) toast(tr("Das geht nicht: Die Schritte würden im Kreis laufen oder sind schon verbunden."));
        save();
      } else if (port) save();
      else if (note && moved) { ui.focus = true; ui.landed = note.id; save(); }
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  });
  el.addEventListener("dblclick", (e) => {
    const hit = document.elementFromPoint(e.clientX, e.clientY); // the event itself names the wall, which holds the pointer
    if (hit?.closest("button, input, textarea, .tools, .link")) return;
    const note = at.get(hit?.closest(".note, .sticky")?.dataset.id), to = onWall(e);
    if (note) { startWriting(note); save(); } else if (free) stick(to.x - L.STICKY / 2, to.y - 30); else addNote(to.x - L.NOTE_W / 2, to.y - PORT);
  });
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    const { px, py } = spot(e);
    if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY / 400), px, py);
    else { cam = { ...cam, x: cam.x - (e.shiftKey ? e.deltaY : e.deltaX), y: cam.y - (e.shiftKey ? 0 : e.deltaY) }; look(); }
  });

  for (const n of plan.notes) els.set(n.id, noteEl(n));
  for (const s of plan.stickies) els.set(s.id, stickyEl(s));
  ui.fresh = ui.landed = null;
  world.append(lines, ...els.values(), threads);
  el.append(h("div", { class: "tools" }, iconBtn("minus", tr("Kleiner"), () => zoom(1 / 1.2)), zoomText, iconBtn("plus", tr("Größer"), () => zoom(1.2)), btn(tr("Alles zeigen"), fit, "quiet"),
    ...(free ? [] : [iconBtn("undo", tr("Rückgängig"), undo), iconBtn("redo", tr("Wiederholen, was rückgängig war"), redo)])));
  drawLines();
  queueMicrotask(() => { // the wall is on the page now, so sizes are known
    if (!el.isConnected) return;
    if (cam) look(); else fit();
    drawLines(); // lines that leave below need the height
    const area = world.querySelector("textarea");
    if (area && els.has(ui.writing)) {
      const box = els.get(ui.writing).getBoundingClientRect(), wall = el.getBoundingClientRect(); // a new note may lie outside the view
      const over = (lo, hi, min, max) => (hi > max ? max - hi : lo < min ? min - lo : 0);
      cam = { ...cam, x: cam.x + over(box.left, box.right, wall.left + 20, wall.right - 50), y: cam.y + over(box.top, box.bottom, wall.top + 20, wall.bottom - 60) };
      look();
      area.focus({ preventScroll: true });
      area.setSelectionRange(ui.draft.length, ui.draft.length);
    } else if (ui.focus) els.get(ui.picked)?.focus({ preventScroll: true });
    ui.focus = false;
  });
  /** Where a note from the button above lands: in the middle of what is visible. */
  el.addInView = () => { const x = (el.clientWidth / 2 - cam.x) / cam.z - L.NOTE_W / 2; addNote(x, L.freeY(plan.notes, x, (el.clientHeight / 3 - cam.y) / cam.z)); };
  const heights = () => new Map([...els].map(([id, x]) => [id, x.offsetHeight]));
  el.stickAt = (cx, cy, color) => { const to = onWall({ clientX: cx, clientY: cy }); stick(to.x - L.STICKY / 2, to.y - 30, color); };
  el.stickInView = (color, text) => {
    const { x, y } = L.freeSpot(L.planBoxes(plan, heights()), (el.clientWidth / 2 - cam.x) / cam.z - L.STICKY / 2, (el.clientHeight / 2 - cam.y) / cam.z - L.STICKY / 2);
    stick(x, y, color, text);
  };
  /** Glide to a note and pick it. */
  el.show = (id) => {
    const n = at.get(id), z = Math.max(cam.z, 0.8);
    cam = { x: el.clientWidth / 2 - (n.x + L.NOTE_W / 2) * z, y: el.clientHeight / 2 - (n.y + 50) * z, z };
    world.classList.add("glide");
    setTimeout(() => world.classList.remove("glide"), 450);
    look();
    pick(id);
  };
  el.forgetView = () => cams.delete(plan.id);
  el.heights = heights;
  return el;
}
