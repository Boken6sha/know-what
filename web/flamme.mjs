// The flame: days on which enough was learned in languages. First the rules, without any screen code, then the drawing.
import { addDays, daysBetween } from "./logic.mjs";
import { btn, h, iconBtn, svg } from "./dom.mjs";
import { locale, tr } from "./i18n.mjs";

export const GOAL = 10; // minutes a day, unless another goal was chosen
export const CAP = 30; // seconds one answer can count at most, so an open window earns nothing
export const STAGES = [1, 3, 7, 30, 100, 365]; // days from which the flame looks different
export const EARN = 7, STOCK = 2; // learned days for one rest day, and how many can be saved up
const KEEP = 30; // days after which the entries of a day become one

// ---- Learning time. learned = { "2026-12-26~window": seconds }: every window writes only its own entry, so two of them never overwrite each other. ----

/** Seconds per day, all windows together. */
export function perDay(learned) {
  const out = {};
  for (const [k, n] of Object.entries(learned)) out[k.slice(0, 10)] = (out[k.slice(0, 10)] || 0) + n;
  return out;
}
/** One entry per day for all that is long over, so the data stays small. The same object if there is nothing to do. */
export function fold(learned, today) {
  const old = (k) => k.length > 10 && k.slice(0, 10) < addDays(today, -KEEP);
  if (!Object.keys(learned).some(old)) return learned;
  const out = Object.fromEntries(Object.entries(learned).filter(([k]) => !old(k)));
  for (const [k, n] of Object.entries(learned)) if (old(k)) out[k.slice(0, 10)] = (out[k.slice(0, 10)] || 0) + n;
  return out;
}

/** Measures the time between two answers. now() is a clock that only runs forward, whatever happens to the date. */
export function stopwatch(now = () => performance.now()) {
  let last = null, rest = 0;
  return {
    /** A round begins, or another window has just counted this moment. */
    start() { last = now(); },
    /** Another window was answered in: time counts only once. */
    elsewhere() { if (last !== null) last = now(); },
    /** Whole seconds since the last answer, at most cap. Fractions are kept for the next time. */
    take(cap = CAP) {
      if (last === null) { last = now(); return 0; }
      const at = now();
      rest += Math.min(cap * 1000, Math.max(0, at - last));
      last = at;
      const whole = Math.floor(rest / 1000);
      rest -= whole * 1000;
      return whole;
    },
  };
}

// ---- Goals. goals = { day: minutes } says from which day on a goal is valid, so a new one never changes the past. ----

export const goalOn = (goals, day) => goals[Object.keys(goals).filter((d) => d <= day).sort().at(-1)] ?? GOAL;
export const isReached = (learned, goals, day) => (perDay(learned)[day] || 0) >= goalOn(goals, day) * 60;
/** A new goal is valid from today. If today is done already, a higher one starts tomorrow.
 * Goals after today go, unless there are learned days for them: then it is the clock that is wrong now. */
export function withGoal(goals, learned, today, minutes) {
  const latest = Object.keys(perDay(learned)).sort().at(-1) || "";
  const out = Object.fromEntries(Object.entries(goals).filter(([d]) => d <= today || latest >= d)), now = goalOn(out, today);
  if (minutes === now) return out;
  out[minutes > now && isReached(learned, goals, today) ? addDays(today, 1) : today] = minutes;
  return out;
}
export function reachedDays(learned, goals) {
  return Object.entries(perDay(learned)).filter(([day, n]) => n >= goalOn(goals, day) * 60).map(([day]) => day).sort();
}

// ---- The rules of the flame, worked out from the learned days alone ----

/**
 * days: days on which the goal was reached, in any order. Days after today are left out.
 * count: learned days of the running flame; days off do not add to it. record: the highest count ever.
 * rest: rest days in stock, next: learned days until one more (null if the stock is full), used: days that took one.
 * since: days off since the last learned day. out: there was a flame, but it has gone out.
 */
export function flame(days, today) {
  const list = [...new Set(days)].filter((d) => d <= today).sort(), used = [];
  let count = 0, record = 0, rest = 0, earned = 0, last = null;
  /** The days without learning between last and day. */
  const pause = (day) => {
    const missed = last ? Math.max(0, daysBetween(last, day) - 1) : 0;
    if (!count || !missed) return;
    const take = Math.min(missed, rest);
    for (let i = 1; i <= take; i += 1) used.push(addDays(last, i));
    rest -= take;
    if (missed > take) count = 0;
  };
  for (const day of list) {
    pause(day);
    count += 1;
    record = Math.max(record, count);
    if (rest < STOCK && (earned += 1) === EARN) { rest += 1; earned = 0; }
    last = day;
  }
  if (last !== today) pause(today); // today itself is still open
  return { count, record, rest, next: rest < STOCK ? EARN - earned : null, used, since: count ? used.filter((d) => d > last).length : 0, lit: last === today, out: count === 0 && record > 0, stage: stageOf(count) };
}
export const stageOf = (count) => Math.max(0, STAGES.findLastIndex((n) => count >= n));

// ---- The drawing: what burns changes with the stage, how it burns with the day ----

const NAMES = () => [tr("Funke"), tr("Kerze"), tr("Fackel"), tr("Lagerfeuer"), tr("Leuchtfeuer"), tr("Sonne")];
const f = (n) => Math.round(n * 10) / 10;
/** A tongue of fire that stands on x, y; lean moves its tip to the side. */
function tongue(x, y, w, t, lean = 0) {
  const p = (dx, dy) => `${f(x + dx * w)} ${f(y - dy * t)}`, tip = `${f(x + lean)} ${f(y - t)}`;
  return `M${p(0, 0)}C${p(-0.42, 0)} ${p(-0.62, 0.24)} ${p(-0.46, 0.46)}C${p(-0.34, 0.63)} ${f(x + lean * 0.4 - w * 0.02)} ${f(y - t * 0.7)} ${tip}C${f(x + lean * 0.7 + w * 0.2)} ${f(y - t * 0.8)} ${p(0.36, 0.64)} ${p(0.46, 0.42)}C${p(0.58, 0.18)} ${p(0.4, 0)} ${p(0, 0)}Z`;
}
let drawings = 0; // every gradient needs a name of its own on the page
const fade = (id, name, more) => svg(name === "glow" ? "radialGradient" : "linearGradient", { id, ...(name === "glow" ? {} : { x1: 0, y1: 1, x2: 0, y2: 0 }), ...more }, ...[0, 1, 2].map((i) => svg("stop", { offset: [0, 0.5, 1][i], class: `s-${name}${i}` })));

/** how: "voll" (goal reached today), "klein" (still open today) or "aus". Without a label it is only decoration. */
export function drawFlame(stage, how, label) {
  const id = `fl${drawings += 1}`, paint = (name) => `url(#${id}${name})`, size = how === "klein" ? 0.5 : 1;
  const shape = (cls, d, fill) => svg("path", { class: cls, d, ...(fill && { fill: paint(fill) }) });
  /** Three layers of fire, one inside the other, each with its own pace. */
  const fire = (x, y, w, t, lean = 0, n = 1) => svg("g", { class: `fire p${n}` }, shape("l1", tongue(x, y, w, t, lean), "outer"),
    shape("l2", tongue(x, y - 1, w * 0.68, t * 0.68, lean * 0.6), "mid"), shape("l3", tongue(x, y - 2, w * 0.38, t * 0.4, lean * 0.3), "core"));
  const burn = (y, ...kids) => how !== "aus" && svg("g", { transform: `translate(${f(60 * (1 - size))} ${f(y * (1 - size))}) scale(${size})` }, ...kids);
  const spark = (x, y, r, n) => svg("circle", { class: `spark p${n}`, cx: x, cy: y, r });
  const full = how === "voll", smoke = how === "aus" && svg("path", { class: "smoke", d: "M60 92c-7-8 7-14 0-23s6-13 1-21" });
  const parts = [
    () => [svg("ellipse", { class: "ash", cx: 60, cy: 118, rx: 27, ry: 6 }), shape("coal", "M42 117l7-9 9 2 5-5 9 3 7 9c-9 5-28 5-37 0Z"), shape("ember", "M52 114l5-3 4 3M65 111l5 3"),
      smoke, burn(112, fire(60, 112, 36, 52, 4)), full && spark(38, 82, 1.8, 1), full && spark(82, 70, 1.5, 2), full && spark(74, 48, 1.2, 3)],
    () => [svg("ellipse", { class: "ash", cx: 60, cy: 126, rx: 31, ry: 5 }), svg("rect", { x: 45, y: 82, width: 30, height: 43, rx: 5, fill: paint("wax") }), shape("melt", "M45 89c0-6 4-7 15-7s15 1 15 7c0 4-1 13-4 13s-2-8-5-8-3 5-6 5-3-3-6-3-2 12-5 12-4-12-4-19Z"),
      shape("wick", "M60 83c0-4 1-6 0-9"), smoke && svg("g", { transform: "translate(0 -20)" }, smoke), burn(78, fire(60, 78, 32, 58, 3))],
    () => [shape("wood", "M51 78h18l-5 47c-1 5-7 5-8 0Z"), shape("grain", "M57 90l1 32M63 92l-1 24"), shape("iron", "M45 70h30l-3 14H48Z"), shape("shine", "M49 74h22"), shape("iron", "M52 97h16l-.6 5H52.6Z"),
      burn(73, fire(47, 73, 24, 44, -8, 2), fire(73, 73, 24, 40, 8, 3), fire(60, 74, 38, 66, 2))],
    () => [svg("ellipse", { class: "ash", cx: 60, cy: 126, rx: 48, ry: 6 }), burn(114, fire(40, 114, 30, 54, -8, 2), fire(81, 114, 30, 48, 9, 3), fire(60, 115, 50, 92, 4)),
      ...[[22, 122, 94, 107], [98, 122, 26, 107]].map(([a, b, c, d]) => svg("path", { class: "log", d: `M${a} ${b}L${c} ${d}` })), ...[[22, 122], [98, 122]].map(([x, y]) => svg("circle", { class: "ring", cx: x, cy: y, r: 6 })), ...[[22, 122], [98, 122]].map(([x, y]) => svg("circle", { class: "ring in", cx: x, cy: y, r: 2.6 })),
      full && spark(30, 58, 1.9, 1), full && spark(92, 50, 1.7, 2), full && spark(82, 24, 1.4, 3), full && spark(38, 32, 1.3, 2)],
    () => [svg("ellipse", { class: "ash", cx: 60, cy: 129, rx: 34, ry: 4 }), burn(92, fire(38, 90, 28, 52, -11, 2), fire(82, 90, 28, 48, 11, 3), fire(60, 94, 54, 88, 3), shape("heart", tongue(60, 92, 17, 22, 1), "blue")),
      shape("iron", "M57 104h6v14h-6Z"), shape("iron", "M40 129c3-9 11-12 20-12s17 3 20 12Z"), shape("iron", "M28 78c1 17 13 27 32 27s31-10 32-27l-7 0c-1 4-3 7-6 9l-3-9h-7l-1 13c-4 1-12 1-16 0l-1-13h-7l-3 9c-3-2-5-5-6-9Z"), shape("shine", "M33 86c4 9 13 14 27 14"),
      full && spark(24, 44, 1.9, 1), full && spark(97, 40, 1.8, 2), full && spark(86, 16, 1.5, 3), full && spark(33, 18, 1.4, 2)],
    () => { // a sun: tongues all around a disc
      const ray = (i, n, w, t, r, cls, fill) => svg("g", { transform: `rotate(${f((i * 360) / n)} 60 66)` }, shape(cls, tongue(60, 66 - r, w, t, w * 0.35), fill));
      return [how !== "aus" && svg("g", { class: "corona" }, ...(full ? Array.from({ length: 12 }, (_, i) => ray(i, 12, 20, i % 2 ? 24 : 34, 24, "l1", "outer")) : []), ...Array.from({ length: 12 }, (_, i) => ray(i + 0.5, 12, 14, full ? 20 : 11, 24, "l2", "mid"))),
        svg("circle", { class: how === "aus" ? "moon" : "disc", cx: 60, cy: 66, r: 30, ...(how !== "aus" && { fill: paint("sun") }) }), how === "aus" ? shape("rim", "M34 81a30 30 0 0 0 52 0") : shape("emblem", tongue(60, 84, 27, 38, 3), "core"),
        full && spark(14, 30, 1.7, 1), full && spark(107, 34, 1.8, 2), full && spark(100, 112, 1.5, 3), full && spark(18, 108, 1.4, 2)];
    },
  ][stage]();
  return svg("svg", { class: `flame st${stage} ${how}`, viewBox: "0 0 120 134", ...(label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" }) },
    svg("defs", {}, ...["outer", "mid", "core", "blue", "wax", "glow"].map((n) => fade(id + n, n)), fade(`${id}sun`, "sun")),
    svg("ellipse", { class: "halo", cx: 60, cy: [92, 56, 50, 76, 52, 66][stage], rx: 60, ry: 60, fill: paint("glow") }), ...parts);
}
const HOW = () => ({ voll: tr("brennt"), klein: tr("brennt klein"), aus: tr("noch nicht an") });
const looks = (x) => (x.lit ? "voll" : x.count ? "klein" : "aus");

/** The small sign of one day. Each kind has its own shape, not only its own colour. */
function daySign(kind) {
  const d = { gelernt: tongue(12, 21, 14, 18, 1.5), ruhe: "M15.5 4.5a8 8 0 1 0 4.6 12.2A7.2 7.2 0 0 1 15.5 4.5Z", offen: "M12 5a7.5 7.5 0 1 0 .01 0", leer: "M8 12.5h8" }[kind];
  return svg("svg", { class: `sign ${kind}`, viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d }));
}

/** What all parts of the page need to know. */
export function look(state, today) {
  const seconds = perDay(state.learned)[today] || 0;
  return { ...flame(reachedDays(state.learned, state.flameGoals), today), seconds, goal: goalOn(state.flameGoals, today), today };
}
const minutes = (x) => Math.min(x.lit ? Infinity : x.goal, Math.floor(x.seconds / 60));
const dayCount = (days) => tr(days === 1 ? "{n} Tag" : "{n} Tage", { n: days.toLocaleString(locale()) });
export function progress(x) {
  const fill = h("i");
  fill.style.width = `${Math.min(100, (x.seconds / 60 / x.goal) * 100)}%`;
  return h("div", { class: "fgoal" }, h("div", { class: "bar", "aria-hidden": "true" }, fill), h("span", { class: "num" }, tr("Heute {a} von {b} Min.", { a: minutes(x), b: x.goal })));
}
function message(x) {
  if (x.lit) return tr("Für heute geschafft.");
  if (x.out) return tr("Schön, dass du wieder da bist. Fang mit einer kurzen Runde an.");
  if (!x.count) return tr("Lern heute {n} Minuten, dann geht deine Flamme an.", { n: x.goal });
  if (x.since) { const days = x.since; return tr(days === 1 ? "Gestern war ein Ruhetag. Deine Flamme brennt weiter." : "Du hattest {n} Ruhetage. Deine Flamme brennt weiter.", { n: days }); }
  return tr("Mit deinem Tagesziel brennt sie heute wieder groß.");
}
const restText = (x) => {
  if (!x.rest) { const days = x.next; return tr(days === 1 ? "Nächster Ruhetag in {n} Lerntag" : "Nächster Ruhetag in {n} Lerntagen", { n: days }); }
  const days = x.rest;
  return tr(days === 1 ? "{n} Ruhetag übrig" : "{n} Ruhetage übrig", { n: days });
};

/** The row on the start page and above the languages. does: { round() starts to learn, about() explains } */
export function flamePanel(state, today, does) {
  const x = look(state, today), reached = new Set(reachedDays(state.learned, state.flameGoals)), used = new Set(x.used);
  const day = (d, opts) => new Intl.DateTimeFormat(locale(), { timeZone: "UTC", ...opts }).format(new Date(`${d}T00:00:00Z`));
  const strip = h("ul", { class: "fdays", "aria-label": tr("Die letzten 7 Tage") }, Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => {
    const kind = reached.has(d) ? "gelernt" : used.has(d) ? "ruhe" : d === today ? "offen" : "leer";
    const says = `${day(d, { weekday: "long" })}: ${{ gelernt: tr("gelernt"), ruhe: tr("Ruhetag"), offen: tr("noch offen"), leer: tr("frei") }[kind]}`;
    return h("li", { class: d === today ? "now" : null, title: says }, h("span", { "aria-hidden": "true" }, day(d, { weekday: "short" }).slice(0, 2)), daySign(kind), h("span", { class: "vh" }, says));
  }));
  return h("section", { class: `panel flamebox ${looks(x)}`, "aria-label": tr("Deine Flamme") },
    drawFlame(x.stage, looks(x), `${NAMES()[x.stage]}, ${HOW()[looks(x)]}`),
    h("div", { class: "fmain" }, h("h2", null, x.count ? dayCount(x.count) : tr("Deine Flamme")), h("p", { class: "soft" }, message(x)), progress(x)),
    h("div", { class: "fside" }, strip, h("p", { class: "frest soft" }, h("span", null, daySign("ruhe"), restText(x)), x.record > x.count && h("span", null, tr("Rekord: {x}", { x: dayCount(x.record) })))),
    h("div", { class: "fdo" }, btn(tr("Kurze Runde"), does.round, x.out ? "main" : null), iconBtn("info", tr("So geht die Flamme"), does.about)));
}

/** Everything about it in the dialog: the rules and the stages. */
export function aboutFlame(state, today, dlg, settings) {
  const x = look(state, today), next = STAGES.find((n) => n > x.count);
  dlg.replaceChildren(h("h2", { id: "dialog-title" }, tr("So geht die Flamme")),
    h("ul", { class: "frules" },
      h("li", null, tr("Lern jeden Tag {n} Minuten in deinen Sprachen: Karteikarten, Spiel oder Vokabeln tippen. Es zählt die Zeit, in der du antwortest.", { n: x.goal })),
      h("li", null, tr("Für 7 Lerntage bekommst du einen Ruhetag, bis zu 2 hebst du auf. Lässt du einen Tag aus, wird er von selbst benutzt."), " ", h("b", null, x.next === null ? tr("Du hast gerade {n}, mehr gehen nicht.", { n: x.rest }) : tr("Du hast gerade {n}. Lerntage bis zum nächsten: {m}.", { n: x.rest, m: x.next }))),
      h("li", null, tr("Geht sie aus, fängst du einfach neu an. Dein Rekord bleibt."), x.record > 0 && [" ", h("b", null, tr("Rekord: {x}", { x: dayCount(x.record) }))])),
    h("ul", { class: "fstages", "aria-label": tr("Stufen") }, STAGES.map((n, i) => {
      const had = x.record >= n;
      return h("li", { class: `${had ? "had" : ""} ${x.count && i === x.stage ? "now" : ""}` }, drawFlame(i, had ? "voll" : "aus"), h("b", null, NAMES()[i]), h("small", null, tr("ab {x}", { x: dayCount(n) })), h("span", { class: "vh" }, had ? tr("erreicht") : tr("noch nicht erreicht")));
    })),
    next && x.count > 0 && h("p", { class: "soft fnext" }, tr("Bis zur nächsten Stufe: {x}", { x: dayCount(next - x.count) })),
    h("div", { class: "foot" }, btn(tr("Ziel ändern"), () => { dlg.close(); settings(); }), h("span"), btn(tr("Schließen"), () => dlg.close(), "main")));
  dlg.showModal();
  dlg.scrollTop = 0;
}

let clearing;
/** A short, quiet sign that the goal is reached. It takes no focus and no clicks. */
export function celebrate(state, today) {
  const el = document.getElementById("flame"), x = look(state, today), fresh = STAGES.includes(x.count) && x.count > 1;
  el.replaceChildren(h("div", { class: "fcard glass" }, drawFlame(x.stage, "voll"),
    h("div", null, h("b", null, tr("Tagesziel geschafft")), h("p", { class: "soft" }, fresh ? `${dayCount(x.count)}. ${tr("Neue Stufe: {name}", { name: NAMES()[x.stage] })}` : dayCount(x.count)))));
  clearTimeout(clearing);
  clearing = setTimeout(() => el.replaceChildren(), 6000);
}
