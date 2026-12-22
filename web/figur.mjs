// The thinker on the start page. How the day is going decides his mood, his light and what flies around him.
import { tr } from "./i18n.mjs";
import { h } from "./dom.mjs";

const LOOK = { legende: { beat: 2.4, sparks: 22 }, lauf: { beat: 1.6, sparks: 14 }, fokus: { beat: 1, sparks: 0 }, ruhe: { beat: 4, sparks: 0 }, druck: { beat: 0.7, sparks: 12 }, alarm: { beat: 0.4, sparks: 0 }, nacht: { beat: 5, sparks: 0 } };
const box = (cls, ...kids) => h("div", { class: cls }, ...kids);
/** Things that circle around him, evenly spread. */
function orbit(cls, count, kind) {
  return box(`orbit ${cls}`, Array.from({ length: Math.min(8, count) }, (_, i) => {
    const el = box("seat", box(typeof kind === "function" ? kind(i) : kind));
    el.style.setProperty("--turn", `${(i / Math.min(8, count)) * 360}deg`);
    return el;
  }));
}

/** day: from L.dayMood. sheets: urgency of every deadline in sight, "late", "near" or "far". */
export function figure({ mood, share, finished }, sheets, name) {
  const { beat, sparks } = LOOK[mood];
  const el = h("button", { type: "button", class: `figure m-${mood}`, "aria-label": name, title: tr("Drück ihn mal"), onclick: () => {
    el.classList.remove("burst");
    void el.offsetWidth; // start the wave anew
    el.classList.add("burst");
  } },
  box("sky"), box("ground"), box("wave"),
  box("space", orbit("papers", sheets.length, (i) => `leaf ${sheets[i]}`), orbit("stars", finished, "star"),
    box("float", box("aura a1", box("shape")), box("aura a2", box("shape")), box("aura a3", box("shape")), box("body", box("skin"), box("nod"), box("light"), box("eye"), box("watch")))),
  box("sparks", Array.from({ length: sparks }, (_, i) => {
    const s = h("i");
    s.style.left = `${(i * 61.8) % 100}%`;
    s.style.animationDelay = `${-((i * 0.77) % 4)}s`;
    s.style.animationDuration = `${2.6 + ((i * 37) % 20) / 10}s`;
    return s;
  })), box("storm", box("rain"), box("flash")));
  el.style.setProperty("--beat", `${beat}s`);
  el.style.setProperty("--power", String(0.35 + 0.65 * share));
  el.style.setProperty("--now", `-${performance.now() / 1000}s`); // go on turning where the last picture stopped
  return el;
}
