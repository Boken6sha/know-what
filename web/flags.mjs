// Small country flags drawn as SVG, because Windows has no flag emoji. All are drawn on 30 x 20.
import { svg } from "./dom.mjs";

const rect = (x, y, width, height, fill) => svg("rect", { x, y, width, height, fill });
const disc = (cx, cy, r, fill) => svg("circle", { cx, cy, r, fill });
const path = (d, fill, more) => svg("path", { d, fill, ...more });
const line = (d, stroke, width, more) => path(d, "none", { stroke, "stroke-width": width, ...more });
const field = (fill) => rect(0, 0, 30, 20, fill);

// Stripes as [colour, share]. Each one reaches to the far edge, so no gap shows between two of them.
const stripes = (parts, draw) => {
  const sum = parts.reduce((n, [, share]) => n + share, 0);
  let at = 0;
  return parts.map(([fill, share]) => { const el = draw(at / sum, fill); at += share; return el; });
};
const even = (colours) => colours.map((c) => (Array.isArray(c) ? c : [c, 1]));
const rows = (...colours) => stripes(even(colours), (at, fill) => rect(0, at * 20, 30, 20 - at * 20, fill));
const cols = (...colours) => stripes(even(colours), (at, fill) => rect(at * 30, 0, 30 - at * 30, 20, fill));

// Nordic cross: the bars are given as [colour, width], the widest first.
const nordic = (ground, x, ...bars) => [field(ground), ...bars.map(([c, w]) => line(`M${x} 0V20M0 10H30`, c, w))];

// Five-pointed star; "turn" is the direction of its first point in degrees, 0 is up.
const star = (cx, cy, r, fill, turn = 0) => svg("polygon", {
  fill,
  points: Array.from({ length: 10 }, (_, i) => {
    const a = ((turn + i * 36) * Math.PI) / 180, d = i % 2 ? r * 0.382 : r;
    return `${(cx + d * Math.sin(a)).toFixed(2)},${(cy - d * Math.cos(a)).toFixed(2)}`;
  }).join(" "),
});

// Korean trigram, standing outside the disc at the given angle; 1 is a whole bar, 0 a broken one.
const trigram = (angle, bars) => line(
  bars.map((whole, i) => { const x = 7.92 + i * 1.25; return whole ? `M${x} -2.5V2.5` : `M${x} -2.5V-.25M${x} .25V2.5`; }).join(""),
  "#000", 0.83, { transform: `translate(15 10) rotate(${angle})` });
const TILT = 33.69; // angle of the diagonal of a 3:2 flag

const FLAGS = {
  GB: () => [field("#012169"), line("M0 0L30 20M30 0L0 20", "#fff", 4),
    path("M0 0L15 10H12.6L0 1.6zM30 20L15 10H17.4L30 18.4zM30 0L15 10V8.4L27.6 0zM0 20L15 10V11.6L2.4 20z", "#c8102e"),
    line("M15 0V20M0 10H30", "#fff", 6.67), line("M15 0V20M0 10H30", "#c8102e", 4)],
  ES: () => [...rows(["#aa151b", 1], ["#f1bf00", 2], ["#aa151b", 1]),
    line("M6.6 8.2V13M12.4 8.2V13", "#b9b9b9", 0.8), path("M7.7 7.8h3.6v3.6a1.8 1.8 0 0 1-3.6 0z", "#aa151b"),
    path("M9.5 7.8h1.8v2.4H9.5z", "#eee"), path("M7.7 10.2h1.8v3a1.8 1.8 0 0 1-1.8-1.8z", "#f1bf00"),
    path("M7.7 7.4l-.3-1.5 1.1.5 1-.9 1 .9 1.1-.5-.3 1.5z", "#aa151b")],
  FR: () => cols("#0055a4", "#fff", "#ef4135"),
  IT: () => cols("#009246", "#fff", "#ce2b37"),
  PT: () => [...cols(["#060", 2], ["#f00", 3]), disc(12, 10, 4, "#ffe000"), line("M8.4 10H15.6M12 6.4V13.6", "#a88f00", 0.4),
    path("M9.7 7.4h4.6v3.2a2.3 2.3 0 0 1-4.6 0z", "#d00"), path("M10.6 8.3h2.8v2.3a1.4 1.4 0 0 1-2.8 0z", "#fff"),
    line("M12 8.7v2.8M11 10.1h2", "#039", 0.6)],
  DE: () => rows("#000", "#d00", "#ffce00"),
  NL: () => rows("#ae1c28", "#fff", "#21468b"),
  SE: () => nordic("#006aa7", 11.3, ["#fecc02", 4]),
  PL: () => rows("#fff", "#dc143c"),
  TR: () => [field("#e30a17"), disc(10, 10, 5, "#fff"), disc(11.25, 10, 4, "#e30a17"), star(16.4, 10, 2.5, "#fff", -90)],
  RU: () => rows("#fff", "#0039a6", "#d52b1e"),
  UA: () => rows("#0057b7", "#ffd700"),
  GR: () => [...rows(..."010101010".split("").map((white) => (white === "1" ? "#fff" : "#0d5eaf"))),
    rect(0, 0, 11.11, 11.11, "#0d5eaf"), line("M5.56 0V11.11M0 5.56H11.11", "#fff", 2.22)],
  SA: () => [field("#006c35"),
    line("M7 5v3.6h2.4V6M11 4.8v3.8M12.6 8.6h3V6.2M17.2 4.8v3.8h2.2V6.4M21 4.8v3.8M22.8 5.4v3.2M8.2 10.4h2M13 10.4h3.4M18.8 10.4h2", "#fff", 0.9, { "stroke-linecap": "round", "stroke-linejoin": "round" }),
    path("M7 13.7L21 13.3V14.5z", "#fff"), line("M20.8 12.7V15.1M21 13.9H23", "#fff", 0.8, { "stroke-linecap": "round" })],
  CN: () => [field("#ee1c25"), star(5, 5, 3, "#ff0"),
    // Each small star points at the middle of the big one.
    ...[[10, 2], [12, 4], [12, 7], [10, 9]].map(([x, y]) => star(x, y, 1, "#ff0", (Math.atan2(5 - x, y - 5) * 180) / Math.PI))],
  JP: () => [field("#fff"), disc(15, 10, 6, "#bc002d")],
  KR: () => [field("#fff"), disc(15, 10, 5, "#cd2e3a"),
    path("M-5 0A2.5 2.5 0 0 0 0 0A2.5 2.5 0 0 1 5 0A5 5 0 0 1 -5 0z", "#0047a0", { transform: `translate(15 10) rotate(${TILT})` }),
    trigram(180 + TILT, [1, 1, 1]), trigram(-TILT, [0, 1, 0]), trigram(180 - TILT, [1, 0, 1]), trigram(TILT, [0, 0, 0])],
  IN: () => [...rows("#f93", "#fff", "#138808"), svg("circle", { cx: 15, cy: 10, r: 2.6, fill: "none", stroke: "#000080", "stroke-width": 0.5 }),
    ...[0, 30, 60, 90, 120, 150].map((a) => line("M-2.6 0H2.6", "#000080", 0.25, { transform: `translate(15 10) rotate(${a})` })), disc(15, 10, 0.6, "#000080")],
  VN: () => [field("#da251d"), star(15, 10, 6, "#ff0")],
  TH: () => rows("#a51931", "#f4f5f8", ["#2d2a4a", 2], "#f4f5f8", "#a51931"),
  ID: () => rows("#ce1126", "#fff"),
  IR: () => [...rows("#239f40", "#fff", "#da0000"), line("M0 6.45H30M0 13.55H30", "#fff", 0.5, { "stroke-dasharray": "0.8 0.56" }),
    line("M15 7.6V12.4M13.9 7.9C12 9.4 12.6 11.6 14.4 12.1M16.1 7.9C18 9.4 17.4 11.6 15.6 12.1", "#da0000", 0.7)],
  IL: () => [field("#fff"), rect(0, 2, 30, 3, "#0038b8"), rect(0, 15, 30, 3, "#0038b8"),
    line("M15 6.4L18.12 11.8H11.88zM15 13.6L11.88 8.2H18.12z", "#0038b8", 0.7)],
  DK: () => nordic("#c8102e", 10.5, ["#fff", 2.9]),
  NO: () => nordic("#ba0c2f", 10.9, ["#fff", 5], ["#00205b", 2.5]),
  FI: () => nordic("#fff", 10.8, ["#002f6c", 5.45]),
  CZ: () => [...rows("#fff", "#d7141a"), path("M0 0L15 10L0 20z", "#11457e")],
  HU: () => rows("#ce2939", "#fff", "#477050"),
  RO: () => cols("#002b7f", "#fcd116", "#ce1126"),
  HR: () => [...rows("#f00", "#fff", "#171796"), path("M12 6h6v5a3 3 0 0 1-6 0z", "#fff"),
    // Checkerboard, red in the top left corner; the lowest row follows the round foot of the shield.
    path("M12 6h1.2v1.6H12zM14.4 6h1.2v1.6h-1.2zM16.8 6H18v1.6h-1.2zM13.2 7.6h1.2v1.6h-1.2zM15.6 7.6h1.2v1.6h-1.2zM12 9.2h1.2v1.6H12zM14.4 9.2h1.2v1.6h-1.2zM16.8 9.2H18v1.6h-1.2zM13.2 10.8h1.2v1.6h-1.2zM15.6 10.8h1.2v1.6h-1.2zM14.4 12.4h1.2v1.55a3 3 0 0 1-1.2 0z", "#f00"),
    line("M12 6h6v5a3 3 0 0 1-6 0z", "#f00", 0.3), path("M12 5.6L11.6 4l1.5.5.8-1.1 1.1.8 1.1-.8.8 1.1 1.5-.5-.4 1.6z", "#0093dd")],
};

export function flag(code) {
  const region = /[-_]([a-z]{2})(?![a-z0-9])/i.exec(code || "");
  const draw = region && FLAGS[region[1].toUpperCase()];
  return draw ? svg("svg", { class: "flag", viewBox: "0 0 30 20", "aria-hidden": "true", preserveAspectRatio: "xMidYMid slice" }, ...draw()) : null;
}
