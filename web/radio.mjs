// The lo-fi player: six recorded songs (lofi-*.ogg) one after another, and background sounds that are computed here. It lives in the side bar
// and goes on while you change pages. It gets out of the way of the game's music and turns itself down while something is read aloud.
import { h, icon, iconBtn } from "./dom.mjs";
import { tr } from "./i18n.mjs";
import { nowPlaying } from "./klang.mjs";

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

/** A few seconds of rain, a crackling record or a fire, as samples from -1 to 1 whose end runs into the beginning. */
export function noise(kind, rate, random = Math.random) {
  const seconds = 7, n = seconds * rate, seam = Math.round(rate / 2), out = new Float32Array(n + seam);
  let low = 0, deep = 0, slow = 0;
  for (let i = 0; i < out.length; i++) {
    const white = random() * 2 - 1;
    low += (white - low) * 0.32; deep += (white - deep) * 0.015; slow += (low - slow) * 0.04;
    out[i] = kind === "regen" ? (low - slow) * 0.42 : kind === "feuer" ? deep * 1.1 : white * 0.006;
  }
  // drops, scratches and sparks: short sounds that die away
  const [each, loud, fade] = { regen: [95, 0.16, 0.004], platte: [9, 0.3, 0.0009], feuer: [11, 0.5, 0.0035] }[kind];
  for (let k = 0; k < each * seconds; k++) {
    const at = Math.floor(random() * out.length), g = loud * random() ** 3, pitch = kind === "regen" ? 1800 + random() * 2600 : 0, long = Math.min(out.length - at, Math.round(rate * fade * 7));
    for (let i = 0; i < long; i++) out[at + i] += g * Math.exp(-i / (rate * fade)) * (pitch ? Math.sin((i / rate) * pitch * 2 * Math.PI) : random() * 2 - 1);
  }
  for (let i = 0; i < seam; i++) { const t = (i / seam) * Math.PI / 2; out[i] = out[i] * Math.sin(t) + out[n + i] * Math.cos(t); }
  return out.subarray(0, n).map((x) => Math.max(-1, Math.min(1, x)));
}

// ---- Playing ----
let set = tuned(), save = () => {}, on = false, away = false, broken = false, gear = null, loaded = "", timer = 0, ui = null;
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
const level = () => (!on || away ? 0 : (set.volume / 100) ** 1.6 * (globalThis.speechSynthesis?.speaking ? 0.2 : 1));
const inGame = () => Boolean(nowPlaying() || document.querySelector("#game"));
function follow() {
  if (!gear) return;
  const { ac, master, el } = gear, was = away;
  away = inGame();
  master.gain.setTargetAtTime(level(), ac.currentTime, 0.12);
  if (away !== was) { if (away) setTimeout(() => away && el.pause(), 500); else if (on) el.play().catch(() => {}); }
}
function noises() {
  for (const kind of NOISES) {
    const wanted = on && set.noises.includes(kind), now = gear.noises.get(kind);
    if (wanted && !now) {
      const { ac, master } = gear, data = noise(kind, ac.sampleRate), buffer = ac.createBuffer(1, data.length, ac.sampleRate);
      buffer.copyToChannel(data, 0);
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
  if (await load() && on && !away) await el.play().catch(() => { on = false; });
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
  const small = playBtn("quiet round rplay"), name = h("span", { class: "name" }), open = h("button", { type: "button", class: "ropen", onclick: () => (sheet.matches(":popover-open") ? sheet.hidePopover() : up()) }, h("span", { class: "rcover" }), h("span", { class: "rtext" }, name, h("small", null, "Lo-fi")), bars());
  const bar = h("div", { class: "radio", role: "group", "aria-label": "Lo-fi" }, open, small);
  const big = playBtn("main round rplay"), title = h("b"), note = h("small", { role: "status" }), now = h("span", { class: "num" }), all = h("span", { class: "num" });
  const seek = h("input", { type: "range", min: 0, max: 1000, value: 0, oninput: () => { const { el } = gear || {}; if (el?.duration) el.currentTime = (seek.value / 1000) * el.duration; else seek.value = 0; } });
  const volume = h("input", { type: "range", min: 0, max: 100, oninput: () => { set.volume = Number(volume.value); fill(volume); follow(); }, onchange: () => save({ ...set }) });
  const prev = iconBtn("slower", "", () => choose(beside(set.song, -1))), next = iconBtn("faster", "", () => choose(beside(set.song, 1)));
  const songs = h("div", { class: "rsongs", role: "group" }), extra = h("div", { class: "rnoises", role: "group" }), extraName = h("h3");
  const sheet = h("section", { class: "panel rsheet", popover: "auto", "aria-label": "Lo-fi" },
    h("div", { class: "rhead rcover" }, h("div", { class: "rname" }, title, note), bars()),
    h("div", { class: "rtime" }, now, seek, all),
    h("div", { class: "rkeys" }, prev, big, next, h("label", { class: "rvolume" }, icon("sound"), volume)),
    songs, extraName, extra);
  sheet.addEventListener("toggle", (e) => open.setAttribute("aria-expanded", String(e.newState === "open")));
  document.body.append(sheet);
  function up() {
    show();
    sheet.showPopover();
    const at = bar.getBoundingClientRect(), side = at.right + 14 + sheet.offsetWidth < innerWidth;
    sheet.style.left = `${side ? at.right + 14 : Math.max(8, (innerWidth - sheet.offsetWidth) / 2)}px`;
    sheet.style.bottom = `${side ? Math.max(14, innerHeight - at.bottom - 6) : innerHeight - at.top + 12}px`;
  }
  return { bar, sheet, small, big, name, open, title, note, now, all, seek, volume, prev, next, songs, extra, extraName };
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
/** The line for the side bar. It stays the same element, so the music goes on when the bar is drawn again. */
export function radio(settings, keep) {
  save = keep;
  if (!on) set = tuned(settings.radio, settings.design);
  ui ??= build();
  show();
  return ui.bar;
}
