// The lo-fi player: six recorded songs (lofi-*.ogg) one after another, and background sounds that are computed here. It lives in the side bar
// and goes on while you change pages. The game's own music is silent meanwhile. It turns itself down while something is read aloud.
import { h, icon, iconBtn } from "./dom.mjs";
import { tr } from "./i18n.mjs";
import { CONTROLS, effect, giveWayTo, levelOf, USUAL } from "./klang.mjs";

export const TRACKS = ["regenfenster", "nachtzug", "lagerfeuer", "neonlicht", "nebelmorgen", "sonntag"];
export const NOISES = ["regen", "platte", "feuer"];
const NAMES = () => ({ regenfenster: tr("Regenfenster"), nachtzug: tr("Nachtzug"), lagerfeuer: tr("Lagerfeuer"), neonlicht: tr("Neonlicht"), nebelmorgen: tr("Nebelmorgen"), sonntag: tr("Sonntagskaffee") });
const NOISE_NAMES = () => ({ regen: tr("Regen"), platte: tr("Plattenknistern"), feuer: tr("Kaminfeuer") });
/** The song that suits a design, for as long as none was chosen. */
const SUITS = { regen: "regenfenster", bizarr: "nachtzug", westen: "lagerfeuer", neon: "neonlicht", nebel: "nebelmorgen" };

/** What was saved, made safe: { song, volume from 0 to 100, noises }. */
export function tuned(saved, design = "") {
  const it = saved && typeof saved === "object" ? saved : {};
  return { song: TRACKS.includes(it.song) ? it.song : SUITS[design] || TRACKS[0], volume: Number.isFinite(it.volume) ? Math.min(100, Math.max(0, Math.round(it.volume))) : 60,
    noises: NOISES.filter((x) => Array.isArray(it.noises) && it.noises.includes(x)) };
}
export const beside = (song, by) => TRACKS[(TRACKS.indexOf(song) + by + TRACKS.length) % TRACKS.length];
export const minutes = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––");

export const SECONDS = { regen: 16, platte: 7, feuer: 7 };
/** Rain on a window, a crackling record or a fire, as samples from -1 to 1 whose end runs into the beginning. */
export function noise(kind, rate, random = Math.random) {
  const seconds = SECONDS[kind], n = seconds * rate, seam = Math.round(rate / 2), out = new Float32Array(n + seam);
  if (kind === "regen") rain(out, rate, random); else crackle(out, kind, rate, random);
  for (let i = 0; i < seam; i++) { const t = (i / seam) * Math.PI / 2; out[i] = out[i] * Math.sin(t) + out[n + i] * Math.cos(t); }
  return out.subarray(0, n).map((x) => Math.max(-1, Math.min(1, x)));
}
/** Rain is not a hiss but thousands of single drops: far ones as a dull murmur that swells and fades, near ones on the pane, and now and then one that falls into a puddle. */
function rain(out, rate, random) {
  let b0 = 0, b1 = 0, b2 = 0, soft = 0, deep = 0, gust = 0, to = 0.5;
  for (let i = 0; i < out.length; i++) {
    const white = random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.099; b1 = 0.963 * b1 + white * 0.297; b2 = 0.57 * b2 + white * 1.053; // pink: less in the heights, as in nature
    soft += (b0 + b1 + b2 + white * 0.185 - soft) * Math.min(1, 9000 / rate);
    deep += (soft - deep) * Math.min(1, 900 / rate);
    if (i % rate === 0) to = random();
    gust += (to - gust) * (1.2 / rate);
    out[i] = (soft - deep) * (0.015 + 0.018 * gust);
  }
  const drop = (g, from, up, fade, rough) => {
    const at = Math.floor(random() * out.length), long = Math.min(out.length - at, Math.round(rate * fade * 6)), rise = Math.max(1, rate * 0.0004);
    let turn = random() * 6.28, dull = 0;
    for (let i = 0; i < long; i++) {
      turn += (2 * Math.PI * from * (1 + up * (i / long))) / rate;
      dull += (random() * 2 - 1 - dull) * 0.45;
      out[at + i] += g * Math.min(1, i / rise) * Math.exp(-i / (rate * fade)) * (Math.sin(turn) * (1 - rough) + dull * rough);
    }
  };
  const some = (each, make) => { for (let k = 0; k < (each * out.length) / rate; k++) make(); };
  some(420, () => drop(0.23 * random() ** 3, 1200 + 2600 * random(), 0, 0.0008 + 0.0018 * random(), 0.6)); // patter
  some(26, () => drop(0.12 + 0.45 * random() ** 3, 380 + 900 * random() ** 2, -0.15, 0.004 + 0.008 * random(), 0.35)); // on the pane
  some(2.2, () => drop(0.09 + 0.18 * random(), 700 + 900 * random(), 0.6, 0.012 + 0.014 * random(), 0.02)); // into a puddle
}
function crackle(out, kind, rate, random) {
  let deep = 0;
  for (let i = 0; i < out.length; i++) { const white = random() * 2 - 1; deep += (white - deep) * 0.015; out[i] = kind === "feuer" ? deep * 1.1 : white * 0.006; }
  // scratches and sparks: short sounds that die away
  const [each, loud, fade] = { platte: [9, 0.3, 0.0009], feuer: [11, 0.5, 0.0035] }[kind];
  for (let k = 0; k < each * SECONDS[kind]; k++) {
    const at = Math.floor(random() * out.length), g = loud * random() ** 3, long = Math.min(out.length - at, Math.round(rate * fade * 7));
    for (let i = 0; i < long; i++) out[at + i] += g * Math.exp(-i / (rate * fade)) * (random() * 2 - 1);
  }
}

// ---- Playing ----
let set = tuned(), save = () => {}, on = false, broken = false, gear = null, loaded = "", timer = 0, ui = null;
function machine() {
  if (gear) return gear;
  const ac = new AudioContext(), master = ac.createGain(), el = new Audio();
  master.gain.value = 0;
  master.connect(ac.destination);
  ac.createMediaElementSource(el).connect(master);
  el.addEventListener("ended", () => { if (on) choose(beside(set.song, 1)); });
  for (const type of ["timeupdate", "durationchange"]) el.addEventListener(type, showTime);
  return (gear = { ac, master, el, noises: new Map() });
}
const level = () => (!on ? 0 : (set.volume / 100) ** 1.6 * (globalThis.speechSynthesis?.speaking ? 0.2 : 1));
giveWayTo(() => on && set.volume > 0);
function follow() {
  if (gear) gear.master.gain.setTargetAtTime(level(), gear.ac.currentTime, 0.12);
}
function noises() {
  for (const kind of NOISES) {
    const wanted = on && set.noises.includes(kind), now = gear.noises.get(kind);
    if (wanted && !now) {
      const { ac, master } = gear, sides = kind === "regen" ? 2 : 1, buffer = ac.createBuffer(sides, SECONDS[kind] * ac.sampleRate, ac.sampleRate);
      const data = noise(kind, ac.sampleRate), half = data.length / 2;
      buffer.copyToChannel(data, 0);
      if (sides === 2) { buffer.copyToChannel(data.subarray(half), 1); buffer.copyToChannel(data.subarray(0, half), 1, half); } // other drops left than right
      const source = new AudioBufferSourceNode(ac, { buffer, loop: true });
      source.connect(master);
      source.start();
      gear.noises.set(kind, source);
    } else if (!wanted && now) { now.stop(); now.disconnect(); gear.noises.delete(kind); }
  }
}
async function load() {
  const { el } = gear, song = set.song;
  if (loaded === song && el.src) return true;
  loaded = song;
  try {
    const res = await fetch(`lofi-${song}.ogg`);
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    if (loaded !== song) return false; // another one was chosen in the meantime
    if (el.src) URL.revokeObjectURL(el.src);
    el.src = URL.createObjectURL(blob); // all of it at once, so that you can jump to any place
    broken = false;
    return true;
  } catch { if (loaded === song) { loaded = ""; broken = true; on = false; } return false; }
}
async function play() {
  on = true;
  const { ac, el } = machine();
  ac.resume().catch(() => {});
  clearInterval(timer);
  timer = setInterval(follow, 300);
  show();
  if (await load() && on) await el.play().catch(() => { on = false; });
  if (!on) halt();
  noises(); follow(); show();
}
function halt() {
  on = false;
  clearInterval(timer);
  if (!gear) return;
  follow();
  setTimeout(() => { if (!on) { gear.el.pause(); noises(); gear.ac.suspend().catch(() => {}); } }, 450); // fades out first
}
const toggle = () => { if (on) { halt(); show(); } else play(); };
function choose(song) { set.song = song; save({ ...set }); if (on) play(); else { show(); if (gear) load().then(show); } }

// ---- What you see: a line in the side bar and a sheet above it ----
const bars = () => h("span", { class: "beat", "aria-hidden": "true" }, h("i"), h("i"), h("i"));
function build() {
  const playBtn = (cls) => iconBtn("play", "", toggle, cls);
  const small = playBtn("quiet round rplay"), name = h("span", { class: "name" }), open = h("button", { type: "button", class: "ropen" }, h("span", { class: "rcover" }), h("span", { class: "rtext" }, name, h("small", null, "Lo-fi")), bars());
  const bar = h("div", { class: "radio", role: "group", "aria-label": "Lo-fi" }, open, small);
  const big = playBtn("main round rplay"), title = h("b"), note = h("small", { role: "status" }), now = h("span", { class: "num" }), all = h("span", { class: "num" });
  const seek = h("input", { type: "range", min: 0, max: 1000, value: 0, oninput: () => { const { el } = gear || {}; if (el?.duration) el.currentTime = (seek.value / 1000) * el.duration; else seek.value = 0; } });
  const volume = h("input", { type: "range", min: 0, max: 100, oninput: () => { set.volume = Number(volume.value); fill(volume); follow(); }, onchange: () => save({ ...set }) });
  const prev = iconBtn("slower", "", () => choose(beside(set.song, -1))), next = iconBtn("faster", "", () => choose(beside(set.song, 1)));
  const songs = h("div", { class: "rsongs", role: "group" }), extra = h("div", { class: "rnoises", role: "group" }), extraName = h("h3"), game = h("div");
  const sheet = h("section", { class: "panel rsheet", popover: "auto", "aria-label": "Lo-fi" },
    h("div", { class: "rhead rcover" }, h("div", { class: "rname" }, title, note), bars()),
    h("div", { class: "rtime" }, now, seek, all),
    h("div", { class: "rkeys" }, prev, big, next, h("label", { class: "rvolume" }, icon("sound"), volume)),
    songs, extraName, extra, game);
  open.popoverTargetElement = sheet;
  open.addEventListener("click", () => { ui.anchor = bar; });
  sheet.addEventListener("beforetoggle", (e) => { if (e.newState === "open") { inGame(); show(); requestAnimationFrame(place); } });
  sheet.addEventListener("toggle", (e) => { open.setAttribute("aria-expanded", String(e.newState === "open")); if (e.newState === "open") place(); });
  document.body.append(sheet);
  function place() { // it has its size only once it is open
    const at = ui.anchor.getBoundingClientRect(), style = sheet.style;
    if (ui.anchor !== bar) {
      style.left = `${Math.max(8, at.right - sheet.offsetWidth)}px`;
      style.bottom = `${Math.max(14, innerHeight - at.bottom - 8 - sheet.offsetHeight)}px`;
      return;
    }
    const side = at.right + 14 + sheet.offsetWidth < innerWidth;
    style.left = `${side ? at.right + 14 : Math.max(8, (innerWidth - sheet.offsetWidth) / 2)}px`;
    style.bottom = `${Math.min(side ? Math.max(14, innerHeight - at.bottom - 6) : innerHeight - at.top + 12, Math.max(14, innerHeight - 14 - sheet.offsetHeight))}px`;
  }
  /** The sounds of the game, for those who use it. */
  function inGame() { game.replaceChildren(...(ui.sound ? [h("h3", null, tr("Im Spiel")), ...soundRows(ui.sound), h("p", { class: "soft soundnote" }, tr("Solange Lo-fi läuft, schweigt die Musik des Spiels."))] : [])); }
  return { bar, sheet, small, big, name, open, title, note, now, all, seek, volume, prev, next, songs, extra, extraName, anchor: bar, sound: null };
}
const fill = (el) => el.style.setProperty("--full", `${((el.value - el.min) / (el.max - el.min)) * 100}%`);
function showTime() {
  if (!ui) return;
  const { currentTime = 0, duration = NaN } = loaded === set.song && gear ? gear.el : {};
  ui.now.textContent = minutes(currentTime);
  ui.all.textContent = minutes(duration);
  ui.seek.value = duration ? (currentTime / duration) * 1000 : 0;
  ui.seek.setAttribute("aria-valuetext", minutes(currentTime));
  fill(ui.seek);
}
const say = (el, text) => { el.setAttribute("aria-label", text); el.title = text; };
function show() {
  if (!ui) return;
  const names = NAMES(), here = names[set.song], focus = document.activeElement?.dataset.pick;
  for (const el of [ui.small, ui.big]) { el.replaceChildren(icon(on ? "pause" : "play")); say(el, on ? tr("Lo-fi anhalten") : tr("Lo-fi abspielen")); }
  for (const el of [ui.bar, ui.sheet]) { el.classList.toggle("on", on); el.dataset.song = set.song; }
  ui.name.textContent = ui.title.textContent = here;
  ui.note.textContent = broken ? tr("Das Lied lässt sich nicht abspielen.") : "";
  say(ui.open, tr("Lo-fi: Lieder und Klänge")); say(ui.prev, tr("Voriges Lied")); say(ui.next, tr("Nächstes Lied"));
  ui.seek.setAttribute("aria-label", tr("Stelle im Lied")); ui.volume.setAttribute("aria-label", tr("Lautstärke")); ui.songs.setAttribute("aria-label", tr("Lieder"));
  ui.volume.value = set.volume; fill(ui.volume);
  ui.songs.replaceChildren(...TRACKS.map((song) => h("button", { type: "button", "data-pick": song, "aria-pressed": String(song === set.song), onclick: () => { if (song === set.song) toggle(); else { on = true; choose(song); } } }, h("span", { class: "rcover", "data-song": song }), names[song])));
  ui.extraName.textContent = tr("Dazu im Hintergrund"); ui.extra.setAttribute("aria-label", tr("Dazu im Hintergrund"));
  ui.extra.replaceChildren(...NOISES.map((kind) => h("button", { type: "button", "data-pick": kind, "aria-pressed": String(set.noises.includes(kind)), onclick: () => {
    set.noises = NOISES.filter((x) => (x === kind) !== set.noises.includes(x));
    save({ ...set });
    if (on) noises();
    show();
  } }, NOISE_NAMES()[kind])));
  if (focus) ui.sheet.querySelector(`[data-pick=${focus}]`)?.focus();
  showTime();
  if (navigator.mediaSession && gear) { // the media keys and the little window of Windows
    navigator.mediaSession.metadata = new MediaMetadata({ title: here, artist: "Know What", album: "Lo-fi" });
    navigator.mediaSession.playbackState = on ? "playing" : "paused";
    for (const [key, act] of [["play", play], ["pause", () => { halt(); show(); }], ["previoustrack", () => choose(beside(set.song, -1))], ["nexttrack", () => choose(beside(set.song, 1))]]) navigator.mediaSession.setActionHandler(key, act);
  }
}
/** Music and effects of the game: a button that switches off and on, and how loud. sound: { settings, change(patch, keep) }, keep once the slider is let go. */
export function soundRows(sound) {
  return CONTROLS.map((name) => {
    const music = name === "gameMusic", title = music ? tr("Musik") : tr("Effekte"), level = () => levelOf(sound.settings, name);
    const slider = h("input", { type: "range", min: 0, max: 100, step: 5, "aria-label": title }), number = h("span", { class: "num soft" });
    const draw = () => {
      slider.value = level(); fill(slider);
      number.textContent = level() ? `${level()} %` : tr("Aus");
      mute.setAttribute("aria-checked", String(level() > 0));
    };
    const loud = (n, keep) => {
      sound.change({ [`${name}Off`]: !n, ...(n && { [name]: n }) }, keep);
      if (n && !music && keep) effect("richtig"); // so that one hears how loud it is
      draw();
    };
    const mute = iconBtn(music ? "instrument" : "sound", tr("{name} an oder aus", { name: title }), () => loud(level() ? 0 : sound.settings[name] || USUAL, true));
    mute.setAttribute("role", "switch");
    for (const type of ["input", "change"]) slider.addEventListener(type, () => loud(Number(slider.value), type === "change"));
    draw();
    return h("div", { class: "soundrow" }, mute, h("span", null, title), slider, number);
  });
}
/** Makes a button open the panel right below it. */
export function soundButton(el) {
  el.popoverTargetElement = ui.sheet;
  el.addEventListener("click", () => { ui.anchor = el; });
  return el;
}
/** The line for the side bar. It stays the same element, so the music goes on when the bar is drawn again. sound: the sounds of the game, see soundRows. */
export function radio(settings, keep, sound = null) {
  save = keep;
  if (!on) set = tuned(settings.radio, settings.design);
  ui ??= build();
  ui.sound = sound;
  show();
  return ui.bar;
}
