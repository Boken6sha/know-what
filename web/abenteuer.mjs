// The learning game on the page: painted maps with a walking figure, the levels, talks, dates and character sheets.
import { btn, h, icon, iconBtn, svg } from "./dom.mjs";
import * as G from "./spiel.mjs";
import * as K from "./klang.mjs";
import { backdrop, silhouette } from "./kulisse.mjs";
import { language, tr } from "./i18n.mjs";

const W = 2000, H = 1125; // the maps are drawn in these units
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const said = (x) => x[language()];
const KIND = () => ({ neu: tr("Neue Wörter"), merken: tr("Behalten"), hoeren: tr("Hören"), schreiben: tr("Schreiben"), treffen: tr("Treffen"), reden: tr("Gespräch"), alles: tr("Große Wiederholung"), date: tr("Date") });
const place = (el, x, y) => { el.style.left = `${(x / W) * 100}%`; el.style.top = `${(y / H) * 100}%`; return el; };
const image = (src, cls, alt) => h("img", { src, class: cls, alt, draggable: "false" });
/** What a world names in "bilder" is painted; a world without that list has everything. */
const painted = (look, name) => !look.bilder || look.bilder.includes(name);
const view = (look, part, cls, alt = "") => image(painted(look, part) ? `spiel-${look.bild}-${part}.webp` : backdrop(look, part), cls, alt);
const portrait = (look, alt = "", pose = "") => image(painted(look, "figur") ? `spiel-${look.id}${pose && `-${pose}`}.webp` : silhouette(look), pose && "pose", alt);

// ---- Drawings ----
const STAR = "M12 1.8l3.1 6.5 7 .9-5.1 4.9 1.3 7.1L12 17.7l-6.3 3.5L7 14.1 1.9 9.2l7-.9z";
const star = (on) => svg("svg", { class: `gstar ${on ? "on" : ""}`, viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: STAR }));
const starRow = (n) => h("span", { class: "gstars", role: "img", "aria-label": tr("{n} von 3 Sternen", { n }) }, [1, 2, 3].map((i) => star(i <= n)));
const HEART = "M12 20.6C5.6 16 2.4 12.3 2.4 8.3 2.4 5.3 4.7 3.2 7.4 3.2c1.9 0 3.6 1 4.6 2.7 1-1.7 2.7-2.7 4.6-2.7 2.7 0 5 2.1 5 5.1 0 4-3.2 7.7-9.6 12.3z";
const heart = (on) => svg("svg", { class: `gheart ${on ? "on" : ""}`, viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: HEART }));
const heartRow = (n) => h("span", { class: "ghearts", role: "img", "aria-label": tr("{n} von 5 Herzen", { n }) }, [1, 2, 3, 4, 5].map((i) => heart(i <= n)));

/** A level: a painted pedestal and a lantern over it, one kind per world: [height of 300 wide, middle of its light, height of the pedestal]. */
const LAMPS = [[496, 0.41, 204], [429, 0.4, 162], [525, 0.47, 203]], LAMP_H = 104, STONE_W = 72;
function lantern(state, text, kind) {
  const [tall, middle, stone] = LAMPS[kind], wide = (LAMP_H * 300) / tall, y = 2 + LAMP_H * middle, label = svg("text", { x: 50, y: y + 11, class: "num" });
  const img = (name, box) => svg("image", { href: `spiel-${name}-${kind + 1}.webp`, ...box });
  label.textContent = text;
  return svg("svg", { class: "lantern", viewBox: "0 0 100 150", "aria-hidden": "true" },
    img("stein", { x: 50 - STONE_W / 2, y: 113, width: STONE_W, height: (STONE_W * stone) / 300, class: "stone" }),
    svg("g", { class: "lamp" }, svg("circle", { cx: 50, cy: y, r: 46, class: "glow" }), img("lampe", { x: 50 - wide / 2, y: 2, width: wide, height: LAMP_H, class: "body" }),
      state === "zu" ? svg("path", { d: "M39 50h22v18H39zM43 50v-5a7 7 0 0 1 14 0v5", class: "lock", transform: `translate(0 ${y - 55})` }) : text === "♥" ? svg("path", { d: HEART, class: "love", transform: `translate(30.8 ${y - 19}) scale(1.6)` }) : label));
}

/** The learner's figure: painted frames in one picture. Rows: walking to the side, walking away, standing. */
const walker = () => h("div", { class: "walker", "aria-hidden": "true" }, h("div", { class: "w-shadow" }), h("div", { class: "w-frames" }));

// ---- Music: every world has a song for its map and one for the date ----
const song = (w, part) => `${(w % 3) + 1}-${part}`;
/** again: starts the music that belongs here */
function musicBtn(ctx, again) {
  const el = iconBtn("instrument", tr("Musik im Spiel"), () => { ctx.sound.toggle(); el.setAttribute("aria-pressed", String(ctx.sound.on)); if (ctx.sound.on) again(); }, "round gmusic");
  el.setAttribute("aria-pressed", String(ctx.sound.on));
  return el;
}

// ---- The map ----
let shown = {}, at = {}; // per language: the world on the page and the level the figure stands on
const orderOf = (ctx, w) => ctx.story?.[w]?.stufen || G.LEVELS;
const worldName = (ctx, w) => (ctx.story ? said(ctx.maps[w].titel) : tr("Welt {n}", { n: w + 1 }));
const levelName = (ctx, w, l) => (ctx.story ? said(ctx.maps[w].orte[l]) : KIND()[orderOf(ctx, w)[l][0]]);
/** She is known once the level where you meet is done, or from the start if she stands there right away. */
const meetsAt = (ctx, w) => Math.max(0, orderOf(ctx, w).findIndex(([k]) => k === "treffen"));
const met = (ctx, w) => Boolean(ctx.story) && G.starsOf(ctx.game, ctx.id, w, meetsAt(ctx, w), orderOf(ctx, w)) > 0;
/** She stands where you will talk to her. */
const waits = (ctx, w, l) => Boolean(ctx.story) && (["treffen", "reden", "date"].includes(orderOf(ctx, w)[l][0]) || (l === 0 && meetsAt(ctx, w) === 0));
/** For the list of languages: how far the game is there. */
export function progress(ctx) {
  const worlds = G.worldsOf(ctx.words, ctx.maps.length), stars = worlds.reduce((n, _, w) => n + G.worldStars(ctx.game, ctx.id, w), 0);
  return { worlds: worlds.length, stars, whole: worlds.length * G.LEVELS.length * 3 };
}

export function mapPage(ctx) {
  const worlds = G.worldsOf(ctx.words, ctx.maps.length), id = ctx.id;
  if (!worlds.length) return [h("section", { class: "panel" }, h("h2", null, tr("Noch zu wenige Wörter")), h("p", { class: "soft" }, tr("Für die erste Karte brauchst du {n} Wörter in dieser Sprache. Du hast {m}.", { n: 20, m: ctx.words.length })))];
  const newest = worlds.findLastIndex((_, w) => G.worldOpen(ctx.game, id, w));
  shown[id] = Math.min(shown[id] ?? newest, worlds.length - 1);
  const w = shown[id], look = ctx.maps[w], open = G.worldOpen(ctx.game, id, w), spots = look.weg.flatMap(([x, y, l], i) => (l ? [{ x, y, i }] : [])), key = `${id}:${w}`;
  const next = G.nextLevel(ctx.game, id, w, orderOf(ctx, w));
  at[key] ??= next;
  const svgBox = svg("svg", { class: "gways", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", "aria-hidden": "true" });
  // Several pieces if the way goes through a door or behind something: in between nobody is to be seen.
  const parts = G.pieces(look.weg, look.luecke);
  const ways = parts.map((p) => svg("path", { d: G.curve(p), class: "gway" })), lit = parts.map((p) => svg("path", { d: G.curve(p), class: "gway lit" }));
  svgBox.append(...ways, ...lit);
  const figure = h("div", { class: "gfigure" }, walker()), card = h("div", { class: `gcard ${spots[0].x > W * 0.6 ? `away ${spots.at(-1).x > W / 2 ? "left" : ""}` : ""}`, "aria-live": "polite" }), nodes = [];
  const board = h("div", { class: `gmap w${w + 1} ${open ? "" : "shut"}` }, view(look, "karte", "gpic", worldName(ctx, w)), svgBox, figure);
  look.farbe.forEach((c, i) => board.style.setProperty(`--g${i + 1}`, c));
  orderOf(ctx, w).forEach(([kind], l) => {
    const stars = G.starsOf(ctx.game, id, w, l, orderOf(ctx, w)), can = open && (stars > 0 || G.levelOpen(ctx.game, id, w, l, orderOf(ctx, w))), state = !can ? "zu" : stars >= G.PASS ? "gut" : "offen", spot = spots[l];
    const el = btn([lantern(state, kind === "date" ? "♥" : String(l + 1), w % LAMPS.length), stars > 0 && starRow(stars), waits(ctx, w, l) && h("span", { class: `gface gwait ${look.id} ${met(ctx, w) ? "" : "secret"}`, "aria-hidden": "true" }, portrait(look))], () => choose(l), `gnode ${state} ${l === next ? "next" : ""} ${spot.y < 250 ? "high" : ""} ${spot.y < 125 ? "top" : ""}`,
      { "aria-label": `${tr("Level {n}", { n: l + 1 })}, ${levelName(ctx, w, l)}, ${KIND()[kind]}, ${can ? tr("{n} von 3 Sternen", { n: stars }) : tr("noch zu")}` });
    place(el, spot.x, spot.y).style.setProperty("--near", G.near(spot.y));
    el.style.zIndex = Math.round(spot.y);
    nodes.push(el);
  });
  board.append(...nodes);
  const scroller = h("div", { class: "gscroll" }, board);

  // ---- Walking: the figure's place is a length on the way ----
  let marks = null, pos = 0, timer = 0, goal = at[key];
  const total = () => ways.reduce((n, p) => n + p.getTotalLength(), 0);
  /** The length of the way at every level, measured once the drawing is on the page. */
  function measure() {
    if (marks) return;
    let before = 0;
    marks = [];
    parts.forEach((points, i) => {
      points.forEach((p, n) => { if (p[2]) { const probe = svg("path", { d: G.curve(points.slice(0, n + 1)) }); marks.push(before + (n ? probe.getTotalLength() : 0)); } });
      before += ways[i].getTotalLength();
    });
  }
  function put(length, forward) {
    pos = length;
    let i = 0, inside = length;
    while (i < ways.length - 1 && inside > ways[i].getTotalLength()) inside -= ways[i++].getTotalLength();
    const a = ways[i].getPointAtLength(inside), b = ways[i].getPointAtLength(inside + (forward ? 6 : -6));
    place(figure, a.x, a.y).style.setProperty("--near", G.near(a.y));
    figure.style.zIndex = Math.round(a.y) + 1;
    if (forward !== undefined) { figure.classList.toggle("left", b.x < a.x - 1); figure.classList.toggle("up", a.y - b.y > Math.abs(b.x - a.x) * 1.2); }
    return a;
  }
  function follow(smooth) {
    if (scroller.scrollWidth <= scroller.clientWidth) return;
    scroller.scrollTo({ left: figure.offsetLeft - scroller.clientWidth / 2, behavior: smooth ? "smooth" : "auto" });
  }
  function arrive() {
    figure.classList.remove("walk", "up", "left", "gone");
    at[key] = goal;
    nodes.forEach((n, l) => n.classList.toggle("here", l === goal));
    tell(goal);
    follow(true);
  }
  function choose(l) {
    if (!nodes[l].classList.contains("zu") && l === at[key] && !timer) { play(ctx, w, l, worlds); return; }
    if (nodes[l].classList.contains("zu")) {
      nodes[l].classList.remove("shake"); void nodes[l].offsetWidth; nodes[l].classList.add("shake");
      card.replaceChildren(h("div", null, h("b", null, levelName(ctx, w, l)), h("p", null, open ? tr("Noch zu. Hol im Level davor zwei Sterne.") : tr("Noch zu. Schaff erst das letzte Level der Welt davor."))));
      return;
    }
    goal = l;
    nodes.forEach((n) => n.classList.remove("here"));
    cancelAnimationFrame(timer);
    timer = 0;
    measure();
    const from = pos, to = marks[l], way = Math.abs(to - from), time = Math.min(4200, 350 + way * 2.2), start = performance.now(), forward = to > from;
    if (calm() || way < 2) { put(to); arrive(); return; }
    figure.classList.add("walk");
    const doors = ways.slice(0, -1).map((_, i) => ways.slice(0, i + 1).reduce((n, p) => n + p.getTotalLength(), 0));
    const step = (now) => {
      if (!board.isConnected) return;
      const t = Math.min(1, (now - start) / time), eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
      put(from + (to - from) * eased, forward);
      figure.classList.toggle("gone", doors.some((door) => Math.abs(pos - door) < 26));
      follow(false);
      if (t < 1) timer = requestAnimationFrame(step); else { timer = 0; arrive(); }
    };
    timer = requestAnimationFrame(step);
  }
  function tell(l) {
    const [kind] = orderOf(ctx, w)[l], stars = G.starsOf(ctx.game, id, w, l, orderOf(ctx, w)), entry = ctx.game[G.key(id, w, l, orderOf(ctx, w))];
    const note = stars > 0 && ctx.story && look.zettel[l];
    card.replaceChildren(h("div", null, h("small", null, tr("Level {n}", { n: l + 1 }), " · ", KIND()[kind]), h("b", null, levelName(ctx, w, l)),
      h("p", null, note ? said(note) : l === 0 && !stars && ctx.story ? said(look.anfang) : stars === 3 ? tr("Das sitzt. Du kannst es jederzeit auffrischen.") : stars === 2 && entry.day === ctx.today() ? tr("Komm morgen wieder und hol den dritten Stern.") : stars === 2 ? tr("Weißt du es noch? Der dritte Stern wartet.") : l === G.LAST ? tr("Mit zwei Sternen hast du diese Welt geschafft.") : tr("Zwei Sterne öffnen das nächste Level."))),
    btn(stars ? tr("Noch einmal") : tr("Los"), () => play(ctx, w, l, worlds), "main"));
  }
  board.addEventListener("keydown", (e) => {
    const n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key], l = goal + n;
    if (!n || !nodes[l]) return;
    e.preventDefault();
    choose(l);
    if (!nodes[l].classList.contains("zu")) nodes[l].focus({ preventScroll: true });
  });
  if (open) {
    requestAnimationFrame(() => {
      if (!board.isConnected) return;
      measure();
      put(marks[goal]);
      const reached = marks[next];
      let before = 0;
      lit.forEach((p) => { const len = p.getTotalLength(); p.setAttribute("stroke-dasharray", `${Math.max(0, Math.min(len, reached - before))} ${total() * 2}`); before += len; });
      arrive();
      follow(false);
    });
  } else { figure.hidden = true; card.replaceChildren(h("div", null, h("b", null, worldName(ctx, w)), h("p", null, tr("Noch zu. Schaff erst das letzte Level der Welt davor.")))); }

  const hero = ctx.story && look.figur, knows = met(ctx, w), done = G.starsOf(ctx.game, id, w, G.LAST) >= G.PASS;
  const arrow = (name, text, n) => { const b = iconBtn(name, text, turn(n), "round"); b.disabled = !worlds[w + n]; return b; };
  const turn = (n) => () => { shown[id] = w + n; ctx.render(); };
  const tune = () => K.music(song(w, "karte"));
  tune();
  return [h("section", { class: "gworld" },
    h("div", { class: "gtop" },
      arrow("left", tr("Welt davor"), -1), h("div", { class: "gname" }, h("small", null, tr("Welt {n}", { n: w + 1 })), h("h2", null, worldName(ctx, w))), arrow("right", tr("Nächste Welt"), 1),
      h("span", { class: "gsum num" }, star(true), `${G.worldStars(ctx.game, id, w)} / ${G.LEVELS.length * 3}`), musicBtn(ctx, tune),
      hero && h("button", { type: "button", class: `ghero ${knows ? "" : "secret"}`, onclick: () => (done ? sheet(ctx, w) : card.replaceChildren(h("div", null, h("b", null, knows ? hero.name : "???"), h("p", null, knows ? tr("Den ganzen Steckbrief bekommst du beim Date.") : tr("Wer hier wohl wohnt? Du triffst sie auf dem Weg."))))) },
        h("span", { class: `gface ${look.id}` }, portrait(look)), h("span", null, h("b", null, knows ? `${hero.name} ${hero.zeichen}` : "???"), heartRow(knows ? G.hearts(ctx.game, id, w) : 0)))),
    h("div", { class: "gframe" }, scroller, card)),
  !painted(look, "karte") && h("p", { class: "soft ghint" }, tr("Die Bilder dieser Welt sind noch nicht gemalt. Spielen kannst du sie schon.")),
  worlds.length === ctx.maps.length && ctx.words.length > ctx.maps.length * G.LESSONS * G.SIZE + 20 && w === worlds.length - 1 && h("p", { class: "soft ghint" }, tr("Weitere Welten kommen später. Alle Wörter findest du schon jetzt bei den Karteikarten."))];
}

// ---- A level ----
function play(ctx, w, l, worlds) {
  const [kind] = orderOf(ctx, w)[l], world = worlds[w], words = G.levelWords(world, orderOf(ctx, w)[l]), pool = world.flat(), look = ctx.maps[w];
  const asked = G.questions(kind, words, pool, ctx.weak), talk = ctx.story && { treffen: look.begegnung, reden: look.gespraech, date: look.date }[kind];
  const first = [], whole = asked.length + (talk?.length || 0); // first: whether each first try was right
  const fill = h("i"), bar = h("div", { class: "bar gbar" }, fill), stage = h("div", { class: "gstage" }), counter = h("span", { class: "num" });
  const tune = () => (kind === "hoeren" ? K.stop() : K.music(song(w, kind === "date" ? "date" : "karte"))); // silence where you have to listen
  const el = h("div", { id: "game", class: `w${w + 1}` }, view(look, look.innen === l ? "innen" : "karte", "gback"),
    h("div", { class: "gtop" }, iconBtn("cross", tr("Zurück zur Karte"), leave, "round"), h("div", { class: "gname" }, h("small", null, tr("Level {n}", { n: l + 1 }), " · ", KIND()[kind]), h("h2", null, levelName(ctx, w, l))), bar, counter, kind !== "hoeren" && musicBtn(ctx, tune)), stage);
  look.farbe.forEach((c, i) => el.style.setProperty(`--g${i + 1}`, c));
  let keys = null, sound = false, gone = false;
  const count = () => { fill.style.width = `${(first.length / whole) * 100}%`; counter.textContent = `${first.length} / ${whole}`; };
  const onKey = (e) => {
    if (!el.isConnected) { removeEventListener("keydown", onKey); return; }
    if (document.querySelector("dialog[open]")) return; // Escape closes only the dialog
    if (e.isComposing || e.keyCode === 229) return; // Escape here ends the input of a Japanese or Chinese word
    if (e.key === "Escape") { leave(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (keys?.(e)) e.preventDefault();
  };
  addEventListener("keydown", onKey);
  function leave() { gone = true; removeEventListener("keydown", onKey); el.remove(); ctx.close(); requestAnimationFrame(() => { if (document.activeElement === document.body) document.querySelectorAll(".gnode")[l]?.focus({ preventScroll: true }); }); }
  const show = (...kids) => { keys = null; stage.replaceChildren(...kids.filter(Boolean)); stage.scrollTop = 0; hold(); };
  /** Drawing takes the pressed button away. The focus goes to what is new, so that it is read out and Tab goes on from there. */
  const hold = () => { if (document.activeElement !== document.body) return; const to = stage.querySelector("h1, h2, .gscene"); if (to) { to.tabIndex = -1; to.focus({ preventScroll: true }); } };
  let drawn = 0; // when the answers appeared
  /** The second click of a double click on "Weiter" is no answer. */
  const slip = (e) => e.detail > 1 || (e.detail === 1 && performance.now() - drawn < 300);
  const go = (text, next) => { const b = btn(text, next, "main big"); queueMicrotask(() => { if (b.isConnected) keys = (e) => (e.key === "Enter" || e.key === " ") && !document.activeElement?.closest("button:not(:disabled), a, input:not(:disabled)") && (next(), true); }); return b; };
  const pinyin = ctx.script === "pinyin", quiet = ctx.script === "zeichen";
  const wordText = (x) => h("span", { class: "gw", lang: pinyin && x.reading ? ctx.readsAs(ctx.reads(x.reading, x.front)) : ctx.lang }, pinyin && x.reading ? ctx.reads(x.reading, x.front) : x.front, !pinyin && !quiet && x.reading && ctx.reads(x.reading, x.front) !== x.front && h("small", { lang: ctx.readsAs(ctx.reads(x.reading, x.front)) }, ctx.reads(x.reading, x.front)));
  const hear = (x) => iconBtn("sound", tr("Vorlesen"), () => ctx.speak(x.front), "round");

  /** New words to look at, five at a time, before they are asked. */
  const look5 = (group, next) => show(h("div", { class: "gpaper" }, h("h2", null, tr("Schau sie dir an")), h("p", { class: "soft" }, tr("Gleich wirst du danach gefragt.")),
    h("div", { class: "gnew" }, group.map((x) => h("div", { class: "row" }, h("div", { class: "grow" }, h("h3", null, wordText(x)), h("p", { class: "soft" }, x.back)), ctx.lang && hear(x)))), go(tr("Kann losgehen"), next)));

  function ask(q, again, done) {
    const { word } = q, how = q.how === "hoeren" && !sound ? "lesen" : q.how, begun = !again;
    const mark = (right) => { if (begun) { first.push(right); ctx.rate(word, right ? "right" : "wrong"); count(); } };
    const title = { wort: tr("Was bedeutet das?"), bedeutung: tr("Wie heißt das Wort?"), hoeren: tr("Was hörst du?"), lesen: tr("Was bedeutet das?"), schreiben: tr("Schreib das Wort") }[how];
    const shownWord = how === "hoeren" ? btn(icon("sound"), () => ctx.speak(word.front), "ghear", { "aria-label": tr("Noch einmal hören") })
      : how === "lesen" ? h("p", { class: "gask", lang: word.reading ? ctx.readsAs(ctx.reads(word.reading, word.front)) : ctx.lang }, ctx.reads(word.reading, word.front) || word.front) : how === "wort" ? h("p", { class: "gask" }, wordText(word)) : h("p", { class: "gask back" }, word.back);
    shownWord.id = "gword";
    const verdict = h("div", { class: "gverdict", role: "status" });
    const end = (right, close = false) => {
      ctx.answered();
      mark(right);
      K.effect(right ? "richtig" : "falsch");
      if (ctx.lang && how !== "hoeren") ctx.speakQuiet(word.front);
      verdict.replaceChildren(h("p", null, h("b", null, close ? tr("Fast richtig") : right ? tr("Richtig") : tr("Leider falsch")), " ", h("span", { lang: ctx.lang }, word.front), word.reading ? ` · ${ctx.reads(word.reading, word.front)}` : "", " · ", word.back), go(tr("Weiter"), () => done(right)));
      verdict.className = `gverdict ${right ? "yes" : "no"}`;
      if (right && begun) burst(verdict);
      verdict.scrollIntoView({ block: "nearest" });
    };
    if (how === "schreiben") {
      const field = h("input", { autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-label": tr("Deine Antwort"), placeholder: ctx.hint(word) });
      const form = h("form", { class: "quick", onsubmit: (e) => { e.preventDefault(); if (!field.value.trim() || field.disabled) return; field.disabled = true; form.querySelector("button").disabled = true; const result = ctx.check(field.value.trim(), word, worlds.slice(0, w + 1).flat(2)); end(result !== "wrong", result === "almost"); } }, field, h("button", { class: "main" }, tr("Prüfen")));
      show(h("div", { class: "gpaper" }, h("h2", { "aria-describedby": "gword" }, title), shownWord, form, verdict));
      field.focus();
      return;
    }
    const options = q.choices.map((c, i) => btn([h("kbd", { "aria-hidden": "true" }, String(i + 1)), how === "bedeutung" ? wordText(c) : h("span", { class: "gw" }, c.back)], (e) => { if (!slip(e)) pick(i); }, "gopt"));
    const pick = (i) => {
      if (options[i].disabled) return;
      const right = q.choices[i] === word;
      options.forEach((o, n) => { o.disabled = true; if (q.choices[n] === word) o.classList.add("yes"); });
      if (!right) options[i].classList.add("no");
      end(right);
    };
    show(h("div", { class: "gpaper" }, h("h2", { "aria-describedby": "gword" }, title), shownWord, h("div", { class: "gopts" }, options), verdict));
    drawn = performance.now();
    keys = (e) => { const i = Number(e.key) - 1; return options[i] ? (pick(i), true) : false; };
    if (how === "hoeren") ctx.speakQuiet(word.front);
  }
  /** Ask all; what was wrong comes once more at the end, without counting again. */
  function round(list, done) {
    const queue = list.map((q) => [q, false]);
    const next = () => {
      if (gone) return;
      const item = queue.shift();
      if (!item) { done(); return; }
      ask(item[0], item[1], (right) => { if (!right) queue.push([{ ...item[0], choices: G.shuffle(item[0].choices) }, true]); next(); });
    };
    next();
  }
  const talking = () => (talk ? scene(kind, talk, () => finish()) : finish());
  function wordsPart() {
    if (kind !== "neu") { round(asked, talking); return; }
    const packs = G.groups(asked), next = () => { const pack = packs.shift(); if (!pack) { finish(); return; } look5(pack.map((q) => q.word), () => round(pack, next)); };
    next();
  }

  // ---- A scene: her picture changes with the line ----
  function scene(sort, steps, done) {
    const hero = look.figur, own = (reading) => (pinyin ? ctx.readsAs(reading) : ctx.lang);
    const girl = h("div", { class: `ggirl ${look.id}` }), name = h("b", { class: "gwho" }, hero.name), text = h("div", { class: "gsay", "aria-live": "polite" }), foot = h("div", { class: "gfoot" });
    const love = h("span", { class: "glove" }, heartRow(met(ctx, w) ? G.hearts(ctx.game, ctx.id, w) : 0));
    const pose = (p, move) => {
      const file = hero.posen?.includes(p) ? p : "";
      if (girl.dataset.file !== file) { girl.dataset.file = file; const img = portrait(look, hero.name, file); girl.append(img); const old = [...girl.children].slice(0, -1); setTimeout(() => old.forEach((x) => x.remove()), 260); }
      girl.classList.remove("hop", "shy");
      void girl.offsetWidth;
      if (move) girl.classList.add(move);
    };
    const speech = (x, plain) => {
      const back = h("p", { class: "gmean" }, said(x)), kids = [];
      if (x.satz) {
        const reading = ctx.reads(x.lesung, x.satz);
        kids.push(h("p", { class: "gzh", lang: reading ? own(reading) : ctx.lang }, (pinyin && reading) || x.satz), !pinyin && !quiet && reading && h("p", { class: "gpin", lang: ctx.readsAs(reading) }, reading));
        if (!plain) { back.hidden = true; kids.push(btn(tr("Übersetzen"), (e) => { back.hidden = false; e.target.remove(); }, "peek")); }
      }
      text.replaceChildren(...kids.filter(Boolean), back);
      if (x.satz) ctx.speakQuiet(x.satz);
    };
    const box = h("div", { class: "gbox" }, h("div", { class: "gline" }, name, h("span", { class: "grow" }), iconBtn("sound", tr("Vorlesen"), () => box.dataset.say && ctx.speak(box.dataset.say), "quiet round"), love), text, foot);
    // The scene begins on the map, right where the learner's figure stands, and goes in from there.
    const [x, y] = look.weg.filter((p) => p[2])[l], here = !calm() && h("div", { class: "gnear", onanimationend: (e) => e.target.remove() }, view(look, "karte", "gpic"));
    if (here) here.style.transformOrigin = `${(x / W) * 100}% ${(y / H) * 100}%`;
    const page = h("div", { class: "gscene" }, view(look, sort, "gpic"), girl, here, box);
    show(page);
    const say = (line, plain) => { box.dataset.say = line.satz || ""; box.classList.toggle("mute", !line.satz); speech(line, plain); };
    const meeting = sort === "treffen" ? [...look.treffen] : [];
    const intro = () => { const line = meeting.shift(); if (!line) { if (steps.length) one(0); else done(); return; } pose(line.pose); say(line, true); foot.replaceChildren(go(tr("Weiter"), intro)); hold(); };
    function one(n) {
      const step = steps[n];
      if (gone) return;
      if (!step) { done(); return; }
      let tried = false;
      pose(step.pose);
      say(step, false);
      const answers = G.shuffle(step.antworten.map((a, i) => [a, i === 0])), buttons = answers.map(([[a, sound]], i) => btn([h("kbd", { "aria-hidden": "true" }, String(i + 1)), h("span", { class: "gw", lang: sound ? own(ctx.reads(sound, a)) : ctx.lang }, (pinyin && ctx.reads(sound, a)) || a, !pinyin && !quiet && sound && h("small", { lang: ctx.readsAs(ctx.reads(sound, a)) }, ctx.reads(sound, a)))], (e) => { if (!slip(e)) pick(i); }, "gopt"));
      const pick = (i) => {
        const [[answer], right] = answers[i];
        if (buttons[i].disabled) return;
        ctx.answered();
        if (!tried) { first.push(right); count(); tried = true; }
        if (!right) { buttons[i].disabled = true; buttons[i].classList.add("no"); pose("verwirrt", "shy"); K.effect("falsch"); hint.textContent = tr("{name} schaut dich fragend an. Versuch es noch einmal.", { name: hero.name }); return; }
        K.effect("herz");
        ctx.speakQuiet(answer);
        pose(step.danach.pose, "hop");
        burst(girl, HEART);
        say(step.danach, true);
        foot.replaceChildren(go(tr("Weiter"), () => one(n + 1)));
        hold();
      };
      const hint = h("p", { class: "ghintline", role: "status" }, tr("Was sagst du?"));
      foot.replaceChildren(hint, h("div", { class: "gopts" }, buttons));
      drawn = performance.now();
      hold();
      keys = (e) => { const i = Number(e.key) - 1; return buttons[i] ? (pick(i), true) : false; };
    }
    intro();
  }

  function finish() {
    const right = first.filter(Boolean).length, key = G.key(ctx.id, w, l, orderOf(ctx, w)), before = ctx.game[key], { got, later, entry } = G.result(before, right, whole, ctx.today());
    const felt = G.hearts(ctx.game, ctx.id, w);
    ctx.game[key] = entry;
    ctx.save();
    const passed = got >= G.PASS, more = l < G.LAST ? l + 1 : null, open = more !== null && G.levelOpen(ctx.game, ctx.id, w, more, orderOf(ctx, w)), note = passed && ctx.story && look.zettel[l];
    const hearts = G.hearts(ctx.game, ctx.id, w), grown = met(ctx, w) && hearts > felt;
    const nextWorld = l === G.LAST && passed && worlds[w + 1];
    const big = h("div", { class: "gresult", role: "img", "aria-label": tr("{n} von 3 Sternen", { n: got }) }, [1, 2, 3].map((i) => star(i <= got)));
    const on = () => { if (nextWorld) { shown[ctx.id] = w + 1; } else if (open) at[`${ctx.id}:${w}`] = l; leave(); if (open && !nextWorld) requestAnimationFrame(() => requestAnimationFrame(() => { const node = document.querySelectorAll(".gnode")[more]; node?.click(); node?.focus({ preventScroll: true }); })); };
    const paper = () => { show(h("div", { class: "gpaper gend" }, big, h("h1", null, got === 3 ? tr("Perfekt behalten") : passed ? tr("Geschafft") : tr("Fast")), h("p", { class: "soft" }, tr("{a} von {b} gleich beim ersten Mal richtig", { a: right, b: whole })),
      entry.stars < G.PASS && h("p", null, tr("Für das nächste Level brauchst du zwei Sterne. Die falschen Wörter kommen jetzt öfter dran.")), later && h("p", null, tr("Den dritten Stern gibt es, wenn du es an einem anderen Tag noch weißt.")),
      note && h("p", { class: "gnote" }, said(note)), grown && h("p", { class: "ggrown" }, heartRow(hearts), " ", tr("{name} mag dich jetzt noch mehr.", { name: look.figur.name })),
      h("div", { class: "line" }, btn(tr("Noch einmal"), () => { gone = true; removeEventListener("keydown", onKey); el.remove(); play(ctx, w, l, worlds); }), kind === "date" && passed && talk && btn(tr("Steckbrief"), () => sheet(ctx, w)), go(nextWorld ? tr("Nächste Welt") : tr("Weiter"), on)))); K.effect(passed ? "geschafft" : "fast"); if (passed) burst(big, STAR); };
    if (kind === "date" && passed && talk) { // the evening ends with what she has never told anyone
      show(h("div", { class: "gpaper gsheet" }, sheetBody(ctx, w), go(tr("Weiter"), paper)));
      return;
    }
    paper();
  }

  count();
  ctx.open(el);
  tune();
  const start = () => {
    if (gone) return;
    if (ctx.story && kind !== "treffen" && l === 0 && meetsAt(ctx, w) === 0) { scene("treffen", [], wordsPart); return; }
    if (talk) { const before = { treffen: tr("Da vorn wartet jemand. Was weißt du noch vom Weg?"), reden: tr("Erst ein paar Wörter zum Warmwerden."), date: tr("Ein paar Wörter, dann beginnt der Abend.") }[kind];
      show(h("div", { class: "gpaper gend" }, h("h1", null, levelName(ctx, w, l)), h("p", null, before), go(tr("Los"), wordsPart))); return; }
    wordsPart();
  };
  ctx.hasVoice().then((yes) => { sound = yes; start(); });
}

/** Small sparks or hearts for a good answer. */
function burst(el, shape = STAR) {
  if (calm()) return;
  const box = h("span", { class: "gburst", "aria-hidden": "true" });
  for (let i = 0; i < 9; i++) {
    const s = svg("svg", { viewBox: "0 0 24 24" }, svg("path", { d: shape }));
    const turn = (i / 9) * Math.PI * 2;
    s.style.setProperty("--x", `${Math.cos(turn) * (60 + (i % 3) * 24)}px`);
    s.style.setProperty("--y", `${Math.sin(turn) * (44 + (i % 3) * 18) - 24}px`);
    box.append(s);
  }
  el.append(box);
  setTimeout(() => box.remove(), 900);
}

// ---- Character sheet ----
function sheetBody(ctx, w) {
  const look = ctx.maps[w], f = look.figur, word = ctx.words.find((x) => x.front === f.wort);
  const fact = (name, text) => h("div", null, h("dt", null, name), h("dd", null, text));
  const traits = [tr("Wärme"), tr("Humor"), tr("Mut"), tr("Geduld"), tr("Romantik")];
  const el = h("div", { class: "gperson" },
    h("div", { class: `gportrait ${look.id}` }, portrait(look, f.name)),
    h("div", null, h("h1", null, f.name, " ", h("span", { lang: ctx.lang }, f.zeichen)), h("p", { class: "gjob" }, [f.alter, said(f.beruf), said(f.art)].join(" · ")), heartRow(G.hearts(ctx.game, ctx.id, w)), h("p", null, said(f.text)),
      h("div", { class: "gtraits" }, traits.map((t, i) => { const bar = h("i"); bar.style.width = `${f.werte[i] * 20}%`; return h("div", { role: "img", "aria-label": tr("{name}: {n} von 5", { name: t, n: f.werte[i] }) }, h("span", null, t), h("span", { class: "gtrait" }, bar)); })),
      h("dl", null, fact(tr("Mag"), said(f.mag)), fact(tr("Mag nicht"), said(f.magnicht)), fact(tr("Traum"), said(f.traum)), fact(tr("Spricht"), said(f.spricht)), fact(tr("Geheimnis"), said(f.geheimnis)), word && fact(tr("Ihr Wort"), `${[word.front, ctx.reads(word.reading, word.front)].filter(Boolean).join(" ")}, ${word.back}`)),
      h("blockquote", null, said(f.schluss))));
  el.style.setProperty("--who", f.farbe);
  el.style.setProperty("--bg1", f.grund[0]);
  el.style.setProperty("--bg2", f.grund[1]);
  return el;
}
function sheet(ctx, w) {
  const dlg = document.getElementById("dialog");
  dlg.classList.add("gdialog");
  dlg.addEventListener("close", () => dlg.classList.remove("gdialog"), { once: true });
  dlg.replaceChildren(h("h2", { id: "dialog-title" }, tr("Steckbrief")), sheetBody(ctx, w), h("div", { class: "foot" }, btn(tr("Schließen"), () => dlg.close(), "main")));
  dlg.showModal();
  dlg.scrollTop = 0; // the focus is on the button at the bottom
}
