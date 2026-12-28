// The poster of the resolutions: big figures that fill with ink, tally marks, and torn paper when something is done.
import { h, svg } from "./dom.mjs";

/** The year across the whole width. share (0 to 1) is how far the ink stands. */
export function bigYear(year, share) {
  const word = (attrs) => { const el = svg("text", { x: 500, y: 316, "text-anchor": "middle", "font-size": 440, textLength: 1000, lengthAdjust: "spacingAndGlyphs", ...attrs }); el.textContent = String(year); return el; };
  const y = 318 - 328 * share; // the edge is brushed by hand
  return svg("svg", { class: "year", viewBox: "0 0 1000 326", role: "img", "aria-label": String(year) },
    svg("clipPath", { id: "ink" }, svg("path", { d: `M0 330V${y + 5}C90 ${y - 9} 170 ${y + 12} 290 ${y}S470 ${y + 10} 600 ${y - 4}S850 ${y + 11} 1000 ${y - 5}V330Z` })),
    word({}), share > 0 && word({ class: "inked", "clip-path": "url(#ink)" }));
}
/** Tally marks in fives; no two are quite alike. fresh: the last one was just made. next: the one to come is shown in the colour of the pen. */
export function tally(count, goal, fresh, next) {
  const off = (n, most) => ((Math.sin(n * 91.7) * 1e4) % 1) * most, whole = Math.max(count, goal);
  return Array.from({ length: Math.ceil(whole / 5) }, (_, g) => svg("svg", { viewBox: "0 0 43 34", "aria-hidden": "true" },
    ...Array.from({ length: Math.min(5, whole - g * 5) }, (_, i) => {
      const n = g * 5 + i, x = 6 + i * 9;
      const d = i < 4 ? `M${x + off(n, 1.6)} ${4 + off(n + 7, 2)}Q${x + off(n + 3, 2.4)} 17 ${x + off(n + 5, 2)} ${30 + off(n + 9, 2)}` : `M2 ${25 + off(n, 3)}Q20 ${18 + off(n + 2, 2)} 41 ${9 + off(n + 4, 3)}`;
      return svg("path", { d, class: next && n === count ? "next" : n >= count ? "open" : fresh && n === count - 1 ? "fresh" : "" });
    })));
}
/** Scraps of paper in the inks of the poster fly up from an element and flutter down. */
export function throwPaper(box, count = 170) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const poster = document.querySelector(".poster"), look = poster && getComputedStyle(poster), inks = ["--paper", "--ink", "--pen", "--pen"].map((x) => look?.getPropertyValue(x) || "#fff");
  const canvas = h("canvas", { class: "scraps", "aria-hidden": "true" }), ctx = canvas.getContext("2d"), scale = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * scale; canvas.height = innerHeight * scale;
  document.body.append(canvas);
  const roll = (from, to) => from + Math.random() * (to - from);
  let scraps = Array.from({ length: count }, () => {
    const angle = roll(-Math.PI * 0.95, -Math.PI * 0.05), v = roll(300, 1250);
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, w: roll(7, 20), h: roll(5, 13), cut: roll(-4, 4), turn: roll(0, 6), spin: roll(-7, 7), flip: roll(0, 6), sway: roll(2, 5), colour: inks[Math.floor(Math.random() * 4)] };
  }), last = performance.now();
  const draw = (now) => {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const s of scraps) {
      s.vx *= Math.exp(-1.6 * dt); s.vy = s.vy * Math.exp(-1.6 * dt) + 520 * dt;
      s.flip += s.sway * dt; s.turn += s.spin * dt * 0.6;
      s.x += (s.vx + Math.sin(s.flip) * 40) * dt; s.y += s.vy * dt;
      ctx.save();
      ctx.translate(s.x, s.y); ctx.rotate(s.turn); ctx.scale(1, Math.cos(s.flip));
      ctx.fillStyle = s.colour;
      ctx.beginPath(); ctx.moveTo(-s.w / 2, -s.h / 2); ctx.lineTo(s.w / 2, -s.h / 2 + s.cut); ctx.lineTo(s.w / 2 + s.cut, s.h / 2); ctx.lineTo(-s.w / 2, s.h / 2); ctx.fill();
      ctx.restore();
    }
    scraps = scraps.filter((s) => s.y < innerHeight + 30);
    if (scraps.length) requestAnimationFrame(draw); else canvas.remove();
  };
  requestAnimationFrame(draw);
}
