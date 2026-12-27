// The typing practice: hands above the text, the text, and the keyboard below it. The rules are in typing.mjs.
import * as T from "./typing.mjs";
import { locale, tr } from "./i18n.mjs";
import { btn, h, svg } from "./dom.mjs";

const FINGER = () => ({ lP: tr("Linker kleiner Finger"), lR: tr("Linker Ringfinger"), lM: tr("Linker Mittelfinger"), lI: tr("Linker Zeigefinger"), lT: tr("Linker Daumen"),
  rI: tr("Rechter Zeigefinger"), rM: tr("Rechter Mittelfinger"), rR: tr("Rechter Ringfinger"), rP: tr("Rechter kleiner Finger"), rT: tr("Rechter Daumen") });
const keyName = (ch) => ({ " ": tr("Leertaste"), "\n": "Enter" })[ch] || ch;

// The left hand, seen from above; the right one is its mirror image. Every finger is a thick line: [knuckle, joint, tip, width]
const HAND = { P: [[46, 128], [33, 100], [25, 74], 25], R: [[78, 112], [70, 72], [66, 38], 28], M: [[110, 106], [109, 62], [109, 24], 29], I: [[142, 112], [149, 74], [154, 42], 28], T: [[150, 176], [184, 158], [204, 132], 30] };
const PALM = "M34 126C40 108 62 104 92 100C120 97 146 102 154 118C160 134 166 148 164 166C160 190 148 204 146 236L58 236C56 206 40 186 36 160Z";
const WIDE = 250;
const path = ([a, b, c]) => `M${a}Q${b} ${c}`;
/** Both hands. light(strokes, letter) shows which fingers are needed. */
function hands() {
  const fingers = {}, tips = {};
  const hand = (side) => {
    const flip = side === "r";
    const lines = (cls, more) => Object.entries(HAND).map(([f, p]) => svg("path", { d: path(p), class: cls, "stroke-width": p[3] + more }));
    const parts = Object.entries(HAND).map(([f, p]) => {
      const [x, y] = p[2], name = side + f;
      fingers[name] = svg("g", { class: `finger f-${name}` }, svg("path", { d: path(p), "stroke-width": p[3] - 3 }), svg("circle", { cx: x, cy: y, r: p[3] / 2 + 5, class: "ring" }));
      return fingers[name];
    });
    const labels = Object.entries(HAND).map(([f, p]) => {
      const [x, y] = p[2];
      tips[side + f] = svg("text", { x: flip ? WIDE - x : x, y: y + 5.5, class: "tip" });
      return tips[side + f];
    });
    return svg("g", { transform: `translate(${flip ? 290 : 0} 0)` },
      svg("g", flip ? { transform: `translate(${WIDE} 0) scale(-1 1)` } : {}, svg("path", { d: PALM, class: "rim" }), ...lines("rim", 3), svg("path", { d: PALM, class: "skin" }), ...lines("skin", 0), ...parts), ...labels);
  };
  const el = svg("svg", { class: "hands", viewBox: "0 0 540 212", "aria-hidden": "true" }, hand("l"), hand("r"));
  const light = (stroke, label) => {
    for (const [name, g] of Object.entries(fingers)) { g.classList.remove("on", "hold"); tips[name].textContent = ""; }
    if (!stroke) return;
    T.fingersFor(stroke).forEach((name, i) => { fingers[name].classList.add(i ? "hold" : "on"); tips[name].textContent = i ? (stroke.shift && i === 1 ? "⇧" : "Gr") : label; });
  };
  return { el, light };
}

/** The keyboard, in the colours of the fingers. */
function keyboard(layout) {
  const keys = new Map(), rows = T.keyRows(layout);
  const key = (code, text, wide, cls = "") => {
    const el = h("span", { class: `key f-${T.fingerOf[code] || "none"} ${cls}` }, text);
    if (wide) el.style.flexGrow = wide;
    keys.set(code, el);
    return el;
  };
  const letters = (row) => row.map(({ code, base, shift }) => key(code, /\p{L}/u.test(base) && base !== "ß" ? base.toUpperCase() : [h("small", null, shift), base], 0, ["KeyF", "KeyJ"].includes(code) ? "bump" : ""));
  const el = h("div", { class: "keyboard", "aria-hidden": "true" },
    h("div", null, letters(rows[0]), key("Backspace", "⌫", 2)), h("div", null, key("Tab", "⇥", 1.5), letters(rows[1])), h("div", null, key("CapsLock", "⇪", 1.8), letters(rows[2]), key("Enter", "↵", 1.6)),
    h("div", null, key("ShiftLeft", "⇧", 1.4), letters(rows[3]), key("ShiftRight", "⇧", 2.4)), h("div", { class: "last" }, key("Space", "", 7), key("AltRight", "AltGr", 1.2)));
  const light = (stroke) => {
    for (const x of keys.values()) x.classList.remove("on", "hold");
    if (!stroke) return;
    keys.get(stroke.code)?.classList.add("on");
    if (stroke.shift) keys.get(T.shiftKey(stroke)).classList.add("hold");
    if (stroke.altgr) keys.get("AltRight").classList.add("hold");
  };
  const slip = (code) => { // the key that was hit by mistake
    const x = keys.get(code);
    if (!x) return;
    x.classList.add("slip");
    setTimeout(() => x.classList.remove("slip"), 260);
  };
  return { el, light, slip };
}

/**
 * One practice on the page. It draws itself and is left alone by render().
 * task: {title, text, limit}, limit in seconds for practice against the clock.
 *   For vocabulary also show, cuts and words from vocabText, and about(id) -> {signs, word, meaning, say()}.
 * api: settings, save(settings), typed() after every letter, done(run), close(), again(), next (or null)
 */
export function practice(task, api) {
  const set = api.settings, layout = set.typeLayout, cuts = task.cuts || T.pieces(task.text), words = task.words || [];
  const wordAt = (i) => words.find((w) => i >= w.from && i < w.to), quiet = new Set(words.filter((w) => w.blank).flatMap((w) => Array.from({ length: w.to - w.from }, (_, i) => w.from + i)));
  let run = T.newRun(task.text, task.words ? true : set.typeStrict !== false, quiet), piece = 0, dead = false, over = false, started = 0, clockTimer;
  const hand = hands(), board = keyboard(layout);
  const card = task.words && h("p", { class: "typeword", "aria-live": "polite" });
  const line = h("p", { class: "typetext", id: "typetext" }), note = h("p", { class: "typehint", "aria-hidden": "true" }), caps = h("p", { class: "alert caps", role: "status" });
  const fill = h("i"), wpm = h("b", { class: "num" }), right = h("b", { class: "num" }), time = h("b", { class: "num" });
  const field = h("textarea", { class: "typefield", id: "typefield", rows: 1, autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", "aria-label": tr("Hier tippen"), "aria-describedby": "typetext" });
  const box = h("div", { class: "typebox", onpointerdown: (e) => { e.preventDefault(); field.focus({ preventScroll: true }); } }, line, field, h("p", { class: "resume" }, tr("Klick hier und tipp weiter.")));
  let letters = [];

  function drawPiece() {
    const [from, to] = cuts[piece];
    letters = [...task.text.slice(from, to)].map((ch, i) => h("span", { class: ch === " " && !wordAt(from + i) ? "space" : ch === "\n" ? "enter" : wordAt(from + i) ? "own" : null }, ch === "\n" ? "↵\n" : task.show?.[from + i] ?? ch));
    // whole words stay on one line
    const parts = [[]];
    for (const x of letters) { parts.at(-1).push(x); if (/space|enter/.test(x.className)) parts.push([]); }
    line.replaceChildren(...parts.filter((p) => p.length).map((p) => h("span", { class: "w" }, p)));
    letters.forEach((x, i) => mark(from + i));
  }
  function mark(i) {
    const x = letters[i - cuts[piece][0]];
    if (!x) return;
    for (const m of ["right", "fixed", "wrong"]) x.classList.toggle(m, run.marks[i] === m);
    x.classList.toggle("now", i === run.pos);
    if (quiet.has(i)) x.textContent = known(i) ? task.show[i] : "·";
  }
  const slips = (w) => { let n = 0; for (let i = w.from; i < w.to; i++) if (run.missed.has(i)) n += 1; return n; };
  /** Whether a letter asked from memory may be seen: it was typed, or missed, or the word did not come. */
  const known = (i) => i < run.pos || run.missed.has(i) || slips(wordAt(i)) > 1;
  const left = () => Math.max(0, task.limit - (started ? (performance.now() - started) / 1000 : 0));
  function numbers() {
    const r = T.result(run), sec = task.limit ? Math.ceil(left()) : r.seconds;
    wpm.textContent = r.wpm;
    right.textContent = `${Math.round(r.accuracy)} %`;
    time.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
    fill.style.width = `${(task.limit ? 1 - left() / task.limit : run.pos / task.text.length) * 100}%`;
  }
  function look() {
    const ch = task.text[run.pos], presses = ch === undefined ? [] : T.strokes(ch, layout), now = presses[dead && presses.length > 1 ? 1 : 0];
    const w = wordAt(run.pos), about = w && task.about(w.id), hidden = quiet.has(run.pos) && !known(run.pos);
    if (card) card.replaceChildren(...(!about ? [] : w.blank && slips(w) < 2 ? [h("b", null, about.meaning), h("span", { class: "soft" }, hidden ? tr("Weißt du das Wort noch?") : tr("Fast, weiter so."))]
      : [about.signs && h("b", { class: "signs", lang: about.lang }, about.signs), h("b", null, about.word), h("span", { class: "soft" }, about.meaning)].filter(Boolean)));
    if (hidden) { // the hands must not give the answer away
      hand.light(null);
      board.light(null);
      note.replaceChildren(tr("Aus dem Kopf. Bei einer falschen Taste zeige ich dir den Buchstaben."));
      numbers();
      return;
    }
    hand.light(now, ch === " " ? "␣" : ch === "\n" ? "↵" : presses.length > 1 ? (dead ? ch.normalize("NFD")[0] : "´") : ch);
    board.light(now);
    note.replaceChildren(...(now ? [h("b", null, keyName(ch)), " ", T.fingersFor(now).map((f) => FINGER()[f]).join(" + ")] : []));
    numbers();
  }
  function type(ch) {
    if (over) return;
    const at = run.pos, now = performance.now();
    if (task.limit && !started) {
      started = now;
      clockTimer = setInterval(() => { if (!el.isConnected) clearInterval(clockTimer); else if (left() <= 0) finish(); else numbers(); }, 200);
    }
    const want = task.text[at], word = wordAt(at);
    if (task.show && (ch === task.show[at] || (word && ch !== want && ch.normalize("NFD")[0] === want) || (quiet.has(at) && ch.toLowerCase() === want.toLowerCase()))) ch = want; // typed with its accent, or a small letter from memory
    const ok = T.typeChar(run, ch, now);
    api.typed?.();
    if (word && !ok) for (let i = word.from; i < word.to; i++) mark(i);
    if (ok && word && run.pos === word.to && set.typeSound !== false) task.about(word.id)?.say();
    dead = false;
    if (ok === false) {
      box.classList.remove("shake");
      void box.offsetWidth; // restarts the movement
      box.classList.add("shake");
    }
    mark(at);
    if (run.pos >= cuts[piece][1] && piece < cuts.length - 1) { piece += 1; drawPiece(); } else mark(run.pos);
    if (run.pos >= task.text.length) finish(); else look();
  }
  field.addEventListener("keydown", (e) => {
    caps.textContent = e.getModifierState("CapsLock") ? tr("Die Feststelltaste ist an.") : "";
    if (e.key === "Dead") {
      const [first] = T.strokes(task.text[run.pos] ?? " ", layout);
      dead = e.code === first.code;
      if (dead) look();
    }
    if (e.key === "Backspace" && !e.isComposing) {
      e.preventDefault();
      if (run.strict || !run.pos) return;
      const at = run.pos;
      T.backspace(run);
      if (run.pos < cuts[piece][0]) { piece -= 1; drawPiece(); }
      mark(at);
      mark(run.pos);
      look();
    }
    if (e.key === "Escape" && !e.isComposing) { e.stopPropagation(); api.close(); }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && e.key !== task.text[run.pos] && e.key !== task.show?.[run.pos] && !T.strokes(task.text[run.pos] ?? " ", layout).some((s) => s.code === e.code)) board.slip(e.code);
  });
  // The letters come from the text field and not from the keys, so that accents and all keyboards work.
  const read = () => { const typed = field.value.normalize("NFC"); field.value = ""; for (const ch of typed) type(ch === "\r" ? "\n" : ch); };
  field.addEventListener("input", (e) => { if (!e.isComposing) read(); });
  field.addEventListener("compositionend", read);
  for (const type of ["paste", "drop"]) field.addEventListener(type, (e) => e.preventDefault());

  const swap = (key, name, standard) => {
    const on = () => (set[key] ?? standard) !== false;
    const b = btn(name, () => { set[key] = !on(); b.setAttribute("aria-pressed", String(on())); api.save(); apply(); field.focus({ preventScroll: true }); }, null, { "aria-pressed": String(on()) });
    return b;
  };
  function apply() {
    el.classList.toggle("nohands", set.typeHands === false);
    el.classList.toggle("nokeys", set.typeKeys === false);
  }
  const bar = h("div", { class: "bar" }, fill);
  const stat = (value, name) => h("span", null, value, " ", h("small", null, name));
  const stage = h("div", { class: "typestage" }, hand.el, note, card, box, caps, board.el);
  const el = h("div", { class: "typing", id: "typing" },
    h("div", { class: "typetop" }, h("h1", null, task.title), h("div", { class: "typestats" }, stat(wpm, tr("Wörter/Min.")), stat(right, tr("richtig")), stat(time, task.limit ? tr("übrig") : tr("Zeit"))), btn(tr("Beenden"), () => api.close(), "quiet")),
    bar, stage,
    h("div", { class: "typefoot" }, h("div", { class: "segment", role: "group", "aria-label": tr("Anzeigen") }, swap("typeHands", tr("Hände"), true), swap("typeKeys", tr("Tastatur"), true), task.words && swap("typeSound", tr("Vorlesen"), true),
      task.accents && btn(tr("Akzente"), task.accents.swap, null, { "aria-pressed": String(task.accents.on), title: task.accents.title })),
      task.rule && h("p", { class: "soft" }, task.rule),
      h("p", { class: "soft" }, run.strict ? tr("Es geht erst weiter, wenn die Taste stimmt.") : tr("Fehler bleiben stehen. Mit der Rücktaste verbesserst du sie."))));

  function finish() {
    if (over) return;
    over = true;
    clearInterval(clockTimer);
    if (task.limit && left() <= 0) run.ms = task.limit * 1000; // against the clock, breaks count too
    const { wpm: speed, accuracy, seconds } = T.result(run), { best, learned, asked } = api.done(run);
    const worst = Object.entries(run.keys).filter(([ch, [, wrong]]) => ch.trim() && wrong).sort(([, a], [, b]) => b[1] - a[1]).slice(0, 5).map(([ch]) => ch);
    const again = btn(tr("Noch einmal"), api.again, api.next ? null : "main"), next = api.next && btn(tr("Weiter"), api.next, "main");
    el.replaceChildren(h("div", { class: "study typedone", role: "status" },
      h("h1", null, asked ? tr("{a} von {b} Wörtern gewusst", { a: asked.filter((x) => x.result !== "wrong").length, b: asked.length }) : best ? tr("Neuer Rekord!") : learned ? tr("Lektion sitzt!") : tr("Geschafft")),
      h("div", { class: "typestats big" }, stat(h("b", { class: "num" }, String(speed)), tr("Wörter/Min.")), stat(h("b", { class: "num" }, `${accuracy.toLocaleString(locale())} %`), tr("richtig")), stat(h("b", { class: "num" }, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`), tr("Zeit"))),
      (worst.length > 0 || !asked) && h("p", { class: "soft" }, worst.length ? tr("Hier hast du dich vertippt: {keys}", { keys: worst.map(keyName).join("  ") }) : tr("Kein einziger Fehler.")),
      asked && h("ul", { class: "asked" }, asked.map((x) => h("li", { class: x.result }, x.signs && h("b", { class: "signs", lang: x.lang }, x.signs), h("b", null, x.word), h("span", { class: "soft" }, x.meaning), h("span", { class: "how" }, { right: tr("Richtig"), almost: tr("Fast richtig"), wrong: tr("kommt noch mal") }[x.result])))),
      task.lesson && !learned && h("p", { class: "soft" }, tr("Ab {n} % gilt die Lektion als gelernt. Tipp lieber langsamer und dafür richtig.", { n: T.GOOD })),
      h("div", { class: "line" }, btn(tr("Fertig"), api.close, "quiet"), again, next)));
    // Letters typed on in a rush must not press a button.
    setTimeout(() => { if (el.isConnected && !el.contains(document.activeElement)) (next || again).focus(); }, 700);
  }
  apply();
  drawPiece();
  look();
  /** For leaving in the middle: what was typed so far still counts. */
  el.stop = () => { clearInterval(clockTimer); if (!over && run.far >= 20) { over = true; api.done(run, true); } };
  el.start = () => field.focus({ preventScroll: true });
  return el;
}
