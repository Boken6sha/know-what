// Sheet music and other PDFs: all pages below each other, and the book can scroll by itself while the learner plays.
import { tr } from "./i18n.mjs";
import { h, icon, iconBtn } from "./dom.mjs";

const WIDE = 900, GAP = 14; // page width at 100 %, and the space above every page
const SPEED = [8, 600]; // seconds per page
const ZOOMS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3];
const MOST = 24e6; // pixels in one picture; more only costs memory
const within = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** book is { title, file } or { title, data }. keep(place) stores where the learner is, fail() says the PDF is broken, full() switches full screen. */
export function reader(book, { place = {}, keep, fail, full }) {
  let speed = within(Math.round(place.speed || 60), ...SPEED), zoom = within(place.zoom || 1, ZOOMS[0], ZOOMS.at(-1));
  let pos = Math.max(0, (place.page || 1) - 1 + within(place.part || 0, 0, 0.9999)); // pages above the top edge, 3.5 is the middle of page 4
  let pdf = null, task = null, pages = [], width = 0, starts = [], slots = [];
  let top = 0, playing = false, last = 0, holdUntil = 0; // top: the exact place, scrollTop alone may be rounded
  let seen = false, ended = false, saveTimer, calmTimer, drawTimer, lock = null, drawing = false, running = null;
  const near = new Set(), gone = new AbortController(), { signal } = gone;

  const column = h("div", { class: "pages" }), scroll = h("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": book.title }, column);
  const wait = h("p", { class: "wait soft", role: "status" }, tr("Das Buch wird geöffnet …"));
  const speedText = h("span", { class: "num speed" }), zoomText = h("span", { class: "num" }), of = h("span", { class: "of" });
  const pageField = h("input", { type: "number", class: "num", min: 1, step: 1, "aria-label": tr("Seite"), onblur: () => show(),
    onkeydown: (e) => { if (e.key === "Escape") pageField.blur(); if (e.key !== "Enter") return; const n = Math.round(Number(pageField.value)); if (n) jump(n - 1); pageField.blur(); } });
  const play = iconBtn("play", "", () => run(!playing), "round main");
  const smaller = iconBtn("minus", tr("Kleiner"), () => setZoom(ZOOMS.findLast((z) => z < zoom - 0.001))), larger = iconBtn("plus", tr("Größer"), () => setZoom(ZOOMS.find((z) => z > zoom + 0.001)));
  const slower = iconBtn("slower", tr("Langsamer"), () => setSpeed(1)), faster = iconBtn("faster", tr("Schneller"), () => setSpeed(-1));
  const tools = h("div", { class: "tools", role: "toolbar", "aria-label": tr("Werkzeuge"), hidden: true },
    h("div", null, play, slower, speedText, faster),
    h("div", null, smaller, zoomText, larger),
    h("div", null, pageField, of, iconBtn("full", tr("Vollbild"), full)));
  tools.addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); }); // focus stays where it was, so Space still means play
  const el = h("div", { id: "reader" }, scroll, tools, wait);

  // ---- Place ----
  const end = () => scroll.scrollHeight - scroll.clientHeight;
  const topOf = (p) => { const i = Math.min(Math.floor(p), pages.length - 1); return starts[i] + (p - i) * slots[i]; };
  function posOf(y) {
    let i = starts.findLastIndex((s) => s <= y + 0.5);
    i = Math.max(0, i);
    return i + within((y - starts[i]) / slots[i], 0, 0.9999);
  }
  /** What is stored and shown. At the very end that is the last page, also when it does not reach the top edge. */
  function now() {
    let page = Math.floor(pos) + 1, part = pos % 1;
    if (el.isConnected) ended = scroll.scrollTop > 0 && scroll.scrollTop >= end() - 1;
    if (ended && page < pages.length) { page = pages.length; part = 0; }
    return { page, part: Math.round(part * 1e4) / 1e4, speed, zoom, pages: pages.length };
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (pdf) keep?.(now());
  }
  function changed() {
    saveTimer ??= setTimeout(save, 2000);
    show();
  }
  function show() {
    const word = playing ? tr("Anhalten") : tr("Von selbst scrollen");
    if (play.title !== word) { play.title = word; play.setAttribute("aria-label", word); play.replaceChildren(icon(playing ? "pause" : "play")); }
    speedText.textContent = tr("{n} s pro Seite", { n: speed });
    zoomText.textContent = `${Math.round(zoom * 100)} %`;
    of.textContent = tr("von {n}", { n: pages.length });
    slower.disabled = speed >= SPEED[1];
    faster.disabled = speed <= SPEED[0];
    smaller.disabled = zoom <= ZOOMS[0];
    larger.disabled = zoom >= ZOOMS.at(-1);
    if (pdf && document.activeElement !== pageField) pageField.value = now().page;
  }
  function moveTo(y) {
    scroll.scrollTop = y;
    top = y;
    last = scroll.scrollTop; // what became of it
  }
  function jump(p) {
    pos = within(p, 0, pages.length - 1);
    moveTo(topOf(pos));
    changed();
  }
  function layout() {
    if (!pages.length || !scroll.clientWidth) return;
    const middle = (scroll.scrollLeft + scroll.clientWidth / 2) / scroll.scrollWidth;
    width = Math.round(Math.min(scroll.clientWidth - 2 * GAP, WIDE) * zoom);
    column.style.width = `${width}px`;
    let y = 0;
    pages.forEach((p, i) => {
      const tall = Math.round(width * p.ratio);
      p.el.style.height = `${tall}px`;
      starts[i] = y;
      slots[i] = tall + GAP;
      y += tall + GAP;
    });
    scroll.scrollLeft = middle * scroll.scrollWidth - scroll.clientWidth / 2;
    moveTo(topOf(pos));
    clearTimeout(drawTimer);
    drawTimer = setTimeout(draw, 150); // until then the old pictures are stretched
  }
  function setZoom(z) {
    if (!z) return;
    zoom = z;
    layout();
    changed();
  }
  function setSpeed(way) {
    const next = Math.round(speed * 1.15 ** way);
    speed = within(next === speed ? speed + way : next, ...SPEED);
    changed();
  }

  // ---- Scrolling by itself ----
  let before = 0;
  function frame(t) {
    if (!playing || signal.aborted) return;
    const passed = Math.min(0.5, (t - before) / 1000);
    before = t;
    if (Math.abs(scroll.scrollTop - last) > 1.5) holdUntil = t + 200; // the learner scrolls: let that finish, then go on from there
    if (t < holdUntil) top = last = scroll.scrollTop;
    else moveTo(top + (slots[Math.floor(posOf(top))] / speed) * passed);
    const was = Math.floor(pos);
    pos = posOf(top);
    saveTimer ??= setTimeout(save, 2000);
    if (Math.floor(pos) !== was) show();
    if (t >= holdUntil && top >= end()) { run(false); return; }
    requestAnimationFrame(frame);
  }
  async function stayAwake() {
    try {
      const got = await navigator.wakeLock.request("screen");
      if (playing && !lock) lock = got; else got.release();
    } catch { /* not allowed here: the screen may turn off */ }
  }
  function run(on) {
    if (!pdf || on === playing) return;
    playing = on;
    el.classList.toggle("playing", on);
    wake();
    if (on) {
      top = last = scroll.scrollTop;
      before = performance.now();
      show();
      stayAwake();
      requestAnimationFrame(frame);
    } else {
      lock?.release().catch(() => {});
      lock = null;
      changed();
    }
  }
  /** The bar shows itself for a moment. */
  function wake() {
    el.classList.add("awake");
    clearTimeout(calmTimer);
    calmTimer = setTimeout(() => el.classList.remove("awake"), 2500);
  }

  // ---- Pictures of the pages, only near the view ----
  const sharp = () => `${width}/${window.devicePixelRatio}`;
  async function draw() {
    if (drawing || signal.aborted) return;
    drawing = true;
    for (;;) {
      const open = [...near].filter((p) => p.drawn !== sharp());
      if (!open.length || signal.aborted) break;
      const p = open.sort((a, b) => Math.abs(a.index + 0.5 - pos) - Math.abs(b.index + 0.5 - pos))[0], size = sharp();
      try {
        const page = await pdf.getPage(p.index + 1), plain = page.getViewport({ scale: 1 }), ratio = plain.height / plain.width;
        if (Math.abs(ratio - p.ratio) > 0.001) { p.ratio = ratio; layout(); }
        const dots = Math.min(width * window.devicePixelRatio, Math.sqrt(MOST / ratio)), viewport = page.getViewport({ scale: dots / plain.width });
        const canvas = h("canvas", { "aria-hidden": "true" });
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        running = { p, work: page.render({ canvasContext: canvas.getContext("2d", { alpha: false }), viewport }) };
        await running.work.promise;
        if (near.has(p)) { wipe(p); p.el.append(canvas); } else canvas.width = 0;
        p.drawn = size;
      } catch (error) {
        if (error?.name !== "RenderingCancelledException" && !signal.aborted) { // one broken page must not stop the book
          console.error(error);
          wipe(p);
          p.el.append(h("p", null, tr("Diese Seite lässt sich nicht anzeigen.")));
          p.drawn = size;
        }
      }
      running = null;
      if (!near.has(p)) free(p);
    }
    drawing = false;
  }
  function wipe(p) {
    const old = p.el.querySelector("canvas");
    if (old) old.width = 0; // gives the memory back at once
    p.el.replaceChildren();
  }
  function free(p) {
    if (running?.p === p) { running.work.cancel(); return; }
    wipe(p);
    p.drawn = null;
    if (!signal.aborted) pdf.getPage(p.index + 1).then((page) => { if (!near.has(p)) page.cleanup(); }).catch(() => {});
  }
  const watch = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const p = pages[e.target.dataset.index];
      if (e.isIntersecting) near.add(p); else if (near.delete(p)) free(p);
    }
    draw();
  }, { root: scroll, rootMargin: "120% 0px" });

  async function open() {
    try {
      const lib = await import("./pdf.min.mjs");
      lib.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", document.baseURI).href;
      if (signal.aborted) return;
      task = lib.getDocument({ ...(book.data ? { data: book.data.slice() } : { url: new URL(book.file, document.baseURI).href }), isEvalSupported: false }); // a copy, as the data is handed over for good
      const doc = await task.promise, first = (await doc.getPage(1)).getViewport({ scale: 1 }), ratio = first.height / first.width;
      if (signal.aborted) return;
      pdf = doc;
      pages = Array.from({ length: doc.numPages }, (_, index) => ({ index, ratio, drawn: null,
        el: h("div", { class: "page", "data-index": index, role: "img", "aria-label": tr("Seite {a} von {b}", { a: index + 1, b: doc.numPages }) }) }));
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      wait.remove();
      fail?.();
      return;
    }
    pos = Math.min(pos, pages.length - 0.0001);
    column.append(...pages.map((p) => p.el));
    pageField.max = pages.length;
    wait.remove();
    tools.hidden = false;
    layout();
    show();
    for (const p of pages) watch.observe(p.el);
    try { // pages of another shape, known before the learner gets there
      let odd = false;
      for (const p of pages) {
        const view = (await pdf.getPage(p.index + 1)).getViewport({ scale: 1 }), ratio = view.height / view.width;
        if (signal.aborted) return;
        if (Math.abs(ratio - p.ratio) > 0.001) { p.ratio = ratio; odd = true; }
      }
      if (odd) layout();
    } catch { /* that page says so itself when it is drawn */ }
  }

  // ---- Coming and going ----
  function leave() {
    if (signal.aborted) return;
    playing = false;
    lock?.release().catch(() => {});
    save();
    gone.abort();
    for (const timer of [saveTimer, calmTimer, drawTimer]) clearTimeout(timer);
    watch.disconnect();
    size.disconnect();
    left.disconnect();
    running?.work.cancel();
    pages.forEach(wipe);
    task?.destroy();
  }
  const check = () => {
    if (!el.isConnected) { if (seen) leave(); return; }
    if (!seen) left.observe(el.parentNode, { childList: true });
    seen = true;
  };
  const left = new MutationObserver(check);
  const size = new ResizeObserver(() => { check(); if (el.isConnected) layout(); }); // also notices when a box around it is removed
  size.observe(scroll);
  queueMicrotask(check);

  scroll.addEventListener("scroll", () => {
    if (playing || Math.abs(scroll.scrollTop - last) <= 1) return; // our own step
    top = last = scroll.scrollTop;
    pos = posOf(top);
    changed();
  }, { passive: true });
  scroll.addEventListener("wheel", () => { holdUntil = performance.now() + 200; }, { passive: true });
  el.addEventListener("pointermove", wake);
  el.addEventListener("focusin", wake);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) save();
    else if (playing) { lock = null; stayAwake(); } // the browser drops the lock of a hidden page
  }, { signal });
  window.addEventListener("pagehide", save, { signal });
  document.addEventListener("keydown", (e) => {
    if (!pdf || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    if (e.key === " " && e.target.closest?.("button, a, summary")) return; // that one is meant
    const act = { " ": () => !e.repeat && run(!playing), "+": () => setSpeed(-1), "-": () => setSpeed(1),
      PageDown: () => jump(Math.floor(pos + 0.02) + 1), PageUp: () => jump(Math.ceil(pos - 0.02) - 1) }[e.key];
    if (!act) return;
    e.preventDefault();
    wake();
    act();
  }, { signal });
  el.save = save; // for an app that wants the place before it takes the book away
  open();
  return el;
}
