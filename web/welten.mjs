// The designs of the whole app that have a painted world behind the pages. The pictures are welt-*.webp; what moves in front of them (ash, rain) are layers of their own that only slide, which costs hardly any power. Colours, typefaces and layers: welten.css.
import { h, svg } from "./dom.mjs";

/** The colour of the window's title bar and the layers that move. */
const WORLDS = { nebel: ["#0a0b0b", ["ash"]], bizarr: ["#1b0f24", []], neon: ["#14060a", ["rainfall far"]], westen: ["#8f0905", ["ash"]], regen: ["#101f31", ["rainfall far"]] };
const bars = () => document.querySelectorAll("meta[name=theme-color]");
let own; // the colours of the title bar in the standard design
/** Worn print: the edges of the letters fray a little and the ink has tiny gaps. westen.css uses it as url(#worn). */
const worn = () => svg("svg", { width: 0, height: 0 }, svg("filter", { id: "worn", x: "-2%", y: "-8%", width: "104%", height: "116%" },
  svg("feTurbulence", { type: "fractalNoise", baseFrequency: ".55", numOctaves: 2, seed: 4, result: "grain" }),
  svg("feDisplacementMap", { in: "SourceGraphic", in2: "grain", scale: 1.5, xChannelSelector: "R", yChannelSelector: "G", result: "rough" }),
  svg("feColorMatrix", { in: "grain", values: "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -9 6.9", result: "gaps" }),
  svg("feComposite", { in: "rough", in2: "gaps", operator: "in" })));
/** Two inks: every picture gets the shades of one row of colours, from dark to light. bizarr.css and neon.css use it as url(#duo). */
const DUO = { bizarr: ["#1b0f24", "#4a1d9c", "#8a3bd0", "#ffb52e", "#fff0a0"], neon: ["#0b0306", "#5c1218", "#c2342f", "#ff8a7a", "#d8fdff"] };
const duo = (row) => svg("svg", { width: 0, height: 0 }, svg("filter", { id: "duo", "color-interpolation-filters": "sRGB" },
  svg("feColorMatrix", { type: "matrix", values: ".3 .59 .11 0 0 .3 .59 .11 0 0 .3 .59 .11 0 0 0 0 0 1 0" }),
  svg("feComponentTransfer", {}, ...["R", "G", "B"].map((x, i) => svg("feFunc" + x, { type: "table", tableValues: row.map((c) => (parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16) / 255).toFixed(3)).join(" ") })))));
/** Dress the whole app; an unknown name gives the standard design. */
export function dress(name) {
  const root = document.documentElement, key = Object.hasOwn(WORLDS, name) ? name : "";
  if ((root.dataset.design || "") === key) return;
  document.getElementById("world")?.remove();
  own ??= [...bars()].map((x) => x.content);
  bars().forEach((x, i) => { x.content = key ? WORLDS[key][0] : own[i]; });
  if (!key) { delete root.dataset.design; return; }
  root.dataset.design = key;
  document.body.prepend(h("div", { id: "world", "aria-hidden": "true" }, ["picture", ...WORLDS[key][1], "shade"].map((x) => h("div", { class: x })), key === "westen" && worn(), DUO[key] && duo(DUO[key])));
}
