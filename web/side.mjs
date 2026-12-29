// The panel beside the planning wall: tools, the list of steps and a notepad.
import { lookClass, lookOf } from "./board.mjs";
import * as L from "./logic.mjs";
import { tr } from "./i18n.mjs";
import { btn, h, icon, iconBtn } from "./dom.mjs";

const ui = { open: window.innerWidth > 1000, tab: "tools" };
/** "Original" is the wall painted for the design of the app; the standard design has none of its own. */
export const LOOKS = () => [...(document.documentElement.dataset.design ? [["app", tr("Original")]] : []), ["glas", tr("Glas")], ["detektiv", tr("Detektiv")], ["sterne", tr("Sternkarte")]];
const FORMS = () => [["fluss", tr("Fluss"), tr("Von links nach rechts")], ["baum", tr("Baum"), tr("Von oben nach unten")],
  ["weg", tr("Weg"), tr("In Schlangenlinien, gut für lange Pläne")], ["mindmap", tr("Mindmap"), tr("Rund um die Mitte")]];

/** Click a paper to stick it into view, or drag it to a place on the wall. */
function paper(wall, color, name) {
  const el = btn(null, (e) => { if (!e.detail) wall.stickInView(color); }, `paper n-${color}`, { "aria-label": tr("Zettel ankleben: {name}", { name }), title: name });
  el.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    e.preventDefault();
    let ghost = null;
    el.setPointerCapture(e.pointerId);
    const move = (m) => {
      if (!ghost && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 6) return;
      ghost ??= document.body.appendChild(h("div", { class: `sticky ghost n-${color}` }));
      ghost.style.left = `${m.clientX - L.STICKY / 2}px`;
      ghost.style.top = `${m.clientY - 30}px`;
    };
    const end = (u) => {
      for (const [type, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) el.removeEventListener(type, f);
      const moved = ghost !== null;
      ghost?.remove();
      if (u.type !== "pointerup") return;
      if (!moved) wall.stickInView(color);
      else if (document.elementFromPoint(u.clientX, u.clientY)?.closest(".board")) wall.stickAt(u.clientX, u.clientY, color);
    };
    for (const [type, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) el.addEventListener(type, f);
  });
  return el;
}

const part = (title, ...kids) => h("section", null, h("h3", null, title), ...kids);
function tools(plan, wall, { save, colors }) {
  return [
    part(tr("Zettel ankleben"), h("div", { class: "papers" }, colors.map(([key, name]) => paper(wall, key, name))), h("p", { class: "soft small" }, tr("Klick eine Farbe an oder zieh sie auf die Tafel."))),
    part(tr("Aussehen"), h("div", { class: "looks" }, LOOKS().map(([key, name]) => btn([h("span", { class: `sample ${lookClass("s", key)}` }, h("i"), h("i")), name], () => { plan.style = key; save(); }, null, { "aria-pressed": String(lookOf(plan.style) === key) })))),
    part(tr("Schritte anordnen"), h("div", { class: "forms" }, FORMS().map(([key, name, below]) => btn(name, () => { plan.form = key; L.arrange(plan, wall.heights()); wall.forgetView(); save(); }, null, { title: below, "aria-pressed": String((plan.form || "fluss") === key) })))),
    part(tr("So geht es"), h("dl", { class: "help" }, [[tr("Plus am Schritt"), tr("nächster Schritt, mehrmals für parallele")], [tr("Am Plus ziehen"), tr("verbinden, auch mit einem Zettel")], [tr("Doppelklick"), tr("Text ändern oder neuer Schritt")], [tr("Strg + Mausrad"), tr("größer und kleiner")], [tr("Linie anklicken"), tr("Verbindung löschen")]].flatMap(([key, what]) => [h("dt", null, key), h("dd", { class: "soft" }, what)]))),
  ];
}
function steps(plan, wall, { tick, schedule, when }) {
  const states = L.noteStates(plan), done = plan.notes.filter((n) => n.done).length;
  if (!plan.notes.length) return [h("p", { class: "soft" }, tr("Noch keine Schritte."))];
  const fill = h("i");
  fill.style.width = `${(done / plan.notes.length) * 100}%`;
  return [h("p", { class: "soft" }, tr("{a} von {b} Schritten", { a: done, b: plan.notes.length })), h("div", { class: "bar" }, fill),
    ...[["ready", tr("Jetzt dran")], ["waiting", tr("Wartet noch")], ["done", tr("Erledigt")]].map(([key, name]) => {
      const list = plan.notes.filter((n) => states.get(n.id) === key);
      return list.length > 0 && part(name, ...list.map((n) => h("div", { class: `step n-${n.color || "gelb"}` },
        h("input", { type: "checkbox", checked: n.done, "aria-label": tr("{name} erledigt", { name: n.title }), onchange: (e) => { n.done = e.target.checked; tick(n); } }),
        btn([n.title, when(n) && h("small", null, when(n))], () => wall.show(n.id), "goto"),
        !n.done && iconBtn("plan", tr("{name} in den Wochenplan", { name: n.title }), () => schedule(n)))));
    })];
}
function pad(plan, wall, { keep, toast }) {
  const area = h("textarea", { id: "pad", value: plan.pad || "", placeholder: tr("Schreib einfach los …"), "aria-label": tr("Notizblock"), spellcheck: "false", oninput: () => { plan.pad = area.value; keep(); } });
  return [h("div", { class: "sheet" }, area),
    btn(tr("Als Zettel ankleben"), () => { // the marked text, or else the line with the cursor
      let { selectionStart: from, selectionEnd: to } = area;
      if (from === to) {
        from = area.value.lastIndexOf("\n", from - 1) + 1;
        const end = area.value.indexOf("\n", to);
        to = end < 0 ? area.value.length : end;
      }
      const text = area.value.slice(from, to).trim();
      if (text) wall.stickInView(null, text); else toast(tr("Markier zuerst Text oder setz den Cursor in eine Zeile."));
    })];
}

export function side(plan, wall, api) {
  const el = h("aside", { id: "side", class: "side", "aria-label": tr("Werkzeuge") });
  const tabs = () => [["tools", tr("Werkzeuge")], ["steps", tr("Schritte")], ["pad", tr("Notizblock")]];
  const fill = () => el.replaceChildren(h("div", { class: "inner" },
    h("div", { class: "segment", role: "group", "aria-label": tr("Ansicht") }, tabs().map(([key, name]) => btn(name, () => { ui.tab = key; fill(); if (key === "pad") el.querySelector("#pad").focus(); }, null, { "aria-pressed": String(ui.tab === key) }))),
    h("div", { class: `content t-${ui.tab}` }, ({ tools, steps, pad })[ui.tab](plan, wall, api))));
  const show = () => { el.classList.toggle("open", ui.open); el.inert = !ui.open; button.setAttribute("aria-pressed", String(ui.open)); };
  const button = iconBtn("side", tr("Werkzeuge"), () => { ui.open = !ui.open; show(); }, "round end");
  fill();
  show();
  return { el, button };
}
