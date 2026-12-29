// Music and sounds of the learning game. The songs are recordings that run in a circle; the short sounds are computed here.
/** Per world one song for the map and one for the date: web/spiel/lied-<name>.ogg, cut so that the end runs into the beginning. */
export const SONGS = ["1-karte", "1-date", "2-karte", "2-date", "3-karte", "3-date"];
export const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// ---- Settings ----
/** The two controls: the name in the settings; "<name>Off" is true while it is switched off. */
export const CONTROLS = ["gameMusic", "gameEffects"], USUAL = 65;
/** How loud it is now, from 0 to 100. */
export const levelOf = (settings, name) => (settings[`${name}Off`] === true ? 0 : Number.isFinite(settings[name]) ? Math.min(100, Math.max(0, Math.round(settings[name]))) : USUAL);
let songs = USUAL / 100, sounds = USUAL / 100;
export function setSound(settings) {
  [songs, sounds] = CONTROLS.map((name) => levelOf(settings, name) / 100);
  if (out) out.room.gain.setTargetAtTime(sounds, out.ac.currentTime, 0.05);
  if (!songs) hush();
  else if (playing) follow();
  else if (wanted && onStage()) music(wanted); // switched on again
}

// ---- Playing ----
let out = null, playing = null, wanted = "", quiet = () => false;
/** The lo-fi player says here whether it is playing: then the song of the game goes on without a sound. */
export const giveWayTo = (other) => { quiet = other; };
function output() {
  if (out) return out;
  const Audio = globalThis.AudioContext;
  if (!Audio) return null;
  const ac = new Audio(), gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
  const limit = ac.createDynamicsCompressor();
  limit.connect(ac.destination);
  const master = gain(1, limit), echo = ac.createDelay(1), back = gain(0.32, echo), wet = gain(0.3, master);
  echo.delayTime.value = 0.31;
  echo.connect(back);
  echo.connect(wet);
  const room = gain(sounds, master); // the short sounds; the songs have a line of their own
  room.connect(echo);
  document.addEventListener("visibilitychange", () => (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}));
  out = { ac, master, room, gain };
  return out;
}

// voice: [wave, share, multiple of the pitch] per partial, attack, and how fast it fades
const VOICES = {
  zupf: { waves: [["triangle", 1, 1], ["sine", 0.35, 2], ["sine", 0.12, 3.01]], attack: 0.004, fade: 0.32 },
  tasten: { waves: [["sine", 1, 1], ["sine", 0.22, 2], ["sine", 0.06, 7]], attack: 0.006, fade: 0.45 },
  glocke: { waves: [["sine", 1, 1], ["sine", 0.3, 2.76], ["sine", 0.12, 5.4]], attack: 0.004, fade: 0.75 },
};
function sound({ midi, voice, g }, when, to) {
  const { ac } = out, env = ac.createGain(), { waves, attack, fade } = VOICES[voice], end = when + fade * 5;
  env.connect(to);
  env.gain.setValueAtTime(0, when);
  env.gain.linearRampToValueAtTime(g, when + attack);
  env.gain.setTargetAtTime(0, when + attack, fade);
  for (const [type, share, times] of waves) {
    const osc = ac.createOscillator(), part = ac.createGain();
    osc.type = type; osc.frequency.value = hertz(midi) * times; part.gain.value = share;
    osc.connect(part); part.connect(env); osc.start(when); osc.stop(end);
  }
}

const speaking = () => Boolean(globalThis.speechSynthesis?.speaking);
const onStage = () => Boolean(document.querySelector("#game, .gworld"));
function tick() {
  if (!onStage()) { if (++playing.away > 2) stop(); return; }
  playing.away = 0;
  follow();
}
const follow = () => playing.bus.gain.setTargetAtTime((quiet() ? 0 : speaking() ? 0.12 : 0.55) * songs, out.ac.currentTime, 0.12); // the voice comes first
/** Play a song from SONGS until another one, stop() or the end of the game. The same song simply goes on. */
export async function music(name) {
  wanted = SONGS.includes(name) ? name : "";
  if (!songs || !wanted) { hush(); return; }
  if (playing?.name === name || !output()) return;
  hush();
  if (out.ac.state !== "running") out.ac.resume().catch(() => {}); // before the first click the browser stays silent
  const mine = playing = { name, away: 0, bus: out.gain(0, out.master) };
  mine.timer = setInterval(tick, 200);
  try {
    const file = await fetch(`lied-${name}.ogg`);
    if (!file.ok) return; // no such recording: silence, not an error
    const buffer = await out.ac.decodeAudioData(await file.arrayBuffer());
    if (playing !== mine) return; // gone on in the meantime
    mine.source = new AudioBufferSourceNode(out.ac, { buffer, loop: true });
    mine.source.connect(mine.bus);
    mine.bus.gain.setValueAtTime(0, out.ac.currentTime); // comes in softly
    mine.source.start();
  } catch { /* a missing or broken recording must not stop the game */ }
}
export function stop() { wanted = ""; hush(); }
function hush() {
  if (!playing) return;
  const { bus, timer, source } = playing;
  clearInterval(timer);
  playing = null;
  bus.gain.cancelScheduledValues(out.ac.currentTime);
  bus.gain.setTargetAtTime(0, out.ac.currentTime, 0.18);
  setTimeout(() => { source?.stop(); bus.disconnect(); }, 1500);
}
export const nowPlaying = () => playing?.name || "";

// short sounds: [when, midi, gain]
export const EFFECTS = {
  richtig: ["glocke", [[0, 79, 0.13], [0.09, 84, 0.13]]],
  falsch: ["tasten", [[0, 58, 0.16], [0.13, 55, 0.14]]], // soft: nobody should be afraid of it
  herz: ["zupf", [[0, 76, 0.13], [0.08, 79, 0.13], [0.16, 83, 0.13]]],
  geschafft: ["glocke", [[0, 72, 0.14], [0.14, 76, 0.14], [0.28, 79, 0.14], [0.46, 84, 0.17]]],
  fast: ["tasten", [[0, 67, 0.14], [0.18, 64, 0.14]]],
};
export function effect(name) {
  if (!sounds || !output()) return;
  if (out.ac.state !== "running") out.ac.resume().catch(() => {});
  const [voice, notes] = EFFECTS[name], now = out.ac.currentTime + 0.01;
  for (const [t, midi, g] of notes) sound({ midi, voice, g }, now + t, out.room);
}
