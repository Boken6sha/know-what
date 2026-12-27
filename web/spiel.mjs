// The learning game without its looks: worlds, levels, stars and questions.
// A world has five lessons and eleven levels; the last one is the date.
export const LESSONS = 5, SIZE = 15;
export const LEVELS = [ // kind and the lessons it is about, counted inside the world; a world with a story brings its own order
  ["neu", 0, 0], ["merken", 0, 0], ["neu", 1, 1], ["hoeren", 0, 1], ["neu", 2, 2], ["schreiben", 0, 2],
  ["neu", 3, 3], ["merken", 2, 3], ["neu", 4, 4], ["hoeren", 2, 4], ["alles", 0, 4],
];
export const LAST = LEVELS.length - 1;
export const PASS = 2; // stars needed to go on

/** Words split into worlds of five lessons. A short list of one's own becomes one world if it has at least 20 words. */
export function worldsOf(words, max) {
  const whole = LESSONS * SIZE, full = Math.min(max, Math.floor(words.length / whole));
  if (full) return Array.from({ length: full }, (_, w) => Array.from({ length: LESSONS }, (_, n) => words.slice(w * whole + n * SIZE, w * whole + (n + 1) * SIZE)));
  if (words.length < 20) return [];
  return [Array.from({ length: LESSONS }, (_, n) => words.slice(Math.round(n * words.length / LESSONS), Math.round((n + 1) * words.length / LESSONS)))];
}
export const levelWords = (world, [, from, to]) => world.slice(from, to + 1).flat();

// ---- Progress is kept as game["chinesisch:12"] = { stars, best, day }; day is when two stars were first reached. ----
// A level that was moved inside its world keeps the number it had, as a fourth value, and with it the stars.
export const key = (id, world, level, order = LEVELS) => `${id}:${world * LEVELS.length + (order[level][3] ?? level)}`;
export const starsOf = (game, id, world, level, order) => game[key(id, world, level, order)]?.stars || 0;
export const worldOpen = (game, id, world) => world === 0 || starsOf(game, id, world - 1, LAST) >= PASS;
export const levelOpen = (game, id, world, level, order) => (level === 0 ? worldOpen(game, id, world) : levelOpen(game, id, world, level - 1, order) && starsOf(game, id, world, level - 1, order) >= PASS);
/** The first level that still needs stars, or the date if all is done. */
export function nextLevel(game, id, world, order) {
  const n = LEVELS.findIndex((_, level) => starsOf(game, id, world, level, order) < PASS);
  return n < 0 ? LAST : n;
}
export const worldStars = (game, id, world) => LEVELS.reduce((sum, _, level) => sum + starsOf(game, id, world, level), 0);
/** Hearts grow with every star and are never lost: half of them for getting through, all of them for remembering. */
export const hearts = (game, id, world) => { const n = worldStars(game, id, world); return n === LEVELS.length * 3 ? 5 : Math.min(4, Math.floor(n / 6)); };

/** One star from half, two from three quarters. The third is for still knowing it on a later day. */
export function result(before, right, whole, today) {
  const share = whole ? right / whole : 0, kept = before?.day && before.day < today;
  const got = share >= 0.9 && kept ? 3 : share >= 0.75 ? 2 : share >= 0.5 ? 1 : 0;
  const stars = Math.max(before?.stars || 0, got);
  return { got, later: share >= 0.9 && !kept, entry: { stars, best: Math.max(before?.best || 0, Math.round(share * 100)), day: before?.day || (stars >= PASS ? today : "") } };
}

// ---- Questions. A word is { front, reading, back }. ----
export function shuffle(list, random = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
const senses = (word) => word.back.toLowerCase().replace(/\([^)]*\)/g, " ").split(/[,;/]/).map((x) => x.trim()).filter(Boolean);
/** Two words that could both be right must not stand next to each other. */
const alike = (a, b) => a.front === b.front || `${a.front}个` === b.front || a.front === `${b.front}个` || (a.reading && a.reading === b.reading) || a.back === b.back || senses(a).some((x) => senses(b).includes(x));
export function choicesFor(word, pool, random = Math.random, count = 4) {
  const out = [word];
  for (const x of shuffle(pool, random)) { if (out.length >= count) break; if (!out.some((y) => alike(x, y))) out.push(x); }
  return shuffle(out, random);
}
const ASK = { neu: ["wort"], merken: ["wort", "bedeutung"], hoeren: ["hoeren"], schreiben: ["schreiben"], treffen: ["wort", "bedeutung", "hoeren"], reden: ["bedeutung"], alles: ["wort", "bedeutung", "hoeren", "schreiben"], date: ["bedeutung"] };
const COUNT = { neu: SIZE, merken: 12, hoeren: 12, schreiben: 10, treffen: 10, reden: 6, alles: 20, date: 6 };
/** The questions of a level. weak(word) is higher for words that need it more; those come first. */
export function questions(kind, words, pool, weak = () => 0, random = Math.random) {
  const ask = ASK[kind];
  const picked = shuffle(words, random).map((w) => [weak(w), w]).sort(([a], [b]) => b - a).slice(0, COUNT[kind]).map(([, w]) => w);
  return (kind === "neu" ? picked : shuffle(picked, random)).map((word, i) => { const how = ask[i % ask.length], choices = how === "schreiben" ? [] : choicesFor(word, pool, random); return choices.length < 2 ? { how: "schreiben", word, choices: [] } : { how, word, choices }; }); // nothing to choose from: write it
}
/** New words come in small groups: look at them first, then answer. */
export const groups = (words, size = 5) => { const n = Math.max(1, Math.round(words.length / size)); return Array.from({ length: n }, (_, i) => words.slice(Math.round(i * words.length / n), Math.round((i + 1) * words.length / n))); };

/** The worlds of a story, ready to play: every line has its text and its reading. read(text) is for stories written without readings. */
export function told(worlds, read) {
  const line = (x) => ({ ...x, satz: x.satz ?? x.zh ?? "", lesung: x.lesung ?? (x.zh ? read(x.zh) : "") });
  const talk = (list) => list?.map((x) => ({ ...line(x), antworten: x.antworten.map((a) => (Array.isArray(a) ? a : [a, read(a)])), danach: line(x.danach) }));
  return worlds.map((w) => ({ ...w, treffen: w.treffen.map(line), begegnung: talk(w.begegnung), gespraech: talk(w.gespraech), date: talk(w.date) }));
}

/** Whether a sentence is made only of these words; used by the tests of the stories. */
export function madeOf(text, words) {
  const known = new Set(words);
  return text.split(/[^\p{Script=Han}]+/u).filter(Boolean).every((part) => {
    const reach = [true];
    for (let i = 1; i <= part.length; i++) reach[i] = Array.from({ length: Math.min(5, i) }, (_, n) => n + 1).some((n) => reach[i - n] && known.has(part.slice(i - n, i)));
    return reach[part.length];
  });
}

// ---- The way on the map ----
/** A smooth line through points, as SVG path data. */
export const curve = (points) => points.map(([x, y], i) => {
  if (!i) return `M${x} ${y}`;
  const a = points[i - 2] || points[i - 1], b = points[i - 1], d = points[i + 1] || points[i];
  return `C${b[0] + (x - a[0]) / 6} ${b[1] + (y - a[1]) / 6} ${x - (d[0] - b[0]) / 6} ${y - (d[1] - b[1]) / 6} ${x} ${y}`;
}).join("");
/** The way in pieces: gaps are the places after which it goes on somewhere else (one number, a list, or -1 for none). */
export function pieces(way, gaps) {
  const cuts = [0, ...[gaps ?? []].flat().filter((n) => n >= 0).map((n) => n + 1), way.length];
  return cuts.slice(1).map((end, i) => way.slice(cuts[i], end)).filter((p) => p.length);
}
/** Things further away are smaller. */
export const near = (y) => 0.5 + (y / 1125) * 0.5;
