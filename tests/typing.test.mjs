import test from "node:test";
import assert from "node:assert/strict";
import * as T from "../web/typing.mjs";

const ids = Object.keys(T.LAYOUTS);
/** Always the same "random" numbers. */
const dice = (seed = 7) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

test("every key has a finger, and rows have as many letters as keys", () => {
  for (const id of ids) {
    T.LAYOUTS[id].rows.forEach((row, i) => assert.equal([...row].length, [...T.LAYOUTS[id].shift[i]].length, `${id} ${i}`));
    for (const k of T.keyRows(id).flat()) assert.ok(k.base && k.shift && T.fingerOf[k.code], `${id} ${k.code}`);
  }
});

test("letters lead to the right finger, Shift to the other hand", () => {
  const fingers = (ch, id) => T.strokes(ch, id).map(T.fingersFor);
  assert.deepEqual(fingers("f", "de"), [["lI"]]);
  assert.deepEqual([fingers("z", "de"), fingers("z", "us")], [[["rI"]], [["lP"]]]);
  assert.deepEqual([fingers("F", "de"), fingers("J", "de")], [[["lI", "rP"]], [["rI", "lP"]]]);
  assert.deepEqual(fingers("@", "de"), [["lP", "rT"]]);
  assert.deepEqual(fingers("á", "es"), [["rP"], ["lP"]]);
  assert.deepEqual([fingers(" ", "us"), fingers("\n", "us")], [[["rT"]], [["rP"]]]);
  assert.deepEqual([T.strokes("é", "us"), T.strokes("中", "de"), T.strokes("´", "de")], [null, null, null]);
});

test("everything the app offers can be typed on every keyboard", () => {
  for (const id of ids) {
    const all = T.lessons(id);
    assert.equal(new Set(all.map((l) => l.id)).size, all.length);
    const texts = [...all.map((_, n) => T.lessonText(id, n, dice(n + 1))), T.wordsText(id, dice()), T.weakText(["r", "t"], id, dice()), ...T.STORIES[T.LAYOUTS[id].words].map(([, text]) => text)];
    for (const text of texts) {
      assert.ok(text.length >= 100 && !/ {2}|^ | $/.test(text), text);
      for (const ch of text) assert.ok(T.strokes(ch, id), `${id}: ${ch} in ${text.slice(0, 40)}`);
    }
    for (const [, text] of T.STORIES[T.LAYOUTS[id].words]) assert.deepEqual(T.prepareText(text, id), { text, dropped: 0 });
  }
});

test("a lesson only asks for keys that were taught, and for all new ones", () => {
  for (const id of ids) {
    const known = new Set([" "]);
    T.lessons(id).forEach((l, n) => {
      if (l.kind !== "keys") return;
      l.chars.forEach((ch) => known.add(ch));
      const text = T.lessonText(id, n, dice(n + 3));
      assert.deepEqual([...text].filter((ch) => !known.has(ch)), [], `${id} ${l.id}`);
      for (const ch of l.chars) assert.ok(text.includes(ch), `${id} ${ch}`);
    });
  }
});

test("own texts become typable", () => {
  assert.deepEqual(T.prepareText("  „Hallo“ –\u00a0ja…\r\n\r\n\t x  y ’s 中 ", "de"), { text: "\"Hallo\" - ja...\nx y 's", dropped: 1 });
  assert.deepEqual(T.prepareText("Ça va, Zoë?", "us"), { text: "Ca va, Zoe?", dropped: 0 });
  assert.equal(T.prepareText("中文", "de").text, "");
  const text = "wort ".repeat(200).trim() + " " + "x".repeat(500), cuts = T.pieces(text);
  assert.equal(cuts.map(([a, b]) => text.slice(a, b)).join(""), text);
  assert.ok(cuts.every(([a, b]) => b - a <= 210 && b > a));
  assert.deepEqual(T.pieces(""), []);
});

test("strict: only the right key leads on", () => {
  const run = T.newRun("ab");
  assert.equal(T.typeChar(run, "x", 0), false);
  assert.equal(T.typeChar(run, "y", 100), false);
  assert.equal(run.pos, 0);
  assert.equal(T.typeChar(run, "a", 200), true);
  T.backspace(run);
  assert.equal(run.pos, 1);
  T.typeChar(run, "b", 300);
  assert.deepEqual([run.marks, run.keys, T.result(run).accuracy], [["fixed", "right"], { a: [0, 1], b: [1, 0] }, 50]);
  assert.equal(T.typeChar(run, "c", 400), null);
});

test("free: mistakes stay until Backspace and still count", () => {
  const run = T.newRun("abc", false);
  T.typeChar(run, "a", 0); T.typeChar(run, "x", 1);
  assert.deepEqual([run.pos, run.marks], [2, ["right", "wrong"]]);
  T.backspace(run); T.backspace(run); T.typeChar(run, "a", 2); T.typeChar(run, "b", 3); T.typeChar(run, "c", 4);
  assert.deepEqual([run.marks, run.keys], [["right", "fixed", "right"], { a: [1, 0], b: [0, 1], c: [1, 0] }]);
  assert.equal(T.result(run).accuracy, 66.6);
});

test("speed: five letters are a word, breaks do not count", () => {
  const run = T.newRun("a".repeat(51));
  for (let i = 0; i < 51; i += 1) T.typeChar(run, "a", i * 200 + (i > 25 ? 60000 : 0));
  assert.equal(run.ms, 49 * 200 + 5000);
  const { wpm, seconds } = T.result(run);
  assert.deepEqual([wpm, seconds], [41, 15]);
  assert.deepEqual(T.result(T.newRun("abc")), { wpm: 0, accuracy: 100, seconds: 0, chars: 0 });
});

test("weak keys: enough tries, worst first, and they can recover", () => {
  assert.deepEqual(T.weakKeys({ r: [10, 5], t: [10, 9], a: [100, 1], z: [1, 1], " ": [1, 20], x: null }, "de"), ["t", "r"]);
  assert.deepEqual(T.weakKeys(undefined, "de"), []);
  let counts = { r: [20, 20] };
  for (let i = 0; i < 12; i += 1) counts = T.addKeys(counts, { r: [30, 0] });
  assert.deepEqual(T.weakKeys(counts, "de"), []);
});

test("the keyboard is recognised", () => {
  const map = (o) => new Map(Object.entries({ KeyA: "a", ...o }));
  assert.deepEqual([map({ KeyY: "z" }), map({ Semicolon: "ñ" }), map({ Backslash: "#" }), map({ KeyY: "y" })].map((m) => T.guessLayout(m, "de")), ["de", "es", "uk", "us"]);
  assert.deepEqual(["de", "en", "es"].map((l) => T.guessLayout(null, l)), ["de", "us", "es"]);
});

test("words are typed the way the keyboard can, and shown as they are", () => {
  assert.deepEqual(T.typable("xièxie", "de", "show", true), { type: "xiexie", show: [..."xièxie"] });
  assert.equal(T.typable("nǚ'ér", "de", "none", true).type, "nü'er");
  assert.equal(T.typable("lǜ", "us", "none", true).type, "lv");
  assert.deepEqual(T.typable("groß", "us"), { type: "gross", show: ["g", "r", "o", "ß", ""] });
  assert.equal(T.typable("mañana", "de").type, "manana");
  assert.deepEqual(T.typable("xièxie", "de", "none", true).show, [..."xiexie"]);
  assert.equal(T.typable("café", "de").type, "café");
  assert.equal(T.typable("café", "de", "none").show.join(""), "cafe");
  assert.equal(T.typable("mañana", "es", "none").type, "mañana");
  assert.equal(T.typable("pingüino", "us").type, "pinguino");
  assert.equal(T.vocabItem({ id: "a", front: "你好", reading: "nǐhǎo", back: "hallo" }, "de").word.show.join(""), "nihao");
  assert.equal(T.typable("привет", "de"), null);
  assert.equal(T.vocabItem({ id: "a", front: "爷爷", reading: "yéye", back: "Opa (väterlich)" }, "de").person, true);
  assert.equal(T.vocabItem({ id: "a", front: "爷爷", reading: "", back: "Opa" }, "de"), null);
});

test("a round of vocabulary shows every word first and then asks for each once", () => {
  const say = { one: ["{word} heißt {meaning}."], two: ["{word} heißt {meaning}, und {word2} heißt {meaning2}."], said: ["{word} heißt {meaning}. Das sagte {who}, und {who} heißt {whom}."] };
  const cards = [["谢谢", "xièxie", "danke"], ["爷爷", "yéye", "Opa (väterlich)"], ["好", "hǎo", "gut"], ["了", "le", "(schon passiert), fertig"], ["女儿", "nǚ'ér", "Tochter"], ["去", "qù", "gehen, hingehen"], ["", "", ""]].slice(0, 6)
    .map(([front, reading, back], i) => ({ id: `c${i}`, front, reading, back }));
  for (const id of ["de", "us", "uk", "es"]) for (let seed = 1; seed < 60; seed++) {
    let s = seed; const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const items = cards.map((c) => T.vocabItem(c, id)), v = T.vocabText(items, items.filter((x) => x.person), say, id, random);
    assert.equal(v.text.length, v.show.length);
    assert.ok([...v.text].every((ch) => T.strokes(ch, id)), v.text);
    assert.ok(!/ {2}|\{|undefined/.test(v.text), v.text);
    assert.equal(v.cuts.map(([a, b]) => v.text.slice(a, b)).join(""), v.text);
    const blanks = v.words.filter((w) => w.blank), first = Math.min(...blanks.map((w) => w.from));
    assert.deepEqual(blanks.map((w) => w.id).sort(), cards.map((c) => c.id));
    for (const c of cards) assert.ok(v.words.some((w) => w.id === c.id && w.to < first));
    assert.ok(v.cuts.every(([a, b]) => !(v.words.some((w) => !w.blank && w.from >= a && w.to <= b) && blanks.some((w) => w.from >= a && w.to <= b)))); // the answer is never on the same page
  }
});

test("slips from memory are judged as knowledge, not as typing", () => {
  const run = T.newRun("ab: yeye", true, new Set([4, 5, 6, 7])), word = { from: 4, to: 8 };
  for (const ch of "ab: ") T.typeChar(run, ch, 0);
  assert.equal(T.recalled(run, word), null);
  for (const ch of "xyeye") T.typeChar(run, ch, 0);
  assert.equal(T.recalled(run, word), "almost");
  assert.equal(T.result(run).accuracy, 100);
  assert.equal(run.keys.y, undefined);
});

test("words with signs or letters the keyboard lacks", () => {
  assert.equal(T.typable("ni ♥ ni", "de").type, "ni ni");
  assert.equal(T.typable("ni ♥", "de").type, "ni");
  assert.equal(T.typable("Øl", "de").type, "Ol");
  assert.equal(T.typable("Æble", "de").type, "Aeble");
  for (const x of ["ni ♥ ni", "Æble", " a  b "]) { const t = T.typable(x, "de"); assert.equal(t.type.length, t.show.length); }
});

test("Japanese is typed as Rōmaji, long vowels as one letter", () => {
  const word = (front, reading, id = "de") => { const w = T.vocabItem({ id: "a", front, reading, back: "x" }, id, false)?.word; return w && [w.type, w.show.join(""), w.type.length === w.show.length]; };
  for (const id of ["de", "us", "uk", "es"]) {
    assert.deepEqual(word("東京", "とうきょう", id), ["tokyo", "tōkyō", true]);
    assert.deepEqual(word("本屋", "ほんや", id), ["honya", "hon'ya", true]);
    assert.deepEqual(word("〜さん", "〜さん", id), ["san", "san", true]);
    assert.deepEqual(word("ありがとうございます", "ありがとう ございます", id), ["arigato gozaimasu", "arigatō gozaimasu", true]);
    assert.deepEqual(word("歯", "は", id), ["ha", "ha", true]);
  }
});

test("Italian accents: typed where the keyboard can, else only shown", () => {
  for (const id of ["de", "es"]) for (const ch of "àèéìòù") assert.equal(T.strokes(ch, id).length, 2, `${ch} ${id}`);
  const word = (front, id, accents) => T.vocabItem({ id: "a", front, reading: "", back: "x" }, id, accents).word;
  assert.equal(word("la città", "de").type, "la città");
  assert.deepEqual([word("la città", "us").type, word("la città", "us").show.join("")], ["la citta", "la città"]);
  assert.equal(word("la città", "es", false).show.join(""), "la citta");
  assert.equal(word("l'amico, l'amica", "de").type, "l'amico");
});

test("a word written in kana only is its own reading", () => {
  assert.equal(T.vocabItem({ id: 1, front: "ねこ", back: "Katze", reading: "" }, "de").word.type, "neko");
});
