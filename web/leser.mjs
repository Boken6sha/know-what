// The book reader: picture pages (comics, scans, PDF) and set text, from left to right, from right to left and vertical.
// It only shows a Book (see ebook.mjs) and tells the app where the learner is.
import { tr } from "./i18n.mjs";
import { h, svg, icon, btn, iconBtn } from "./dom.mjs";

const HEAD = 52, FOOT = 52, WIDE = 900; // height of the two bars, and the width of a page in the scrolling view at 100 %
const SIZE = [13, 34], LINE = [1.3, 2.2], ZOOM = [1, 5]; // most and least of what can be set
const LOOK = { size: 19, font: "serif", line: 1.5, margin: 1, paper: "app", flow: "seiten" };
const DOTS = [600, 2400]; // width of the pictures that are asked for
const DENSE = /^(ja|zh|ko)\b/i, RIGHT = /^(ar|he|fa|ur|yi)\b/i;
const within = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x) => Math.round(x * 1e6) / 1e6;

// ---- Pure parts, tested in node ----
/** Which picture pages lie side by side: [[0], [1, 2], …]. The cover and wide pages are alone, shift pairs the cover with page 2.
    side(i) is what the file itself says: "first" or "second" page of a pair, or "alone". It counts as long as the learner has not shifted the pairs. */
export function spreads(count, { two = false, shift = false, wide = () => false, side = () => "" } = {}) {
  const out = [], says = (i, ...what) => !shift && what.includes(side(i));
  for (let i = 0; i < count; i++) {
    const cover = i === 0 && !shift && !says(0, "first");
    if (two && !cover && i + 1 < count && !wide(i) && !wide(i + 1) && !says(i, "second", "alone") && !says(i + 1, "first", "alone")) out.push([i, ++i]);
    else out.push([i]);
  }
  return out;
}
/** The pages after (way 1) or before (way -1) the ones on screen. Never repeats one, also when a page turned out to be wide in the meantime. */
export function neighbour(groups, shown, way) {
  const page = way > 0 ? shown.at(-1) + 1 : shown[0] - 1;
  return groups.find((g) => g.includes(page))?.filter((i) => (way > 0 ? i >= page : i <= page)) || null;
}
/** What a key does: a step 1 (on) or -1 (back) through the book, or a word. Left and right mean what the eye sees. */
export function keyStep(key, { rtl = false, shift = false } = {}) {
  if (key === " ") return shift ? "up" : "down";
  return { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, PageDown: "down", PageUp: "up", ArrowDown: "down", ArrowUp: "up",
    Home: "start", End: "end", "+": "more", "=": "more", "-": "less", 0: "reset", Backspace: "back", Enter: "bars" }[key] ?? null;
}
/** A tap: the outer thirds turn, the middle (0) is for the bars. */
export const tapStep = (x, width, rtl) => (x < width / 3 ? -1 : x > width * 2 / 3 ? 1 : 0) * (rtl ? -1 : 1) || 0;
/** Characters of the sections and a place in them, as a share of the whole book, and the way back. */
export function shareOf(lengths, section, part) {
  const all = lengths.reduce((a, b) => a + b, 0);
  return all ? within((lengths.slice(0, section).reduce((a, b) => a + b, 0) + (lengths[section] || 0) * part) / all, 0, 1) : lengths.length ? (section + part) / lengths.length : 0;
}
export function placeOf(lengths, share) {
  const all = lengths.reduce((a, b) => a + b, 0), last = lengths.length - 1;
  let rest = within(share, 0, 1) * (all || lengths.length);
  for (let i = 0; i < last; i++) {
    const n = all ? lengths[i] : 1;
    if (rest < n - 1e-6) return { section: i, part: n ? rest / n : 0 };
    rest -= n;
  }
  return { section: Math.max(0, last), part: within(rest / (all ? lengths[last] || 1 : 1), 0, 1) };
}
/** Pages of a printed book, the same at every font size. */
export const pagesOf = (lengths, language) => Math.max(1, Math.ceil(lengths.reduce((a, b) => a + b, 0) / (/^(ja|zh)/i.test(language || "") ? 600 : 1800)));
export const pageAt = (share, pages) => within(Math.floor(share * pages + 1e-6) + 1, 1, pages);
/** The text area of one page in a window: whole lines only, a measure that reads well, and two pages where there is room. */
export function textBox(width, height, { size, line, margin, vertical = false, dense = false, spread = "auto" }) {
  const pitch = Math.round(size * (dense ? Math.max(line + 0.25, 1.7) : line)), m = within(Math.round(margin), 0, 2);
  const side = width < 600 ? [16, 24, 34][m] : [32, 56, 84][m], top = HEAD + (height < 600 ? 4 : 18), room = height - top - FOOT - (height < 600 ? 2 : 12);
  const gap = Math.max(48, Math.round(size * 3.4)), half = (width - 2 * side - gap) / 2, one = width - 2 * side;
  const two = spread === "zwei" ? half >= 8 * size : spread !== "eins" && width >= 960 && width > height * 1.15 && half >= 19 * size;
  const free = two ? half : one;
  let w, tall;
  if (vertical) {
    tall = Math.floor(Math.min(room, 44 * size) / size) * size;
    w = Math.max(1, Math.floor(Math.min(free, (two ? [21, 18, 14] : [30, 24, 18])[m] * pitch) / pitch)) * pitch;
  } else {
    tall = Math.max(1, Math.floor(room / pitch)) * pitch;
    w = Math.floor(Math.min(free, size * (dense ? [44, 38, 30] : [39, 33, 27])[m]));
    if (dense) w = Math.floor(w / size) * size;
  }
  return { per: two ? 2 : 1, width: w, height: tall, gap, pitch, top: top + Math.max(0, Math.floor((room - tall) / 2)) };
}
/** Size of the pictures side by side. All get the same height. ratios are height / width. */
export function pictureBox(ratios, width, height, { fit = "ganz", zoom = 1 } = {}) {
  const share = ratios.reduce((a, r) => a + 1 / r, 0); // their width at height 1
  const tall = (fit === "breite" ? Math.min(width, 1100 * ratios.length) / share : Math.min(height, width / share)) * zoom;
  return ratios.map((r) => ({ width: Math.round(tall / r), height: Math.round(tall) }));
}

const line = (d) => svg("svg", { class: "icon", viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d }));
const PATHS = {
  ltr: "M4 5.5h16M4 10h16M4 16.5h15M15.5 13l3.5 3.5-3.5 3.5", rtl: "M4 5.5h16M4 10h16M20 16.5H5M8.5 13L5 16.5 8.5 20",
  vertical: "M19 4v16M14 4v16M7 4v15M3.5 15.5L7 19l3.5-3.5", toc: "M8.5 6H20M8.5 12H20M8.5 18H20M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  type: "M3 18.5l5-13 5 13M4.7 14.3h6.6M21 11v7.5M21 14.8a3.2 3.7 0 1 0 0 .1",
};
const WAYS = () => [["ltr", tr("Links nach rechts")], ["rtl", tr("Rechts nach links")], ["vertical", tr("Senkrecht")]];

/** keep(place) stores where the learner is, setLook(look) how all books look, full() switches full screen, close() leaves the book. */
export function leser(book, { place = {}, look = {}, keep, setLook, full, close } = {}) {
  const pictures = book.kind === "pages", dense = DENSE.test(book.language || ""), count = book.count;
  look = { ...LOOK, ...look };
  look.size = within(Number(look.size) || LOOK.size, ...SIZE);
  look.line = within(Number(look.line) || LOOK.line, ...LINE);
  if (![0, 1, 2].includes(look.margin)) look.margin = 1;
  const own = { direction: place.direction, vertical: place.vertical, spread: place.spread || "auto", shift: !!place.shift, fit: place.fit === "breite" ? "breite" : "ganz" };
  const vertical = () => !pictures && (own.vertical ?? !!book.vertical);
  const rtl = () => vertical() || (own.direction || book.direction) === "rtl";
  const rolls = () => look.flow === "scrollen";
  const gone = new AbortController(), { signal } = gone;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let seen = false, saveTimer = null, ready = false, ticket = 0; // ticket: only the newest step may still change the page
  let trail = [], stayed = 0; // places the learner jumped away from, forgotten after a few pages at the new one

  // ---- Bars ----
  const stage = h("div", { class: "buehne", tabindex: 0, role: "region", "aria-label": book.title || tr("Buch") });
  const chapter = h("span", { class: "soft" }), label = h("span", { class: "num zahl", role: "status" }), folio = h("div", { class: "folio num", "aria-hidden": "true" });
  const slider = h("input", { type: "range", min: 1, step: 1, "aria-label": tr("Stelle im Buch"), oninput: () => sliding(), onchange: () => { mark(); toPage(Number(slider.value)); },
    onkeydown: (e) => { if (!/^Arrow/.test(e.key)) return; e.preventDefault(); const step = keyStep(e.key, { rtl: rtl() }); turn(step === "down" ? -1 : step === "up" ? 1 : step); } }); // a step of the slider could end inside the same pair of pages
  const leftBtn = iconBtn("left", "", () => turn(rtl() ? 1 : -1)), rightBtn = iconBtn("right", "", () => turn(rtl() ? -1 : 1));
  const backBtn = h("button", { type: "button", class: "quiet zurueck", hidden: true, onclick: () => goBack() });
  const wayBtn = btn("", null, "quiet richtung"), tocBtn = btn(line(PATHS.toc), null, "quiet round", { "aria-label": tr("Inhalt"), title: tr("Inhalt") });
  const setBtn = btn(line(PATHS.type), null, "quiet round", { "aria-label": tr("Darstellung"), title: tr("Darstellung") });
  const top = h("div", { class: "kopf", role: "toolbar", "aria-label": tr("Buch") }, close && iconBtn("left", tr("Zurück"), () => close()),
    h("div", { class: "titel" }, h("b", null, book.title || tr("Buch")), chapter), book.toc?.length ? tocBtn : null, wayBtn, setBtn, full && iconBtn("full", tr("Vollbild"), () => full()));
  const foot = h("div", { class: "fuss", role: "group", "aria-label": tr("Stelle im Buch") }, leftBtn, slider, rightBtn, backBtn, label);
  const el = h("div", { id: "leser", class: "bars", "data-kind": pictures ? "bild" : "text" }, stage, folio, top, foot);
  for (const bar of [top, foot]) bar.addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); }); // focus stays on the page

  const bars = (on) => el.classList.toggle("bars", on);
  /** A small sheet under its button. The browser closes it on Escape or a click elsewhere and gives the focus back to the button. */
  function sheet(button, name, cls, fill) {
    const box = h("div", { class: `menu ${cls}`, popover: "auto", role: "dialog", "aria-label": name });
    button.popoverTargetElement = box;
    button.setAttribute("aria-haspopup", "dialog");
    box.fill = () => box.replaceChildren(...fill(box).filter(Boolean));
    box.addEventListener("beforetoggle", (e) => { if (e.newState === "open") box.fill(); });
    box.addEventListener("toggle", (e) => {
      if (e.newState !== "open") return;
      const at = button.getBoundingClientRect();
      box.style.top = `${Math.round(at.bottom + 8)}px`;
      box.style.left = `${Math.round(within(at.right - box.offsetWidth, 8, Math.max(8, innerWidth - box.offsetWidth - 8)))}px`;
      box.style.maxHeight = `${Math.round(innerHeight - at.bottom - 20)}px`;
      const here = box.querySelector("[aria-current=true], [aria-checked=true]");
      here?.scrollIntoView({ block: "center" });
      (here || box.querySelector("button"))?.focus({ preventScroll: true });
    });
    el.append(box);
    return box;
  }
  const anySheet = () => el.querySelector(":popover-open");
  const tocSheet = sheet(tocBtn, tr("Inhalt"), "inhalt", (box) => {
    const now = hereInToc();
    return book.toc.map((t) => btn(t.title || "…", () => { box.hidePopover(); mark(); stage.focus({ preventScroll: true }); if (pictures) toPage(t.page + 1); else openText({ section: t.section, anchor: t.anchor }); },
      `stufe${within(t.level || 0, 0, 3)}`, { "aria-current": t === now && "true" }));
  });
  const waySheet = sheet(wayBtn, tr("Leserichtung"), "richtungen", (box) => WAYS().slice(0, pictures ? 2 : 3).map(([key, name]) =>
    btn([line(PATHS[key]), h("span", null, name), key === way() && icon("check")], () => { box.hidePopover(); setWay(key); }, "", { role: "radio", "aria-checked": String(key === way()) })));
  waySheet.setAttribute("role", "radiogroup");
  const setSheet = sheet(setBtn, tr("Darstellung"), "darstellung", settings);
  const way = () => (vertical() ? "vertical" : rtl() ? "rtl" : "ltr");
  function setWay(key) {
    own.vertical = pictures ? undefined : key === "vertical";
    own.direction = key === "ltr" ? "ltr" : "rtl";
    relayout();
  }
  function settings(box) {
    const again = (act) => () => { // the row is rebuilt: the focus stays on the same button
      const i = [...box.querySelectorAll("button")].indexOf(document.activeElement);
      act();
      box.fill();
      const all = [...box.querySelectorAll("button")], to = all[i]?.disabled ? all[i + 1] || all[i - 1] : all[i];
      to?.focus();
    };
    const change = (more) => again(() => { Object.assign(look, more); setLook?.({ ...look }); relayout(); });
    const mine = (more) => again(() => { Object.assign(own, more); relayout(); });
    const row = (name, control) => h("div", { class: "zeile" }, h("span", null, name), control);
    const steps = (name, less, more, value) => row(name, h("div", { class: "stufen", role: "group", "aria-label": name }, less, h("span", { class: "num" }, value), more));
    const step = (sign, name, act, off) => btn(icon(sign), again(act), "quiet round", { "aria-label": name, title: name, disabled: off });
    const choose = (name, list, now, pick) => row(name, h("div", { class: "segment", role: "group", "aria-label": name }, list.map(([key, text, cls]) => btn(text, pick(key), cls || "", { "aria-pressed": String(key === now) }))));
    const setTo = (key, by, [lo, hi]) => () => { look[key] = within(Math.round((look[key] + by) * 100) / 100, lo, hi); setLook?.({ ...look }); relayout(); };
    return [
      pictures && steps(tr("Zoom"), step("minus", tr("Kleiner"), () => zoomTo(zoom / 1.25), zoom <= least()), step("plus", tr("Größer"), () => zoomTo(zoom * 1.25), zoom >= ZOOM[1]), `${Math.round(zoom * 100)} %`),
      pictures && !rolls() && choose(tr("Einpassen"), [["ganz", tr("Ganze Seite")], ["breite", tr("Breite")]], own.fit, (fit) => mine({ fit })),
      !pictures && steps(tr("Schriftgröße"), step("minus", tr("Kleinere Schrift"), setTo("size", -1, SIZE), look.size <= SIZE[0]), step("plus", tr("Größere Schrift"), setTo("size", 1, SIZE), look.size >= SIZE[1]), look.size),
      !pictures && steps(tr("Zeilenabstand"), step("minus", tr("Engere Zeilen"), setTo("line", -0.1, LINE), look.line <= LINE[0]), step("plus", tr("Weitere Zeilen"), setTo("line", 0.1, LINE), look.line >= LINE[1]), look.line.toLocaleString(document.documentElement.lang || undefined, { minimumFractionDigits: 1 })),
      !pictures && choose(tr("Schriftart"), [["serif", "Serif", "serif"], ["sans", "Sans"]], look.font, (font) => change({ font })),
      !pictures && choose(tr("Rand"), [[0, tr("Schmal")], [1, tr("Mittel")], [2, tr("Breit")]], look.margin, (margin) => change({ margin })),
      row(tr("Papier"), h("div", { class: "papiere", role: "group", "aria-label": tr("Papier") }, [["app", tr("Wie die App")], ["weiss", tr("Weiß")], ["sepia", tr("Sepia")], ["nacht", tr("Nacht")]].map(([key, name]) =>
        btn("Aa", change({ paper: key }), "papier", { "data-paper": key, "aria-label": name, title: name, "aria-pressed": String(key === look.paper) })))),
      choose(tr("Bewegung"), [["seiten", tr("Blättern")], ["scrollen", tr("Scrollen")]], look.flow, (flow) => change({ flow })),
      !rolls() && choose(tr("Seiten nebeneinander"), [["auto", tr("Auto")], ["eins", "1"], ["zwei", "2"]], own.spread, (spread) => mine({ spread })),
      pictures && !rolls() && two() && row(tr("Paare um eine Seite verschieben"), h("input", { type: "checkbox", checked: own.shift, "aria-label": tr("Paare um eine Seite verschieben"), onchange: (e) => { own.shift = e.target.checked; relayout(); } })),
    ];
  }

  // ---- Place ----
  /** Where the learner is: {share, page, pages, last page on screen, and for text section and part}. */
  const now = () => (pictures ? pictureNow() : textNow());
  function save() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!ready) return;
    const { share, page, pages, section, part } = now();
    keep?.({ at: round(share), page, pages, section, part, direction: own.direction, vertical: own.vertical, spread: own.spread, shift: own.shift, fit: pictures ? own.fit : undefined });
  }
  function changed() {
    saveTimer ??= setTimeout(save, 2000);
    show();
  }
  function hereInToc() {
    const at = pictures && now().last - 1, end = !pictures && marks.size ? Math.max(spot, screenEnd()) : 0;
    return (book.toc || []).findLast((t) => (pictures ? t.page <= at : t.section < section || (t.section === section && (marks.get(t) || 0) <= end))) || null;
  }
  const wording = (page, last, pages) => (last > page ? tr("Seite {a} bis {b} von {n}", { a: page, b: last, n: pages }) : tr("Seite {a} von {b}", { a: page, b: pages }));
  function show() {
    const { first, last, pages, page } = now(), flip = rtl(), text = wording(first ?? page, last ?? page, pages);
    if (label.textContent !== text) label.textContent = text;
    folio.textContent = first ?? page;
    slider.max = pages;
    slider.value = page;
    slider.disabled = pages < 2;
    slider.dir = flip ? "rtl" : "ltr";
    slider.style.setProperty("--voll", `${pages > 1 ? ((page - 1) / (pages - 1)) * 100 : 100}%`);
    slider.setAttribute("aria-valuetext", text);
    for (const [button, forward] of [[leftBtn, flip], [rightBtn, !flip]]) { const name = forward ? tr("Nächste Seite") : tr("Vorherige Seite"); button.title = name; button.setAttribute("aria-label", name); }
    chapter.textContent = hereInToc()?.title || book.author || "";
    if (wayBtn.dataset.way !== way()) {
      wayBtn.dataset.way = way();
      const name = WAYS().find(([key]) => key === way())[1];
      wayBtn.replaceChildren(line(PATHS[way()]), h("span", null, name));
      wayBtn.title = tr("Leserichtung");
      wayBtn.setAttribute("aria-label", `${tr("Leserichtung")}: ${name}`);
    }
    backBtn.hidden = !trail.length;
    if (trail.length) backBtn.replaceChildren(icon("undo"), tr("Zu Seite {n}", { n: trail.at(-1).page }));
  }
  function sliding() {
    const page = Number(slider.value), pages = Number(slider.max), text = wording(page, page, pages);
    label.textContent = text;
    slider.setAttribute("aria-valuetext", text);
    slider.style.setProperty("--voll", `${((page - 1) / Math.max(1, pages - 1)) * 100}%`);
  }
  function mark() {
    if (!ready) return;
    const { page } = now();
    stayed = 0;
    trail = [...trail, pictures ? { page, at: page } : { page, section, k: spot }].slice(-20);
  }
  function goBack() {
    const to = trail.pop();
    if (!to) return;
    if (document.activeElement === backBtn) stage.focus({ preventScroll: true });
    if (pictures) toPage(to.at); else openText({ section: to.section, k: to.k });
  }
  function toPage(page) {
    if (pictures) showPictures(within(page, 1, count) - 1);
    else { const p = placeOf(lengths, (page - 1) / pages); openText({ section: p.section, part: p.part }); }
  }
  function relayout() {
    el.dataset.paper = ["weiss", "sepia", "nacht"].includes(look.paper) ? look.paper : "app";
    el.classList.toggle("rollt", rolls());
    el.classList.toggle("senkrecht", vertical());
    if (!ready) return;
    if (pictures) layoutPictures(true); else layoutText();
    changed();
  }
  /** The new page comes from the side it lies on, a few pixels only. */
  function slide(what, way) {
    if (calm.matches || !way || !what?.animate) return;
    what.animate([{ transform: `translateX(${way * (rtl() ? -1 : 1) * 14}px)`, opacity: 0.35 }, { transform: "none", opacity: 1 }], { duration: 150, easing: "cubic-bezier(.2, .8, .3, 1)" });
  }
  function turn(way) {
    if (trail.length && ++stayed > 12) trail = [];
    if (pictures) turnPictures(way); else turnText(way);
  }
  /** Down and up: first through a page that is larger than the window, then on. */
  function creep(way) {
    const room = stage.scrollHeight - stage.clientHeight, y = stage.scrollTop;
    if (!rolls() && pictures && (way > 0 ? y < room - 2 : y > 2)) stage.scrollBy({ top: way * stage.clientHeight * 0.85, behavior: calm.matches ? "auto" : "smooth" });
    else turn(way);
  }

  // ---- Text ----
  const lengths = pictures ? [] : Array.from({ length: count }, (_, i) => book.length(i) || 0), pages = pictures ? count : pagesOf(lengths, book.language);
  const next = new Map(); // sections built ahead
  let section = 0, spot = 0, view = 0, views = 1, columns = 1, box = null; // spot: the character at the top of the page, it survives every change of size
  let marks = new Map(); // chapters that begin inside this section -> character
  let flow = null, copy = null, atoms = [], total = 0, owed = 0, loading = false;
  const windows = [h("div", { class: "fenster" }), h("div", { class: "fenster" })];

  function read(root) { // everything that takes up room, counted in characters. A picture counts as one.
    atoms = [];
    total = 0;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, (n) => (n.nodeType === 3 ? (n.data.trim() && !n.parentNode.closest("svg") ? 1 : 3) : /^R[TP]$/.test(n.tagName) ? 2 : /^(IMG|HR|svg)$/.test(n.tagName) ? 1 : 3));
    while (walk.nextNode()) { const node = walk.currentNode, size = node.nodeType === 3 ? node.data.length : 1; atoms.push({ node, start: total, size }); total += size; }
  }
  const range = document.createRange();
  function rectOf(atom, i) {
    if (atom.node.nodeType !== 3) { const r = atom.node.getBoundingClientRect(); return r.width || r.height ? r : null; }
    range.setStart(atom.node, i);
    range.setEnd(atom.node, i + 1);
    const r = range.getClientRects()[0];
    return r && (r.width || r.height) ? r : null;
  }
  /** The place on screen of character k, or of the next one that is drawn at all. */
  function rectAt(k) {
    let lo = 0, hi = atoms.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (atoms[mid].start <= k) lo = mid; else hi = mid - 1; }
    for (let a = lo; a < atoms.length; a++) for (let i = a === lo ? within(k - atoms[a].start, 0, atoms[a].size - 1) : 0; i < atoms[a].size; i++) { const r = rectOf(atoms[a], i); if (r) return r; }
    return null;
  }
  function lastRect() {
    for (let a = atoms.length - 1; a >= 0; a--) for (let i = atoms[a].size - 1; i >= 0; i--) { const r = rectOf(atoms[a], i); if (r) return r; }
    return null;
  }
  /** First character for which test(rect) holds. The text runs in one direction, so half of it can be ruled out each time. */
  function firstAt(test) {
    let lo = 0, hi = total;
    while (lo < hi) { const mid = (lo + hi) >> 1, r = rectAt(mid); if (!r || test(r)) hi = mid; else lo = mid + 1; }
    return Math.min(lo, Math.max(0, total - 1));
  }
  function atomOf(anchor) { // character at which an anchor stands, 0 if there is none
    const to = anchor && flow && [...flow.querySelectorAll("[id], [name], [data-id]")].find((n) => n.id === anchor || n.dataset.id === anchor || n.getAttribute("name") === anchor);
    return to ? atoms.find((a) => a.node === to || to.compareDocumentPosition(a.node) & Node.DOCUMENT_POSITION_FOLLOWING)?.start ?? Math.max(0, total - 1) : 0;
  }
  /** Columns of the flow go on to the right, to the left, or for vertical text downwards. */
  function columnOf(r) {
    const o = flow.getBoundingClientRect();
    const [x, step] = vertical() ? [r.top - o.top, box.height] : rtl() ? [o.right - r.right, box.width] : [r.left - o.left, box.width];
    return Math.max(0, Math.floor((x + box.gap / 2) / (step + box.gap)));
  }
  const screenEnd = () => (rolls() || !flow || view >= views - 1 ? total : firstAt((r) => columnOf(r) >= (view + 1) * box.per) - 1);

  function place2(v) { // moves the flow so that screen v shows
    view = within(v, 0, views - 1);
    [flow, copy].forEach((f, i) => {
      if (!f) return;
      const n = view * box.per + i, d = n * ((vertical() ? box.height : box.width) + box.gap);
      f.style.transform = vertical() ? `translateY(${-d}px)` : `translateX(${rtl() ? d : -d}px)`;
    });
  }
  function layoutText(end = false) {
    if (!flow || !stage.clientWidth || !stage.clientHeight) return;
    const paged = !rolls(), up = vertical(), lone = atoms.length === 1 && (atoms[0].node.nodeType !== 3 || !!flow.querySelector(".fehlt")); // a cover stands in the middle
    box = textBox(stage.clientWidth, stage.clientHeight, { ...look, vertical: up, dense, spread: paged && !lone ? own.spread : "eins" });
    for (const [k, v] of Object.entries({ "--w": box.width, "--h": box.height, "--gap": box.gap, "--size": look.size, "--pitch": box.pitch, "--top": box.top })) stage.style.setProperty(k, `${v}px`);
    el.dataset.font = look.font === "sans" ? "sans" : "serif";
    const twice = paged && up && box.per === 2; // columns of vertical text lie below each other: the left page needs a window of its own
    windows[0].classList.toggle("doppelt", paged && !up && box.per === 2);
    if (twice && !copy) {
      copy = flow.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      for (const a of copy.querySelectorAll("a")) a.tabIndex = -1;
      windows[1].replaceChildren(copy);
    }
    if (!twice) { copy = null; windows[1].replaceChildren(); }
    windows[1].hidden = !twice;
    for (const f of [flow, copy]) if (f) { f.dir = !up && rtl() && paged ? "rtl" : "ltr"; f.firstChild.dir = RIGHT.test(book.language || "") ? "rtl" : "ltr"; }
    if (paged) {
      stage.scrollTo(0, 0);
      const tail = lastRect();
      columns = tail ? columnOf(tail) + 1 : 1;
      views = Math.ceil(columns / box.per);
      const r = end ? null : rectAt(spot);
      place2(end ? views - 1 : r ? Math.floor(columnOf(r) / box.per) : 0);
      if (end) spot = topSpot();
    } else {
      flow.style.transform = "";
      views = 1;
      view = 0;
      if (end) { stage.scrollTo(up ? -stage.scrollWidth : 0, up ? 0 : stage.scrollHeight); spot = rolledSpot(); }
      else {
        stage.scrollTo(0, 0);
        const r = spot && rectAt(spot), o = stage.getBoundingClientRect();
        if (r) stage.scrollTo(up ? r.right - o.right + 40 : 0, up ? 0 : r.top - o.top - HEAD - 12);
      }
      rolled = [stage.scrollLeft, stage.scrollTop];
    }
  }
  let rolled = [0, 0];
  function rolledSpot() {
    const o = stage.getBoundingClientRect();
    return firstAt(vertical() ? (r) => r.left < o.right - 8 : (r) => r.bottom > o.top + HEAD);
  }
  const topSpot = () => (view === 0 ? 0 : firstAt((r) => columnOf(r) >= view * box.per));
  function textNow() {
    const part = total ? spot / total : 0, done = section === count - 1 && (rolls() ? (vertical() ? stage.clientWidth - stage.scrollLeft >= stage.scrollWidth - 2 : stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 2) : view >= views - 1);
    const share = done ? 1 : shareOf(lengths, section, part);
    return { share, page: pageAt(share, pages), pages, section, part: round(part) };
  }
  function build(i) { // a section that cannot be read says so and does not stop the book
    if (i < 0 || i >= count) return null;
    if (!next.has(i)) next.set(i, Promise.resolve().then(() => book.section(i)).then((s) => s.el, (error) => {
      console.error(error);
      return h("div", { class: "fehlt" }, h("p", null, tr("Diese Seite lässt sich nicht anzeigen.")));
    }));
    return next.get(i);
  }
  /** to: {section} with one of k (character), part (0..1), anchor, end. */
  async function openText(to, way = 0) {
    const mine = ++ticket, target = within(to.section, 0, count - 1);
    if (target !== section || !flow) {
      loading = true;
      const slow = setTimeout(() => el.classList.add("laedt"), 250);
      const root = await build(target);
      next.delete(target);
      const fresh = h("div", { class: "fluss neu", lang: book.language || null }, root);
      if (mine === ticket && !signal.aborted) {
        typeset(root);
        windows[0].append(fresh);
        await Promise.race([Promise.all([...root.querySelectorAll("img")].map((img) => img.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]);
      }
      clearTimeout(slow);
      if (mine !== ticket || signal.aborted) { fresh.remove(); return; }
      el.classList.remove("laedt");
      loading = false;
      flow?.remove();
      copy = null;
      flow = fresh;
      flow.classList.remove("neu");
      section = target;
      read(flow);
      marks = new Map((book.toc || []).filter((t) => t.section === section && t.anchor).map((t) => [t, atomOf(t.anchor)]));
      for (const img of root.querySelectorAll("img")) if (!img.complete) img.addEventListener("load", () => { if (flow === fresh) layoutText(); }, { once: true }); // came too late, but it needs its room
    }
    spot = within(to.k ?? (to.anchor ? atomOf(to.anchor) : Math.floor((to.part || 0) * total)), 0, Math.max(0, total - 1));
    ready = true;
    layoutText(!!to.end);
    slide(windows[0], way);
    if (copy) slide(windows[1], way);
    changed();
    build(section + 1);
    if (section) build(section - 1);
    for (const i of next.keys()) if (Math.abs(i - section) > 1) next.delete(i);
    if (owed) { const step = Math.sign(owed); owed -= step; turnText(step); }
  }
  function turnText(way) {
    if (loading) { owed = within(owed + way, -9, 9); return; } // quick fingers are not forgotten
    if (!flow) return;
    if (rolls()) {
      const up = vertical(), room = up ? stage.scrollWidth - stage.clientWidth : stage.scrollHeight - stage.clientHeight, at = up ? -stage.scrollLeft : stage.scrollTop;
      if (way > 0 ? at < room - 2 : at > 2) { const d = way * (up ? stage.clientWidth : stage.clientHeight - HEAD - FOOT) * 0.9; stage.scrollBy({ [up ? "left" : "top"]: up ? -d : d, behavior: calm.matches ? "auto" : "smooth" }); return; }
    } else if (view + way >= 0 && view + way < views) {
      ticket++;
      place2(view + way);
      spot = topSpot();
      slide(windows[0], way);
      if (copy) slide(windows[1], way);
      changed();
      return;
    }
    if (section + way < 0 || section + way >= count) { bars(true); return; }
    openText({ section: section + way, end: way < 0 }, way);
  }
  /** What good typesetting needs to know about a section. */
  function typeset(root) {
    root.classList.add("satz");
    const first = [...root.querySelectorAll("h1, h2, h3")].find((x) => !x.closest("table, blockquote"));
    if (first) { const before = document.createRange(); before.setStart(root, 0); before.setEndBefore(first); if (before.toString().trim().length < 40 && !before.cloneContents().querySelector("img")) first.classList.add("anfang"); }
    if (dense) { // many Japanese books already begin a paragraph with a wide space
      const paragraphs = [...root.querySelectorAll("p")].filter((p) => p.textContent.trim());
      root.classList.toggle("einzug", !paragraphs.some((p) => p.textContent.startsWith("\u3000")));
      for (const p of paragraphs) if (/^[\s\u3000]*[「『（〈《【]/.test(p.textContent)) p.classList.add("rede");
    }
    for (const p of root.querySelectorAll("[data-indent]")) p.style.paddingInlineStart = `${within(Number(p.dataset.indent) || 0, 0, 20)}em`;
    for (const p of root.querySelectorAll("p, div, figure")) if (p.childElementCount === 1 && /^(IMG|svg)$/.test(p.firstElementChild.tagName) && !p.firstElementChild.matches("[data-gaiji]") && !p.textContent.trim()) p.classList.add("tafel");
    root.classList.toggle("block", dense || hyphenates(book.language));
  }

  // ---- Pictures ----
  const pics = new Map(), shapes = new Map(); // page -> its picture; page -> height / width
  let shown = [0], sheetEl = null, zoom = 1, groups = [], frames = new Map(), pos = 0, starts = [], slots = [], near = new Set(), lastTurn = 0, turnTimer = null, groupKey = "";
  const least = () => (rolls() ? 0.4 : ZOOM[0]);
  const two = () => !rolls() && (own.spread === "zwei" || (own.spread === "auto" && stage.clientWidth >= 700 && stage.clientWidth > stage.clientHeight * 1.15));
  function ratioOf(i) {
    if (!shapes.has(i)) { const s = book.size?.(i); if (s?.width && s?.height) shapes.set(i, s.height / s.width); }
    return shapes.get(i);
  }
  const guess = (i) => ratioOf(i) ?? ratioOf(shown[0]) ?? [...shapes.values()].find((r) => r > 1) ?? 1.42;
  function regroup() {
    const wide = Array.from({ length: count }, (_, i) => (ratioOf(i) ?? 2) < 1), key = `${two()} ${own.shift} ${rtl()} ${wide.map(Number).join("")}`, sides = { [rtl() ? "right" : "left"]: "first", [rtl() ? "left" : "right"]: "second", center: "alone" };
    if (key !== groupKey) { groupKey = key; groups = spreads(count, { two: two(), shift: own.shift, wide: (i) => wide[i], side: (i) => sides[book.spread?.(i)] }); }
  }
  function pictureNow() {
    if (rolls()) { const last = stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 2 ? count : Math.floor(pos) + 1; return { share: count ? last / count : 0, page: last, last, pages: count }; }
    const first = shown[0] + 1, last = shown.at(-1) + 1;
    return { share: count ? last / count : 0, page: last === count ? count : first, first, last, pages: count };
  }
  const dots = (i) => within(Math.ceil(((frames.get(i)?.offsetWidth || stage.clientWidth) * devicePixelRatio) / 200) * 200, ...DOTS);
  /** Asks for the picture of a page. The answer goes into its frame if that is still there. */
  function fetchPicture(i) {
    const width = dots(i), old = pics.get(i);
    if (old && !old.bad && (old.width >= width * 0.9 || old.job)) return old.job;
    const p = { width, el: old?.el, job: null, bad: false };
    pics.set(i, p);
    return p.job = Promise.resolve().then(() => book.page(i, { width })).then((got) => {
      p.job = null;
      if (signal.aborted || pics.get(i) !== p) { if (!pics.has(i)) book.free?.(i); return; } // turned on long ago
      if ((got.el.naturalWidth || got.el.width) < width * 0.9) p.width = Infinity; // there is no sharper one
      p.el = got.el;
      if (got.width && got.height && Math.abs((ratioOf(i) ?? 0) - got.height / got.width) > 0.002) { shapes.set(i, got.height / got.width); if (frames.has(i)) layoutPictures(); }
      put(i);
    }, (error) => {
      p.job = null;
      if (signal.aborted || pics.get(i) !== p) return;
      if (error?.name === "AbortError") { pics.delete(i); return; } // let go in between
      console.error(error);
      p.bad = true;
      put(i);
    });
  }
  function put(i) {
    const frame = frames.get(i), p = pics.get(i);
    if (!frame) return;
    if (p?.bad) frame.replaceChildren(h("div", { class: "kaputt" }, h("p", null, tr("Diese Seite lässt sich nicht anzeigen.")), btn(tr("Noch einmal"), () => { pics.delete(i); put(i); fetchPicture(i); })));
    else if (p?.el) { if (frame.firstChild !== p.el) { p.el.draggable = false; p.el.setAttribute("aria-hidden", "true"); if ("alt" in p.el) p.el.alt = ""; frame.replaceChildren(p.el); } }
    else frame.replaceChildren(h("span", { class: "num" }, i + 1));
  }
  const frameOf = (i) => { const f = h("div", { class: "bild", role: "img", "aria-label": tr("Seite {a} von {b}", { a: i + 1, b: count }), "data-page": i }); frames.set(i, f); put(i); return f; };
  function free(i) {
    const p = pics.get(i);
    pics.delete(i);
    if (p && !p.job) book.free?.(i); // otherwise as soon as it is there
  }
  function showPictures(page, way = 0, group = null) {
    if (rolls()) { pos = page; ready = true; layoutPictures(); changed(); return; }
    regroup();
    shown = group || groups.find((g) => g.includes(page)) || [0];
    ready = true;
    const mine = ++ticket;
    frames = new Map();
    sheetEl = h("div", { class: "bogen" }, shown.map(frameOf));
    stage.replaceChildren(sheetEl);
    layoutPictures();
    const room = stage.scrollHeight - stage.clientHeight;
    stage.scrollTo(rtl() === way >= 0 ? stage.scrollWidth : 0, way < 0 ? room : 0); // begin where the eye begins
    slide(sheetEl, way);
    changed();
    const hasty = performance.now() - lastTurn < 160; // leafing through: only the page where it stops is fetched
    lastTurn = performance.now();
    clearTimeout(turnTimer);
    turnTimer = setTimeout(() => load(mine), hasty ? 170 : 0);
  }
  async function load(mine) {
    await Promise.all(shown.map(fetchPicture));
    const ahead = [], out = (w, n) => { for (let g = shown; n-- && (g = neighbour(groups, g, w));) ahead.push(...g); };
    out(1, 2);
    out(-1, 1);
    for (const i of [...pics.keys()]) if (!ahead.includes(i) && (i < shown[0] - 6 || i > shown.at(-1) + 8) && mine === ticket) free(i);
    for (const i of ahead) { if (mine !== ticket || signal.aborted) return; await fetchPicture(i); }
  }
  function turnPictures(way) {
    if (rolls()) {
      const room = stage.scrollHeight - stage.clientHeight;
      if (way > 0 ? stage.scrollTop < room - 1 : stage.scrollTop > 0) stage.scrollBy({ top: way * stage.clientHeight * 0.88, behavior: calm.matches ? "auto" : "smooth" });
      else bars(true);
      return;
    }
    regroup();
    const group = neighbour(groups, shown, way);
    if (group) showPictures(group[0], way, group); else bars(true);
  }
  /** fresh: something was set, so the pairs may be different ones. */
  function layoutPictures(fresh = false) {
    if (!stage.clientWidth || !stage.clientHeight || !count) return;
    if (rolls()) { layoutRoll(); return; }
    if (sheetEl?.classList.contains("rolle") || !sheetEl) { near.clear(); watch.disconnect(); if (sheetEl) { showPictures(Math.floor(pos)); return; } }
    if (fresh || two() !== paired) {
      paired = two();
      regroup();
      const group = groups.find((g) => g.includes(shown[0])) || [0];
      if (group.join() !== shown.join()) { showPictures(group[0]); return; }
    }
    if (!sheetEl) return;
    sheetEl.classList.toggle("rechts", rtl());
    const sizes = pictureBox(shown.map(guess), stage.clientWidth, stage.clientHeight, { fit: own.fit, zoom });
    shown.forEach((i, n) => { const f = frames.get(i); if (!f) return; f.style.width = `${sizes[n].width}px`; f.style.height = `${sizes[n].height}px`; });
    const more = stage.scrollHeight > stage.clientHeight + 1 || stage.scrollWidth > stage.clientWidth + 1;
    el.classList.toggle("gross", more);
    clearTimeout(sharpTimer);
    sharpTimer = setTimeout(() => shown.forEach(fetchPicture), 200);
  }
  let paired = null, sharpTimer = null;
  function layoutRoll() {
    if (!sheetEl?.classList.contains("rolle")) {
      if (sheetEl) pos = shown[0];
      ticket++;
      frames = new Map();
      sheetEl = h("div", { class: "rolle" }, Array.from({ length: count }, (_, i) => frameOf(i)));
      stage.replaceChildren(sheetEl);
      for (const f of frames.values()) watch.observe(f);
    }
    el.classList.remove("gross");
    const width = Math.round(Math.min(stage.clientWidth, WIDE) * zoom), middle = (stage.scrollLeft + stage.clientWidth / 2) / Math.max(1, stage.scrollWidth);
    let y = 0;
    sheetEl.style.width = `${width}px`;
    for (let i = 0; i < count; i++) { const tall = Math.round(width * guess(i)); frames.get(i).style.height = `${tall}px`; starts[i] = y; slots[i] = tall; y += tall; }
    const i = Math.min(Math.floor(pos), count - 1);
    stage.scrollTo(middle * stage.scrollWidth - stage.clientWidth / 2, starts[i] + (pos - i) * slots[i]);
    rolled = [stage.scrollLeft, stage.scrollTop];
    clearTimeout(sharpTimer);
    sharpTimer = setTimeout(pull, 150);
  }
  let pulling = false;
  async function pull() { // one after the other, the nearest first
    if (pulling) return;
    pulling = true;
    const tried = new Set();
    for (;;) {
      const i = [...near].filter((n) => !tried.has(n) && !pics.get(n)?.bad).sort((a, b) => Math.abs(a + 0.5 - pos) - Math.abs(b + 0.5 - pos))[0];
      if (i === undefined || signal.aborted) break;
      tried.add(i);
      await fetchPicture(i);
    }
    pulling = false;
  }
  const watch = new IntersectionObserver((entries) => {
    let fresh = false;
    for (const e of entries) {
      const i = Number(e.target.dataset.page);
      if (frames.get(i) !== e.target) continue;
      if (e.isIntersecting) { near.add(i); fresh = true; } else if (near.delete(i)) { free(i); put(i); }
    }
    if (fresh) { clearTimeout(turnTimer); turnTimer = setTimeout(pull, 60); }
  }, { root: stage, rootMargin: "120% 0px" });
  function zoomTo(z, x = stage.clientWidth / 2, y = stage.clientHeight / 2) {
    z = within(Math.abs(z - 1) < 0.03 ? 1 : z, least(), ZOOM[1]);
    if (z === zoom || !sheetEl) return;
    const o = stage.getBoundingClientRect(), was = sheetEl.getBoundingClientRect(), fx = (x + o.left - was.left) / was.width, fy = (y + o.top - was.top) / was.height;
    zoom = z;
    layoutPictures();
    const is = sheetEl.getBoundingClientRect();
    stage.scrollBy(is.left + fx * is.width - x - o.left, is.top + fy * is.height - y - o.top); // the point under the finger stays there
    if (setSheet.matches(":popover-open") && !setSheet.contains(document.activeElement)) setSheet.fill();
  }

  // ---- Hands ----
  function press(what) {
    const grow = { more: 1, less: -1 }[what];
    if (typeof what === "number") turn(what);
    else if (what === "down" || what === "up") creep(what === "down" ? 1 : -1);
    else if (what === "start" || what === "end") { mark(); if (pictures) toPage(what === "end" ? count : 1); else openText(what === "end" ? { section: count - 1, end: true } : { section: 0, k: 0 }); }
    else if (what === "back") goBack();
    else if (what === "bars") bars(!el.classList.contains("bars"));
    else if (pictures) zoomTo(grow ? zoom * 1.25 ** grow : 1);
    else { look.size = grow ? within(look.size + grow, ...SIZE) : LOOK.size; setLook?.({ ...look }); relayout(); }
  }
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || document.querySelector("dialog[open]") || e.target.closest?.("input, textarea, select, [contenteditable], [popover]")) return;
    if ([" ", "Enter"].includes(e.key) && e.target.closest?.("button, a, summary")) return; // that one is meant
    const what = keyStep(e.key, { rtl: rtl(), shift: e.shiftKey });
    if (what === null || !ready || (what === "bars" && !el.contains(e.target)) || (what === "back" && !trail.length)) return;
    if (rolls() && /^Arrow(Up|Down)$/.test(e.key)) { const d = e.key === "ArrowDown" ? 90 : -90; stage.scrollBy(vertical() ? { left: -d } : { top: d }); } else press(what);
    e.preventDefault();
  }, { signal });
  el.addEventListener("focusin", (e) => {
    if (e.target.closest(".kopf, .fuss")) bars(true);
    const link = e.target.closest(".fluss a"), r = link && !rolls() && flow?.contains(link) && link.getClientRects()[0]; // Tab went to a link on another page
    if (r) { const v = Math.floor(columnOf(r) / box.per); if (v !== view) { place2(v); spot = topSpot(); changed(); } }
  });

  let down = null, pinch = null;
  stage.addEventListener("pointerdown", (e) => {
    down = { x: e.clientX, y: e.clientY, left: stage.scrollLeft, top: stage.scrollTop, moved: false, busy: !!anySheet() || !getSelection().isCollapsed };
    if (pictures && e.pointerType === "mouse" && e.button === 0 && el.classList.contains("gross")) { down.drag = true; stage.setPointerCapture(e.pointerId); }
  });
  stage.addEventListener("pointermove", (e) => {
    if (!down || !e.buttons) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 8) down.moved = true;
    if (down.drag && down.moved) { el.classList.add("zieht"); stage.scrollTo(down.left - dx, down.top - dy); }
  });
  for (const name of ["pointerup", "pointercancel"]) stage.addEventListener(name, () => el.classList.remove("zieht"));
  stage.addEventListener("click", (e) => {
    const link = e.target.closest("a"), was = down;
    down = null;
    if (link && stage.contains(link)) { follow(e, link); return; }
    if (e.target.closest("button") || was?.moved || was?.busy || !getSelection().isCollapsed || e.timeStamp - tapped < 600) return;
    tap(e);
  });
  let tapped = -1e4;
  function tap(e) {
    const o = stage.getBoundingClientRect(), step = rolls() ? 0 : tapStep(e.clientX - o.left, o.width, rtl());
    if (step) turn(step); else bars(!el.classList.contains("bars"));
  }
  function follow(e, link) {
    const href = link.dataset.href ?? link.getAttribute("href"), to = book.resolve?.(href, section);
    if (to) { e.preventDefault(); mark(); openText({ section: to.section, anchor: to.anchor }); return; }
    if (!/^(https?|mailto):/i.test(href || "")) { e.preventDefault(); return; }
    link.target = "_blank"; // out of the book, never in place of the app
    link.rel = "noopener noreferrer";
  }
  const span = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  stage.addEventListener("touchstart", (e) => {
    if (e.touches.length === 2) { pinch = { span: span(e.touches), zoom, size: look.size, by: 1 }; if (down) down.moved = true; return; }
    if (e.touches.length === 1) pinch = null;
    if (down) { const room = stage.scrollWidth - stage.clientWidth; down.edges = [stage.scrollLeft <= 1, stage.scrollLeft >= room - 1]; down.t = e.timeStamp; }
  }, { passive: true });
  stage.addEventListener("touchmove", (e) => {
    if (e.touches.length !== 2 || !pinch) return;
    e.preventDefault();
    pinch.by = span(e.touches) / pinch.span;
    const o = stage.getBoundingClientRect();
    if (pictures) zoomTo(pinch.zoom * pinch.by, (e.touches[0].clientX + e.touches[1].clientX) / 2 - o.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - o.top);
  }, { passive: false });
  stage.addEventListener("touchend", (e) => {
    if (pinch) { if (!pictures && !e.touches.length && (pinch.by > 1.12 || pinch.by < 0.89)) { look.size = within(Math.round(pinch.size * pinch.by), ...SIZE); setLook?.({ ...look }); relayout(); } if (!e.touches.length) pinch = null; return; }
    const t = e.changedTouches[0], from = down;
    if (!from?.edges || from.busy || !getSelection().isCollapsed) return;
    const dx = t.clientX - from.x, dy = t.clientY - from.y;
    if (Math.hypot(dx, dy) < 9 && !from.moved && e.timeStamp - from.t < 350 && !e.target.closest("a, button")) { tapped = e.timeStamp; tap(t); return; } // the browser swallows some clicks right after a swipe
    if (rolls() || Math.abs(dx) < 45 || Math.abs(dx) < 1.4 * Math.abs(dy) || !from.edges[dx > 0 ? 0 : 1]) return;
    from.moved = true;
    turn((dx < 0 ? 1 : -1) * (rtl() ? -1 : 1));
  }, { passive: true });
  const wheel = { sum: 0, last: 0, turned: 0, held: false };
  stage.addEventListener("wheel", (e) => {
    const t = e.timeStamp, lull = t - wheel.last > 140, unit = e.deltaMode ? 30 : 1, dy = e.deltaY * unit, dx = e.deltaX * unit;
    wheel.last = t;
    if (e.ctrlKey) {
      e.preventDefault();
      const o = stage.getBoundingClientRect();
      if (pictures) zoomTo(zoom * Math.exp(-within(dy, -120, 120) / 400), e.clientX - o.left, e.clientY - o.top);
      else { if (lull) wheel.sum = 0; wheel.sum += dy; if (Math.abs(wheel.sum) >= 50) { press(wheel.sum < 0 ? "more" : "less"); wheel.sum = 0; } }
      return;
    }
    if (rolls()) { if (vertical() && !dx) { e.preventDefault(); stage.scrollBy({ left: -dy }); } return; }
    const sideways = Math.abs(dx) > Math.abs(dy), d = sideways ? dx : dy, at = sideways ? stage.scrollLeft : stage.scrollTop, room = sideways ? stage.scrollWidth - stage.clientWidth : stage.scrollHeight - stage.clientHeight;
    if (el.classList.contains("gross") && (d > 0 ? at < room - 1 : at > 1)) { wheel.sum = 0; wheel.held = true; return; } // the page itself moves first
    e.preventDefault();
    if (lull) { wheel.sum = 0; wheel.held = false; }
    if (wheel.held) return; // the rest of the same push
    wheel.sum += d;
    const notch = Math.abs(d) >= 100 && Number.isInteger(d); // a mouse wheel: every notch is meant, a touchpad only once per push
    if (Math.abs(wheel.sum) < 50 || t - wheel.turned < 90) return;
    wheel.turned = t;
    wheel.held = !notch;
    turn(Math.sign(wheel.sum) * (sideways && rtl() ? -1 : 1));
    wheel.sum = 0;
  }, { passive: false });
  let rollTick = 0;
  stage.addEventListener("scroll", () => {
    if (!rolls() || !ready || (Math.abs(stage.scrollLeft - rolled[0]) <= 1 && Math.abs(stage.scrollTop - rolled[1]) <= 1)) return; // our own step
    rolled = [stage.scrollLeft, stage.scrollTop];
    cancelAnimationFrame(rollTick);
    rollTick = requestAnimationFrame(() => {
      if (!rolls() || signal.aborted) return;
      if (pictures) {
        const i = Math.max(0, starts.findLastIndex((s) => s <= stage.scrollTop + 0.5));
        pos = i + within((stage.scrollTop - starts[i]) / slots[i], 0, 0.9999);
      } else if (flow) spot = rolledSpot();
      changed();
    });
  }, { passive: true });

  // ---- Coming and going ----
  function leave() {
    if (signal.aborted) return;
    save();
    gone.abort();
    for (const timer of [saveTimer, turnTimer, sharpTimer]) clearTimeout(timer);
    cancelAnimationFrame(rollTick);
    watch.disconnect();
    size.disconnect();
    left.disconnect();
    for (const i of [...pics.keys()]) free(i);
    next.clear(); // the book itself is closed by whoever opened it
  }
  const check = () => {
    if (!el.isConnected) { if (seen) leave(); return; }
    if (!seen) { left.observe(el.parentNode, { childList: true }); seen = true; start(); }
  };
  const left = new MutationObserver(check);
  let was = "";
  const size = new ResizeObserver(() => { // also notices when a box around it is removed
    check();
    const is = `${stage.clientWidth} ${stage.clientHeight}`;
    if (!el.isConnected || !ready || is === was) return;
    was = is;
    if (pictures) layoutPictures(); else layoutText();
    show();
  });
  function start() {
    relayout();
    if (!count) { stage.append(h("p", { class: "leer" }, tr("Dieses Buch ist leer."))); return; }
    if (pictures) { paired = two(); showPictures(within(Math.round(place.page || (place.at || 0) * count) || 1, 1, count) - 1); return; }
    stage.append(...windows);
    const to = Number.isInteger(place.section) && place.section < count ? { section: place.section, part: within(place.part || 0, 0, 1) } : placeOf(lengths, place.at || 0);
    openText(to);
  }
  size.observe(stage);
  queueMicrotask(check);
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); }, { signal });
  window.addEventListener("pagehide", save, { signal });
  el.save = save; // for an app that wants the place before it takes the book away
  return el;
}

/** Whether this browser can hyphenate the language. Straight edges without it tear holes into the lines. */
const known = new Map();
function hyphenates(language) {
  if (!language) return false;
  if (known.has(language)) return known.get(language);
  const test = h("div", { class: "silben", lang: language }, "Donaudampfschifffahrt international communication administración"), plain = h("div", { class: "silben ohne", lang: language }, test.textContent);
  document.body.append(test, plain);
  const yes = test.offsetHeight > plain.offsetHeight;
  test.remove();
  plain.remove();
  known.set(language, yes);
  return yes;
}
