import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as L from "../web/logic.mjs";

const T = "2026-12-22";
const state = (over) => L.normalise(over);

test("days across month, year and clock change", () => {
  assert.equal(L.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(L.daysBetween("2027-03-27", "2027-03-29"), 2);
  assert.equal(L.monday(T), "2026-12-21");
  assert.equal(L.monday("2026-12-27"), "2026-12-21");
});

test("better grades give longer intervals", () => {
  let card = L.rate(L.newCard("a", "b"), 2, T);
  assert.equal(card.due, "2026-12-24");
  for (let i = 0; i < 5; i++) {
    const [hard, good, easy] = [1, 2, 3].map((g) => L.rate(card, g, T).interval);
    assert.ok(card.interval < hard && hard < good && good < easy);
    card = L.rate(card, 2, T);
  }
  for (let i = 0; i < 5; i++) card = L.rate(card, 3, T);
  assert.equal(card.interval, 365);
});

test("a forgotten card is due again today, ease has a floor", () => {
  let card = L.rate(L.newCard("a", "b"), 3, T);
  for (let i = 0; i < 20; i++) card = L.rate(card, 0, T);
  assert.deepEqual([card.due, card.reps, card.lapses, card.ease], [T, 0, 1, 1.3]);
});

test("queue: due first, new cards limited per day", () => {
  const cards = [{ id: 1, deckId: "x", due: null }, { id: 2, deckId: "x", due: null }, { id: 3, deckId: "x", due: T },
    { id: 4, deckId: "x", due: "2026-12-23" }, { id: 5, deckId: "y", due: "2026-12-01" }];
  const s = state({ cards, settings: { newPerDay: 2 }, newSeen: { [T]: 1 } });
  assert.deepEqual(L.studyQueue(s, T).map((c) => c.id), [5, 3, 1]);
  assert.deepEqual(L.studyQueue(s, T, "x").map((c) => c.id), [3, 1]);
});

test("card list import", () => {
  const { cards, bad } = L.parseCards("la maison; das Haus\r\nle chat\tdie Katze\n\nl'eau - das Wasser\nkaputt\n; leer");
  assert.deepEqual(cards.map((c) => c.back), ["das Haus", "die Katze", "das Wasser"]);
  assert.deepEqual(bad, ["kaputt", "; leer"]);
});

test("plan spreads the work before the deadline", () => {
  const d = { id: "d", due: "2026-12-26", effort: 4 };
  const { blocks, rest } = L.planDeadline(state({ deadlines: [d] }), d, T);
  assert.equal(rest, 0);
  assert.deepEqual(blocks.map((b) => b.minutes), [60, 60, 60, 60]);
  assert.equal(blocks.at(-1).date, "2026-12-25");
});

test("plan respects the daily limit and reports what does not fit", () => {
  const d = { id: "d", due: "2026-12-24", effort: 5 };
  const s = state({ blocks: [{ date: T, minutes: 90, deadlineId: "" }] });
  const { blocks, rest } = L.planDeadline(s, d, T);
  assert.deepEqual(blocks, [{ date: T, minutes: 30 }, { date: "2026-12-23", minutes: 120 }]);
  assert.equal(rest, 150);
});

test("plan uses early free days when later ones are full", () => {
  const d = { id: "d", due: "2026-12-24", effort: 2 };
  const s = state({ blocks: [{ date: "2026-12-23", minutes: 120, deadlineId: "" }] });
  assert.deepEqual(L.planDeadline(s, d, T), { blocks: [{ date: T, minutes: 120 }], rest: 0 });
});

test("planning twice adds nothing, missed blocks are planned again", () => {
  const d = { id: "d", due: "2026-12-26", effort: 1 };
  const s = state({ blocks: [{ date: T, minutes: 60, deadlineId: "d" }] });
  assert.deepEqual(L.planDeadline(s, d, T).blocks, []);
  assert.equal(L.openMinutes(s, d, "2026-12-23"), 60);
  s.blocks[0].done = true;
  assert.equal(L.openMinutes(s, d, "2026-12-23"), 0);
});

test("due today is planned today, overdue is not planned", () => {
  const plan = (due) => L.planDeadline(state(), { id: "d", due, effort: 1 }, T).blocks;
  assert.deepEqual(plan(T), [{ date: T, minutes: 60 }]);
  assert.deepEqual(plan("2026-12-21"), []);
});

test("streak and pages per day", () => {
  assert.equal(L.streak(["2026-12-21", "2026-12-20", "2026-12-18"], T), 2);
  assert.equal(L.streak([T, T, "2026-12-21"], T), 2);
  assert.equal(L.streak([], T), 0);
  assert.equal(L.pagesPerDay({ status: "lese", pages: 300, page: 100, target: "2026-12-31" }, T), 20);
  assert.equal(L.pagesPerDay({ status: "lese", pages: 300, page: 290, target: "2026-12-01" }, T), 10);
});

test("broken or old data still opens", () => {
  assert.deepEqual(L.normalise(null), L.emptyState());
  assert.deepEqual(L.normalise({ cards: "x" }).cards, []);
});

test("changes from the window and from an agent are combined", () => {
  const base = state({ todos: [{ id: "a", title: "A" }, { id: "b", title: "B" }, { id: "c", title: "C" }, { id: "d", title: "D" }], reviews: { x: 1 } });
  const mine = structuredClone(base), theirs = structuredClone(base);
  mine.todos = [{ id: "a", title: "A mine" }, ...base.todos.slice(2), { id: "m", title: "new mine" }]; // b deleted
  mine.reviews = { x: 2 };
  theirs.todos = [{ id: "a", title: "A" }, { id: "b", title: "B" }, { id: "c", title: "C theirs" }, { id: "t", title: "new theirs" }]; // d deleted
  theirs.ideas = [{ id: "i", title: "Idea" }];
  const out = L.merge(base, mine, theirs);
  assert.deepEqual(out.todos.map((t) => t.title), ["A mine", "C theirs", "new theirs", "new mine"]);
  assert.deepEqual(out.ideas, theirs.ideas);
  assert.deepEqual(out.reviews, { x: 2 });
  assert.deepEqual(L.merge(base, base, theirs), theirs);
  assert.deepEqual(L.merge(base, mine, base), mine);
});

test("the idea prompt is filled and always fits into a link", () => {
  const id = "3f0c8f6e-6d0a-4c39-9f0e-2f6f5b0a1c11";
  const text = L.ideaPrompt({ id, title: "App für {notiz} $&", note: "Mit Fotos" });
  assert.match(text, /Idee: App für \{notiz\} \$&\nNotiz: Mit Fotos\n/);
  assert.ok(text.includes(id) && !/\{(idee|id)\}/.test(text));
  assert.ok(encodeURIComponent(text).length <= 1900);
  const long = L.ideaPrompt({ id, title: "Ä".repeat(20), note: "ö😀".repeat(3000) });
  assert.ok(encodeURIComponent(long).length <= 1900);
  assert.match(L.ideaPrompt({ id, title: "x", note: "" }), /Notiz: keine/);
  assert.equal(L.ideaPrompt({ id, title: "x", note: "y" }, "Kurz: {idee}"), "Kurz: x");
  assert.equal(L.ideaPrompt({ id, title: "x" }, "z".repeat(3000)), null);
});

test("typed answers", () => {
  const all = (want, wanted, ...typed) => typed.forEach((x) => assert.equal(L.checkAnswer(x, wanted), want, `${x} / ${wanted}`));
  all("right", "das Auto, der Wagen (ugs.)", "das auto", "Der Wagen", " das Auto,  der Wagen (ugs.) ");
  all("right", "¿Qué tal?", "qué tal");
  all("right", "l'école", "l’école");
  all("almost", "l'école", "l'ecole");
  all("right", "die Straße", "die strasse");
  all("almost", "die Straße", "die Strase");
  all("right", "süß, größer", "suess", "groesser");
  all("wrong", "to bet", "to be");
  all("wrong", "das Haus", "", "?", "die Maus", "Garten");
  all("wrong", "rot", "tot");
  all("right", "家", "家");
  all("wrong", "家", "車");
});

const COURSE = {
  themen: [["Schule", "School", "Escuela", [0, 1, 2, 3]]], woerter: [["学", "xué", "lernen", "to learn"], ["学生", "xuésheng", "Schüler", "student"], ["学校", "xuéxiào", "Schule", "school"], ["大学", "dàxué", "Universität", "university"]],
  lektionen: [{ von: 0, bis: 2 }, { von: 2, bis: 4 }] };

test("a lesson adds only words that are not there yet, in the right language", () => {
  const cards = L.newCards(COURSE, L.lessonWords(COURSE, 0), [{ deckId: "z", front: "学" }, { deckId: "other", front: "学生" }], "z", "es");
  assert.deepEqual(cards.map((c) => [c.front, c.back, c.reading, c.deckId, c.due, c.group]), [["学生", "student", "xuésheng", "z", null, "Escuela"]]);
});

test("lesson state and word families", () => {
  const known = (n) => new Map(["学", "学生"].map((w) => [w, { interval: n }]));
  assert.equal(L.wordsState(L.lessonWords(COURSE, 0), new Map()), "neu");
  assert.equal(L.wordsState(L.lessonWords(COURSE, 0), known(3)), "dabei");
  assert.equal(L.wordsState(L.lessonWords(COURSE, 0), known(L.KNOWN_DAYS)), "sitzt");
  assert.deepEqual(L.wordFamilies(COURSE, 0), []);
  assert.deepEqual(L.wordFamilies(COURSE, 1).map(([c, own, w]) => [c, own[2], w.length]), [["学", "lernen", 3]]);
});

test("a word list with all columns, a heading in any order, notes and quotes", () => {
  const full = L.parseCards('# language: ja-JP\n# a note\nword;meaning;reading;group;example;example_meaning\n犬;Hund;いぬ;Tiere;犬です。;"Das ist ""ein"" Hund; ja."\n猫;Katze;;Tiere;;');
  assert.equal(full.language, "ja-JP");
  assert.deepEqual(full.bad, []);
  assert.deepEqual(full.cards[0], { front: "犬", back: "Hund", reading: "いぬ", group: "Tiere", example: "犬です。", exampleBack: 'Das ist "ein" Hund; ja.' });
  assert.equal(full.cards[1].reading, "");
  const turned = L.parseCards("\uFEFFBedeutung,Wort,Thema\nHallo,hola,Begrüßung");
  assert.deepEqual([turned.cards[0].front, turned.cards[0].back, turned.cards[0].group], ["hola", "Hallo", "Begrüßung"]);
  assert.equal(L.parseCards("Tuer\tdoor\t\tHome").cards[0].group, "Home");
});

test("importing again keeps progress and fills gaps; topics keep their order", () => {
  const list = [{ id: "1", deckId: "a", ...L.newCard("hola", "hallo"), reps: 4, group: "" }];
  const { cards } = L.parseCards("hola; anders; ; Gruß\npan; Brot\nadiós; tschüss; ; Gruß\npan; Brot");
  const fresh = L.addCards(list, cards, "a");
  assert.deepEqual(fresh.map((c) => c.front), ["pan", "adiós"]);
  assert.deepEqual([list[0].back, list[0].reps, list[0].group], ["hallo", 4, "Gruß"]);
  assert.deepEqual([...L.byGroup([...list, ...fresh])].map(([g, c]) => [g, c.length]), [["Gruß", 2], ["", 1]]);
});

test("picked words: due ones first, then a handful of new ones", () => {
  const cards = [...Array.from({ length: 14 }, (_, i) => ({ id: i, due: null })), { id: "due", due: T }, { id: "later", due: "2999-01-01" }];
  assert.deepEqual(L.pickedQueue(cards, T).map((c) => c.id), ["due", 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("the prompt for a new language is filled and asks for the columns the import reads", () => {
  const text = readFileSync(new URL("../web/prompt-sprache.md", import.meta.url), "utf8");
  const done = L.fillPrompt(text, { language: "Japanese", code: "ja-JP", meanings: "German", size: "1000", goal: "travel" });
  assert.doesNotMatch(done, /\{\w+\}/);
  assert.ok(done.includes(L.COLUMNS.join(";")) && done.includes("# language: ja-JP"));
});

test("the bar counts words by their last answer", () => {
  const fresh = L.newCard("a", "b"), right = L.rate(fresh, 2, T), wrong = L.rate(right, 0, T);
  assert.deepEqual(L.score([fresh, right, L.rate(fresh, 1, T), wrong]), { right: 2, wrong: 1 });
  assert.deepEqual(L.score([L.rate(wrong, 2, T)]), { right: 1, wrong: 0 });
});

const wall = (...links) => ({ notes: ["a", "b", "c", "d", "e"].map((id) => ({ id, done: false })), links: links.map(([from, to]) => ({ from, to })) });

test("plan: what is next, no circles, removing a step", () => {
  const p = wall(["a", "b"], ["a", "c"], ["b", "d"], ["c", "d"]);
  p.notes[0].done = p.notes[1].done = true;
  assert.deepEqual([...L.noteStates(p).values()], ["done", "done", "ready", "waiting", "ready"]);
  assert.equal(L.addLink(p, "d", "a"), false);
  assert.equal(L.addLink(p, "a", "b"), false);
  assert.equal(L.addLink(p, "a", "a"), false);
  assert.equal(L.addLink(p, "d", "e"), true);
  L.removeNote(p, "d");
  assert.deepEqual([p.notes.length, p.links.length], [4, 2]);
});

test("plan: tidy up puts steps in columns and parallel ones apart", () => {
  const p = wall(["a", "b"], ["a", "c"], ["b", "d"], ["c", "d"], ["a", "d"]), get = (id) => p.notes.find((n) => n.id === id);
  assert.equal(L.placeNotes(p), true);
  assert.deepEqual(["a", "b", "c", "d"].map((id) => get(id).x / L.STEP_X), [0, 1, 1, 2]);
  assert.ok(Math.abs(get("b").y - get("c").y) >= 116);
  assert.equal(L.placeNotes(p), false);
  const was = JSON.stringify(p.notes);
  p.notes.push({ id: "f" }, { id: "g" });
  p.links.push({ from: "a", to: "f" }, { from: "f", to: "g" });
  L.placeNotes(p);
  assert.equal(JSON.stringify(p.notes.slice(0, 5)), was);
  assert.equal(get("g").x, 2 * L.STEP_X);
  for (const [i, m] of p.notes.entries()) for (const n of p.notes.slice(i + 1)) assert.ok(Math.abs(m.x - n.x) >= L.NOTE_W || Math.abs(m.y - n.y) >= 116, `${m.id} ${n.id}`);
  L.arrange(wall(["a", "b"], ["b", "a"])); // a damaged file with a circle must not hang
});

test("plan: every form keeps notes apart and looks different", () => {
  const seen = new Set();
  for (const form of ["fluss", "baum", "weg", "mindmap"]) {
    const ids = "abcdefghijkl".split("");
    const p = { form, notes: ids.map((id) => ({ id, done: false })), links: ["ab", "ac", "ad", "ae", "bf", "cf", "fg", "gh", "hi", "ij"].map(([from, to]) => ({ from, to })) };
    L.placeNotes(p);
    const spot = L.nextSpot(p, p.notes[5]);
    for (const [i, m] of [...p.notes, spot].entries()) for (const n of p.notes.slice(i + 1)) assert.ok(Math.abs(m.x - n.x) >= L.NOTE_W || Math.abs(m.y - n.y) >= 116, `${form} ${m.id} ${n.id}`);
    seen.add(JSON.stringify(p.notes.map((n) => [n.x, n.y])));
  }
  assert.equal(seen.size, 4);
  assert.equal(L.suitableForm(wall(["a", "b"], ["b", "c"])), "fluss");
  L.arrange({ form: "baum", notes: [], links: [] });
});

test("everything that belongs to an idea or a plan is found", () => {
  const s = state({ ideas: [{ id: "i", title: "Protein bar" }], plans: [{ id: "p", title: "The bar", ideaId: "i", notes: [{ id: "n", done: false }] }],
    deadlines: [{ id: "d", title: "Fair", planId: "p", done: null }, { id: "d2", title: "Exam", done: null }],
    blocks: [{ id: "b1", title: "Fair", deadlineId: "d" }, { id: "b2", title: "Protein bar: ask people", deadlineId: "" }, { id: "b3", title: "Exam", deadlineId: "d2" }, { id: "b4", title: "Taste", planId: "p", stepId: "n", done: false }],
    todos: [{ id: "t", title: "Buy oats", ideaId: "i" }, { id: "t2", title: "Protein bar: other", planId: "else" }] });
  const ids = (list, items) => Object.fromEntries(Object.entries(L.linked(s, list, items)).map(([k, v]) => [k, v.map((x) => x.id)]));
  assert.deepEqual(ids("ideas", s.ideas), { plans: ["p"], deadlines: ["d"], blocks: ["b1", "b2", "b4"], todos: ["t"] });
  assert.deepEqual(ids("plans", s.plans), { deadlines: ["d"], blocks: ["b1", "b4"], todos: ["t"] });
  assert.deepEqual(ids("deadlines", [s.deadlines[1]]), { blocks: ["b3"] });
  assert.deepEqual(ids("notes", [{ id: "n" }]), { blocks: ["b4"] });
  assert.deepEqual(ids("todos", s.todos), {});
  s.blocks[3].done = true;
  L.followEntry(s, s.blocks[3]);
  assert.equal(s.plans[0].notes[0].done, true);
  s.plans[0].notes[0].done = false;
  L.followStep(s, s.plans[0].notes[0], T);
  assert.equal(s.blocks[3].done, false);
});

test("older entries are matched by name, but not by a common word", () => {
  assert.ok(L.namedAfter("Protein shisa: ask customers", "Protein shisa"));
  assert.ok(L.namedAfter("Protein shisa: ask customers", "Protein shisa with vanilla"));
  assert.ok(L.namedAfter("Thesis: read", "thesis"));
  assert.ok(!L.namedAfter("Read: chapter 2", "Read more books"));
  assert.ok(!L.namedAfter("Protein shisas: x", "Protein shisa"));
  assert.ok(!L.namedAfter("Protein shisa", "Protein shisa"));
  const b = (id, title, more) => ({ id, title, done: false, ...more });
  const s = state({ blocks: [b(1, "A b: x"), b(2, "a b: y"), b(3, "C"), b(4, "D"), b(5, "a b: z", { done: true })] });
  assert.deepEqual(L.series(s, s.blocks[0]).map((x) => x.id), [2]);
  assert.deepEqual(L.series(s, s.blocks[2]), []);
});

test("the mood follows from the day", () => {
  const mood = (x) => L.dayMood(x).mood;
  assert.equal(mood({}), "ruhe");
  assert.equal(mood({ hour: 2 }), "nacht");
  assert.equal(mood({ goals: [[0, 60]] }), "fokus");
  assert.equal(mood({ goals: [[40, 60], [0, 0]] }), "lauf");
  assert.equal(mood({ goals: [[60, 60], [30, 20]], near: 1, hour: 23 }), "legende");
  assert.equal(mood({ goals: [[60, 60]], openTodos: 1, near: 1 }), "druck");
  assert.equal(mood({ week: 4 }), "druck");
  assert.equal(mood({ goals: [[60, 60]], late: 1 }), "alarm");
  assert.equal(L.dayMood({ goals: [[30, 60], [10, 10]] }).share, 0.75);
});

test("free sticky notes find a place and can become steps", () => {
  const p = { ...wall(["a", "b"], ["b", "c"]), stickies: [{ id: "s", text: "Idee\nmit Notiz", color: "rosa" }, { id: "t", text: "Noch eine", color: "blau" }] };
  assert.equal(L.placeNotes(p), true);
  assert.equal(L.placeNotes(p), false);
  Object.assign(p.stickies[0], { x: 10, y: 10 });
  L.arrange(p);
  const boxes = L.planBoxes(p);
  for (const [i, m] of boxes.entries()) for (const n of boxes.slice(i + 1)) assert.ok(m.x >= n.x + n.w || n.x >= m.x + m.w || m.y >= n.y + n.h || n.y >= m.y + m.h);
  L.stickyToStep(p, "s");
  assert.deepEqual([p.stickies.length, p.notes.at(-1).title, p.notes.at(-1).note, p.notes.at(-1).color], [1, "Idee", "mit Notiz", "rosa"]);
});

test("the prompt for an idea leaves room for a title and a note", () => {
  for (const lang of ["de", "en", "es"]) assert.match(L.ideaPrompt({ id: "0".repeat(36), title: "Podcast über Ernährung", note: "Mit Gästen aus dem Studium" }, "", lang), /Gästen aus dem Studium\n/);
});

test("the prompt for a plan fits into the link", () => {
  for (const lang of ["de", "en", "es"]) assert.ok(encodeURIComponent(L.ideaPrompt({ id: "0".repeat(36), title: "Ä".repeat(30), note: "" }, L.PLAN_PROMPTS[lang], lang)).length <= 1900);
});

test("lessons are spread over the week", () => {
  assert.deepEqual(L.lessonDays(T, 3, 4), ["2026-12-22", "2026-12-24", "2026-12-26", "2026-12-29"]);
  assert.equal(new Set(L.lessonDays(T, 7, 14)).size, 14);
});

test("asked for the word: pinyin counts, and so does a word with the same meaning", () => {
  const but = { id: 1, deckId: "z", front: "但是", back: "aber", reading: "dànshì" };
  const cards = [but, { id: 2, deckId: "z", front: "可是", back: "aber", reading: "kěshì" }, { id: 3, deckId: "z", front: "女儿", back: "Tochter", reading: "nǚ'ér" }];
  for (const x of ["但是", "danshi", "dàn shì", "keshi", "可是"]) assert.equal(L.checkWord(x, but, cards), "right", x);
  for (const x of ["", "nver", "shi"]) assert.equal(L.checkWord(x, but, cards), "wrong", x);
  for (const x of ["nver", "nü er", "nǚ'ér"]) assert.equal(L.checkWord(x, cards[2], cards), "right", x);
});

test("the Chinese course file is complete", () => {
  const c = JSON.parse(readFileSync(new URL("../web/kurs-chinesisch.json", import.meta.url), "utf8"));
  assert.equal(new Set(c.woerter.map(([w]) => w)).size, c.woerter.length);
  assert.ok(c.woerter.every((w) => w.length === 4 && w.every((x) => x.trim())));
  assert.equal(c.lektionen.at(-1).bis, c.woerter.length);
  c.lektionen.forEach((l, i) => assert.equal(l.von, i ? c.lektionen[i - 1].bis : 0));
  for (const l of c.lektionen) for (const [zh, py, de, en] of [...l.wendungen, ...l.saetze]) assert.ok(zh && !/[\u4e00-\u9fff]/.test(py) && de && en, zh);
});

test("the app files are valid code", () => {
  const web = new URL("../web/", import.meta.url), files = readdirSync(web);
  for (const f of files.filter((x) => x.endsWith(".mjs") && !x.startsWith("pdf."))) execFileSync(process.execPath, ["--check", fileURLToPath(new URL(f, web))]);
  // The server finds a file by its name alone, whatever folder it is in, so every name exists once.
  const all = readdirSync(web, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()), names = all.map((f) => f.name);
  assert.equal(new Set(names).size, names.length);
  for (const [, f] of readFileSync(new URL("index.html", web), "utf8").matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(names.includes(f), f);
  for (const c of all.filter((f) => f.name.endsWith(".css"))) for (const [, f] of readFileSync(join(c.parentPath, c.name), "utf8").matchAll(/url\(["']?([\w-]+\.\w+)["']?\)/g)) assert.ok(names.includes(f), `${c.name}: ${f}`);
});

test("only the reading shown: every word with that sound counts", () => {
  const he = { id: 1, deckId: "z", front: "他", back: "er, ihn", reading: "tā" };
  const cards = [he, { id: 2, deckId: "z", front: "她", back: "sie", reading: "tā" }, { id: 3, deckId: "z", front: "大", back: "groß", reading: "dà" }];
  assert.deepEqual(["er", "sie", "groß"].map((x) => L.checkHeard(x, he, cards)), ["right", "right", "wrong"]);
});

test("patterns can be written in pinyin", () => {
  assert.equal(L.inPinyin(COURSE, "A 学生 … 学"), "A xuésheng … xué");
  assert.equal(L.inPinyin(COURSE, "大学学"), "dàxué xué");
});

test("the version is the same everywhere", () => {
  assert.ok(readFileSync(new URL("../store.py", import.meta.url), "utf8").includes(`VERSION = "${L.VERSION}"`));
});

test("marks that make another word count, accents do not", () => {
  const card = (front, back, reading) => ({ front, back, reading });
  assert.equal(L.checkWord("かき", card("鍵", "Schlüssel", "かぎ")), "wrong");
  assert.equal(L.checkWord("かぎ", card("鍵", "Schlüssel", "かぎ")), "right");
  assert.equal(L.checkAnswer("はは", "ぱぱ"), "wrong");
  assert.equal(L.checkAnswer("पता", "पिता"), "wrong");
  assert.equal(L.checkAnswer("cafe", "café"), "almost");
  assert.equal(L.checkAnswer("مرحبا", "مَرْحَبًا"), "almost");
});

test("Asian punctuation and meanings that are only a note", () => {
  for (const typed of ["你好吗", "你好吗?", "你好吗？"]) assert.equal(L.checkAnswer(typed, "你好吗？"), "right");
  for (const typed of ["你好", "您好"]) assert.equal(L.checkAnswer(typed, "你好，您好。"), "right");
  assert.equal(L.checkAnswer("Fragewort am Satzende", "(Fragewort am Satzende)"), "right");
  assert.equal(L.checkAnswer("", "(x)"), "wrong");
});

test("planned sessions are ones the form can save", () => {
  const d = { id: "d", due: "2026-12-24", effort: 30 };
  const plan = (dailyCap, blocks = []) => L.planDeadline(state({ settings: { dailyCap }, deadlines: [d], blocks }), d, T).blocks;
  assert.deepEqual(plan(120, [{ id: "x", date: T, minutes: 118 }]).map((b) => b.date), ["2026-12-23"]);
  assert.ok(plan(960).every((b) => b.minutes <= 720));
});

test("damaged backups open", () => {
  const s = state({ reviews: null, newSeen: 3, scores: [], settings: null, cards: [null, { front: "a" }], plans: [{ id: "p", title: "P" }] });
  assert.deepEqual([s.reviews, s.newSeen, s.scores, s.cards.length, s.settings.dailyCap], [{}, {}, {}, 1, 120]);
  assert.deepEqual([s.plans[0].notes, s.plans[0].links, s.plans[0].stickies], [[], [], []]);
});

test("Excel's first line is not a word", () => {
  assert.deepEqual(L.parseCards("sep=;\nword;meaning\nhola;hallo").cards.map((c) => c.front), ["hola"]);
});

test("two windows: entries without an id and single settings are both kept", () => {
  const base = state({ reading: [{ date: T, bookId: "a", pages: 1 }] });
  const mine = structuredClone(base), theirs = structuredClone(base);
  mine.reading.push({ date: T, bookId: "a", pages: 5 }); mine.settings.dailyCap = 90; mine.reviews[T] = 2;
  theirs.reading.push({ date: T, bookId: "b", pages: 7 }); theirs.settings.newPerDay = 3; theirs.scores.x = { page: 2 };
  const out = L.merge(base, mine, theirs);
  assert.deepEqual(out.reading.map((r) => r.pages), [1, 7, 5]);
  assert.deepEqual([out.settings.dailyCap, out.settings.newPerDay, out.reviews[T], out.scores.x.page], [90, 3, 2, 2]);
});

test("steps without a title from an interrupted visit are dropped with their links", () => {
  const plan = { notes: [{ id: "a", title: "A" }, { id: "b", title: "" }], links: [{ from: "a", to: "b" }], stickies: [{ id: "s", text: " " }] };
  assert.equal(L.dropEmpty(plan), true);
  assert.deepEqual([plan.notes.length, plan.links, plan.stickies], [1, [], []]);
  assert.equal(L.dropEmpty(plan), false);
});

test("the side panel of the wall does not hide the form fields, which also have the class side", () => {
  const css = readFileSync(new URL("../web/board.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /(^|[\s,}])\.side[\s.{]/m);
});

test("entries in a damaged backup are filled in, good ones stay as they are", () => {
  const s = state({ deadlines: [{}], practice: [{ minutes: 5 }, { id: "p", date: T, minutes: 5 }], events: [{ date: T }], ideas: [{ title: "I" }], decks: [{ id: "d", lang: 1 }] });
  assert.ok(s.deadlines[0].id && s.deadlines[0].due && s.deadlines[0].title);
  assert.deepEqual([s.practice.length, s.events[0].time, s.ideas[0].note, s.decks[0].lang], [2, "", "", ""]);
  const good = { todos: [{ id: "t", title: "x", due: "", done: false }], reading: [{ date: T, bookId: "b", pages: 3 }] };
  assert.deepEqual([state(structuredClone(good)).todos, state(structuredClone(good)).reading], [good.todos, good.reading]);
});

test("two writers in one plan or entry: both changes stay", () => {
  const plan = (more) => ({ plans: [{ id: "p", title: "P", pad: "", notes: [{ id: "a", title: "A" }], links: [], stickies: [], ...more }] });
  const steps = { notes: [{ id: "a", title: "A" }, { id: "b", title: "B" }], links: [{ from: "a", to: "b" }] };
  assert.deepEqual(L.merge(plan(), plan({ pad: "xyz" }), plan(steps)), plan({ pad: "xyz", ...steps }));
  // one deletes the step the other has linked
  assert.deepEqual(L.merge(plan(steps), plan(), plan({ ...steps, pad: "x" })), plan({ pad: "x" }));
  const todo = (more) => ({ todos: [{ id: "t", title: "alt", due: "", ...more }] });
  assert.deepEqual(L.merge(todo(), todo({ due: "2026-12-24" }), todo({ title: "neu" })), todo({ title: "neu", due: "2026-12-24" }));
  assert.deepEqual(L.merge(todo({ stepId: "s" }), todo(), todo({ stepId: "s", title: "neu" })), todo({ title: "neu" })); // a field taken away stays away
});

test("cards go with their language, also if it was deleted in another window", () => {
  const deck = [{ id: "d" }, { id: "e" }], card = (id, reps, deckId = "d") => ({ id, deckId, reps });
  const out = L.merge({ decks: deck, cards: [card(1, 0), card(2, 0, "e")] }, { decks: deck, cards: [card(1, 1), card(2, 0, "e")] }, { decks: [deck[1]], cards: [card(2, 0, "e")] });
  assert.deepEqual(out, { decks: [deck[1]], cards: [card(2, 0, "e")] });
});

test("answers that are clearly right count", () => {
  for (const [typed, wanted] of [["anrufen", "(an)rufen"], ["rufen", "(an)rufen"], ["Lehrerin", "Lehrer(in)"], ["Lehrer", "Lehrer(in)"], ["schoen", "schön"], ["ueberpruefen", "überprüfen"], ["hallo, hi", "hallo, guten Tag, hi"], ["auto, car", "car, auto"], ["eat", "to eat"], ["…", "…"], ["?", "?"]])
    assert.equal(L.checkAnswer(typed, wanted), "right", `${typed} / ${wanted}`);
  for (const [typed, wanted] of [["Haus", "das Haus"], ["dont", "don't"], ["schon", "schön"]]) assert.equal(L.checkAnswer(typed, wanted), "almost", typed);
  for (const [typed, wanted] of [["der Hund", "das Haus"], ["hallo, Baum", "hallo, hi"], ["!", "?"], ["to", "to eat"]]) assert.equal(L.checkAnswer(typed, wanted), "wrong", typed);
});

test("a slip is forgiven, another word is not", () => {
  const deck = (list) => list.map(([front, back, reading = ""], id) => ({ id, deckId: "d", front, back, reading }));
  const it = deck([["il sogno", "Traum"], ["il segno", "Zeichen"], ["lì", "dort"], ["li", "sie (Mehrzahl)"], ["prendere", "nehmen"], ["rendere", "zurückgeben"], ["la macchina", "Auto"], ["la vettura", "Auto"]]);
  const word = (typed, i) => L.checkWord(typed, it[i], it, "it-IT");
  assert.deepEqual([word("il segno", 0), word("rendere", 4), word("prendre", 4), word("sogno", 0), word("li", 2), word("la vettura", 6)], ["wrong", "wrong", "almost", "almost", "almost", "right"]);
  const mean = deck([["fare", "machen"], ["ridere", "lachen"], ["la casa", "das Zimmer"], ["la stanza", "die Zimmer"]]);
  assert.deepEqual([L.checkMeaning("lachen", mean[0], mean), L.checkMeaning("machn", mean[0], mean), L.checkMeaning("Zimmer", mean[2], mean)], ["wrong", "almost", "almost"]);
  const zh = deck([["女儿", "Tochter", "nǚ'ér"], ["路", "Weg", "lù"], ["绿", "grün", "lǜ"]]);
  assert.deepEqual([L.checkWord("nuer", zh[0], zh, "zh-CN"), L.checkWord("nver", zh[0], zh, "zh-CN"), L.checkWord("lu", zh[2], zh, "zh-CN")], ["almost", "right", "almost"]);
  assert.equal(L.checkWord("ｺﾝﾆﾁﾊ", { id: 1, deckId: "j", front: "こんにちは", back: "hallo", reading: "こんにちは" }, [], "ja-JP"), "right");
});
test("damaged course settings are set back, good ones stay", () => {
  const d = L.normalise({ decks: [{ id: "a", lang: "ja-JP", course: "japanisch", perWeek: "viel", script: 3, reading: "x" }, { id: "b", lang: "ja-JP", course: "japanisch", perWeek: 2, script: "pinyin", reading: "kana" }, { id: "c", lang: "de", course: "constructor" }], cards: [{ id: "k", deckId: "a", front: "犬", back: "Hund", reading: 5 }] });
  assert.deepEqual(d.decks[0], { id: "a", lang: "ja-JP", course: "japanisch", perWeek: 5, script: "beides" });
  assert.deepEqual([d.decks[1].perWeek, d.decks[1].script, d.decks[1].reading, d.decks[2].course], [2, "pinyin", "kana", undefined]);
  assert.equal(d.cards[0].reading, "");
});
test("entries of a damaged backup can be shown and learned", () => {
  const s = L.normalise({ cards: [{ id: "c", deckId: "d", front: "a", back: "b", due: "bald" }], decks: [{ id: "d" }], deadlines: [{ title: "x", due: "kein Datum" }], todos: [{ title: "x", due: "irgendwann" }],
    plans: [{ id: "p", title: "P", notes: [{ title: 5 }], stickies: [{ text: 7 }] }] });
  assert.equal(L.rate(s.cards[0], 2, "2026-12-24").due, "2026-12-26");
  assert.equal(s.deadlines[0].due, L.isoDay());
  assert.equal(s.todos[0].due, "");
  assert.ok(typeof s.plans[0].notes[0].title === "string" && s.plans[0].notes[0].id && typeof s.plans[0].stickies[0].text === "string");
});

test("the same word in another Unicode form is no new word", () => {
  const [a] = L.parseCards("café;Kaffee").cards, list = [{ ...a, deckId: "d" }];
  assert.equal(L.addCards(list, L.parseCards("cafe\u0301;Kaffee").cards, "d").length, 0);
});

test("reading a text aloud in Pinyin: light tones", () => {
  const c = JSON.parse(readFileSync(new URL("../web/kurs-chinesisch.json", import.meta.url)));
  assert.equal(L.inPinyin(c, "你去过哪里"), "nǐ qùguo nǎlǐ");
  assert.equal(L.inPinyin(c, "我想跟你一起走走"), "wǒ xiǎng gēn nǐ yīqǐ zǒuzou");
  assert.equal(c.woerter.find(([w]) => w === "教授")[1], "jiàoshòu");
});

test("kana in Latin letters", () => {
  const table = { とうきょう: "tōkyō", おおさか: "ōsaka", こんにちは: "konnichiwa", こんばんは: "konbanwa", ちいさい: "chiisai", コーヒー: "kōhī", がっこう: "gakkō", まっちゃ: "matcha", ざっし: "zasshi", ほんや: "hon'ya", きんえん: "kin'en", しんぶん: "shinbun",
    せんせい: "sensei", おかあさん: "okāsan", おねえさん: "onēsan", くうこう: "kūkō", ひゃく: "hyaku", りょこう: "ryokō", じゅぎょう: "jugyō", つづく: "tsuzuku", パーティー: "pātī", ファイル: "fairu", フィルム: "firumu", ウィスキー: "wisukī", ヴァイオリン: "vaiorin",
    チェック: "chekku", シェフ: "shefu", フォーク: "fōku", ディスコ: "disuko", トゥー: "tū", みずうみ: "mizuumi", ばあい: "baai", おもう: "omou", では: "dewa", "ほん を": "hon o", へや: "heya", ﾃﾚﾋﾞ: "terebi",
    "わたし は がくせい です。": "Watashi wa gakusei desu.", "どこ へ いきます か？ えき です！": "Doko e ikimasu ka? Eki desu!", "はい、そう です。": "Hai, sō desu.", "「おはよう」 と いいました。": "“Ohayō” to iimashita.", "そう です。…うみ が…ちょっと。": "Sō desu. …Umi ga…chotto.", "3じ に おきます": "3ji ni okimasu" };
  for (const [kana, want] of Object.entries(table)) assert.equal(L.romaji(kana), want, kana);
  for (const [kana, text, want] of [["は", "歯", "ha"], ["は", "は", "wa"], ["は が いたい", "歯が痛い", "ha ga itai"], ["すう", "吸う", "suu"], ["おう", "追う", "ou"], ["おう", "王", "ō"]]) assert.equal(L.romaji(kana, text), want, text);
  assert.equal(L.showReading("とうきょう", "東京", "kana"), "とうきょう");
  assert.equal(L.showReading("nǐhǎo", "你好", "romaji"), "nǐhǎo");
  assert.deepEqual(["zh-CN", "ja-JP", "it-IT", ""].map(L.readingKind), ["pinyin", "kana", "", ""]);
});

const jp = (front, reading, back, id = front) => ({ id, deckId: "j", front, reading, back });
test("Japanese answers: kanji, kana and every usual Rōmaji", () => {
  const right = [["東京", "とうきょう", "東京 とうきょう トウキョウ tōkyō tokyo toukyou tookyoo Tôkyô to-kyo toukyoo"], ["新聞", "しんぶん", "shinbun sinbun shimbun shinnbunn"], ["土", "つち", "tsuchi tuti"], ["船", "ふね", "fune hune"], ["時間", "じかん", "jikan zikan"], ["写真", "しゃしん", "shashin syasin"],
    ["お茶", "おちゃ", "ocha otya o-cha お茶"], ["雑誌", "ざっし", "zasshi zassi"], ["コーヒー", "コーヒー", "kōhī koohii kohi こーひー コーヒー"], ["パーティー", "パーティー", "pātī paatii pati pātii"], ["こんにちは", "こんにちは", "konnichiwa kon'nichiwa konnnitiha"], ["本屋", "ほんや", "hon'ya honya honnya"],
    ["抹茶", "まっちゃ", "matcha maccha mattya"], ["七", "しち、なな", "shichi nana しち なな"], ["歯", "は", "ha"], ["を", "を", "o wo"], ["〜さん", "〜さん", "san"], ["ありがとう ございます", "ありがとう ございます", "arigatogozaimasu"], ["今日", "きょう", "ｋｙｏｕ"], ["はは", "", "haha"]];
  for (const [front, reading, typed] of right) for (const x of typed.split(" ")) assert.equal(L.checkWord(x, jp(front, reading, "x"), [], "ja-JP"), "right", `${x} / ${front}`);
  assert.equal(L.checkWord("arigatou gozaimasu", jp("ありがとうございます", "ありがとう ございます", "danke")), "right");
  for (const [front, reading, typed] of [["叔母さん", "おばさん", "obaasan obāsan おばあさん"], ["来て", "きて", "kitte"], ["切手", "きって", "kite きて"], ["鍵", "かぎ", "kaki かき"], ["思う", "おもう", "omo"], ["小さい", "ちいさい", "chisa"], ["歯", "は", "wa"], ["東京", "とうきょう", "kyoto n ? -"]])
    for (const x of typed.split(" ")) assert.equal(L.checkWord(x, jp(front, reading, "x"), [], "ja-JP"), "wrong", `${x} / ${front}`);
  const aunt = jp("おばさん", "おばさん", "Tante"), grandma = jp("おばあさん", "おばあさん", "Großmutter"), no = jp("いいえ", "いいえ", "nein"), no2 = jp("いや", "いや", "nein");
  assert.deepEqual(["obasan", "obaasan"].map((x) => L.checkWord(x, grandma, [aunt, grandma])), ["almost", "right"]);
  assert.equal(L.checkWord("obasan", grandma, [grandma]), "right");
  assert.equal(L.checkWord("iya", no, [no, no2]), "right");
  const [a, b, sign] = [jp("橋", "はし", "Brücke"), jp("箸", "ハシ", "Stäbchen"), { ...jp("は", "", "ha"), sign: true }];
  assert.deepEqual(["Brücke", "Stäbchen", "ha"].map((x) => L.checkHeard(x, a, [a, b, sign])), ["right", "right", "wrong"]);
});

test("Italian answers: articles and accents are small mistakes", () => {
  const it = (front, back = "x") => ({ id: front, deckId: "i", front, reading: "", back }), check = (x, c, cards = []) => L.checkWord(x, c, cards, "it-IT");
  for (const [front, typed, want] of [["il libro", "il libro|Il libro", "right"], ["il libro", "libro|lo libro|un libro", "almost"], ["l'amico, l'amica", "l'amico|l'amica|l’amica|l'amico, l'amica", "right"], ["l'amico, l'amica", "amico|lamica|l amico|un amico", "almost"],
    ["la città", "la citta|la citta'|città|citta", "almost"], ["perché", "perche|perchè", "almost"], ["c'è", "ce|c'e", "almost"], ["l'acqua", "la acqua|acqua", "almost"], ["gli occhi", "occhi|i occhi", "almost"], ["il cane", "il gatto|gatto|il|", "wrong"], ["essere", "avere", "wrong"], ["il", "la", "wrong"]])
    for (const x of typed.split("|")) assert.equal(check(x, it(front)), want, `${x} / ${front}`);
  const car = it("la macchina", "Auto"), auto = it("l'auto, l'automobile", "Auto");
  assert.equal(check("l'automobile", car, [car, auto]), "right");
  for (const [typed, back] of [["Freund", "Freund (m.), Freundin (f.)"], ["Freundin", "Freund (m.), Freundin (f.)"], ["you", "you (plural)"], ["Kellner", "Kellner (m.)"]]) assert.equal(L.checkAnswer(typed, back), "right", back);
  assert.equal(L.checkWord("libro", it("il libro")), "wrong"); // only Italian is judged by Italian rules
});

const SCRIPT = { schrift: [["Hiragana", "Hiragana", "Hiragana", [["し", "shi"], ["は", "ha"], ["きゃ", "kya"]]]], themen: [["Partikel", "Particles", "Partículas", [0]]], woerter: [["は", "は", "(Thema)", "(topic)"]] };
test("signs of a script are cards but no words", () => {
  const signs = L.signCards(SCRIPT, 0, [], "j", "es");
  assert.deepEqual(signs.map((c) => [c.front, c.back, c.reading, c.group, c.sign]), [["し", "shi", "", "Hiragana", true], ["は", "ha", "", "Hiragana", true], ["きゃ", "kya", "", "Hiragana", true]]);
  assert.equal(L.signCards(SCRIPT, 0, signs.slice(0, 1), "j", "de").length, 2);
  assert.equal(L.newCards(SCRIPT, SCRIPT.woerter, signs, "j", "de").length, 1);
  assert.equal(L.signCards(SCRIPT, 0, L.newCards(SCRIPT, SCRIPT.woerter, [], "j", "de"), "j", "de").length, 3);
  assert.equal(L.addCards(signs, [{ front: "は", back: "(Thema)" }], "j").length, 1);
  for (const [x, i, want] of [["shi", 0, "right"], ["si", 0, "right"], ["し", 0, "right"], ["chi", 0, "wrong"], ["ha", 1, "right"], ["wa", 1, "wrong"], ["kya", 2, "right"], ["", 2, "wrong"]]) assert.equal(L.checkSign(x, signs[i]), want, x);
  const kept = L.normalise({ cards: [{ ...signs[0], id: "a" }, { id: "b", front: "x", back: "y", sign: "" }] }).cards;
  assert.deepEqual(kept.map((c) => c.sign), [true, undefined]);
});

test("Japanese patterns are read with the words of the course, and only kanji have families", () => {
  const w = [["私", "わたし"], ["は", "は"], ["です", "です"], ["学校", "がっこう"], ["学生", "がくせい"], ["大学", "だいがく"], ["テレビ", "テレビ"], ["学ぶ", "まなぶ"]].map(([a, b]) => [a, b, "x", "x"]), c = { woerter: w, lektionen: [{ von: 0, bis: 8 }] };
  assert.deepEqual(L.inKana(c, "A は B です", "romaji"), { text: "A wa B desu", whole: true });
  assert.deepEqual(L.inKana(c, "私は学生です", "kana"), { text: "わたし は がくせい です", whole: true });
  assert.deepEqual(L.inKana(c, "Setz は nach 犬.", "romaji"), { text: "Setz wa nach 犬.", whole: false });
  assert.deepEqual(L.wordFamilies(c, 0).map(([k]) => k), ["学"]);
});

test("the week over 24 hours: past midnight, side by side, short entries", () => {
  assert.deepEqual(["00:00", "23:59", "8:05", "24:00", "", undefined].map(L.minuteOf), [0, 1439, 485, null, null, null]);
  const late = { date: "2026-12-28", time: "23:00", minutes: 120 };
  assert.deepEqual(L.partOn("2026-12-28", late), { start: 1380, end: 1440 });
  assert.deepEqual(L.partOn("2026-12-29", late), { start: 0, end: 60 });
  assert.equal(L.partOn("2026-12-30", late), null);
  assert.equal(L.partOn("2026-12-28", { ...late, time: "" }), null);
  const lanes = (parts) => L.sideBySide(parts).map((p) => [p.lane, p.lanes]);
  assert.deepEqual(lanes([{ start: 60, end: 180 }, { start: 90, end: 120 }, { start: 130, end: 170 }, { start: 180, end: 240 }]), [[0, 2], [1, 2], [1, 2], [0, 1]]);
  assert.deepEqual(L.sideBySide([{ start: 1435, end: 1440 }]).map((p) => [p.top, p.bottom]), [[1440 - L.SHORTEST, 1440]]);
});

test("resolutions: the year turns after Christmas, damaged ones are filled in", () => {
  assert.deepEqual(["2026-12-25", "2026-12-28", "2027-01-01"].map(L.resolutionYear), [2026, 2027, 2027]);
  const [r] = L.normalise({ resolutions: [{ title: "Lesen", year: 2027, goal: "12", count: -1 }] }).resolutions;
  assert.deepEqual([r.year, r.goal, r.count, r.note], [2027, 12, 0, ""]);
});

test("the bar shows the chosen apps in their order, each once, and all without a choice", () => {
  assert.deepEqual(L.barOf({}, ["a", "b"]), ["a", "b"]);
  assert.deepEqual(L.barOf({ bar: ["b", "gone", "b", "a"] }, ["a", "b", "c"]), ["b", "a"]);
  assert.deepEqual(L.barOf({ bar: [] }, ["a"]), []);
});

test("work mode: fixed hours on weekdays, and only when it is on", () => {
  const on = { work: true }, at = (date, time, minutes = 45) => L.inWork(on, { date, time, minutes });
  assert.deepEqual(L.WORK, ["08:00", "16:30"]);
  assert.deepEqual(["2026-12-27", "2026-12-28", "2027-01-01", "2027-01-02"].map((d) => L.worksOn(on, d)), [false, true, true, false]);
  assert.ok(!L.worksOn({}, "2026-12-28") && !L.normalise({}).settings.work && !L.normalise({ settings: { work: "x" } }).settings.work && L.normalise({ settings: on }).settings.work);
  assert.deepEqual([at("2026-12-28", "07:15"), at("2026-12-28", "07:30"), at("2026-12-28", "16:29"), at("2026-12-28", "16:30"), at("2026-12-28", ""), at("2026-12-27", "10:00")], [false, true, true, false, false, false]);
});

test("reading in the app counts pages once, and a jump is no reading", () => {
  const s = L.normalise({ books: [{ id: "b", title: "B", status: "lese", pages: 0, page: 0 }], reading: [] });
  const at = (page, day = "2026-12-29") => L.readOn(s, "b", { page, pages: 180, at: page / 180 }, day, `r${day}`);
  at(1); at(3); at(2); at(4);
  assert.deepEqual([s.books[0].page, s.books[0].pages, s.reading.map((r) => r.pages)], [4, 180, [4]]);
  at(100); // the slider
  assert.deepEqual([s.books[0].page, s.reading[0].pages], [100, 4]);
  at(102); at(103, "2026-12-30");
  assert.deepEqual(s.reading.map((r) => r.pages), [6, 1]);
  L.readOn(s, "gone", { at: 1 }, "2026-12-29", "y");
});

test("notes: repaired, named, searched and sorted", () => {
  const { memos } = state({ memos: [{ id: "a", text: "\n Erste Zeile \nCafé am Markt", changed: 5 }, { id: "b", title: "Alt", pinned: true, changed: 1 }, { id: "c", title: 7, changed: "x", pinned: "ja" }] });
  assert.deepEqual(memos[2], { id: "c", title: "", text: "", changed: 0, pinned: false });
  assert.deepEqual(memos.map(L.memoTitle), ["Erste Zeile", "Alt", ""]);
  assert.deepEqual(L.memoList(memos).map((x) => x.id), ["b", "a", "c"]);
  assert.deepEqual(L.memoList(memos, "markt CAFE").map((x) => x.id), ["a"]);
  assert.deepEqual(L.memoList(memos, "markt tee"), []);
});

test("a session says from when to when", () => {
  assert.deepEqual([["19:00", 60], ["23:30", 45], ["08:05", 0], ["", 60]].map(([time, minutes]) => L.fromTo({ time, minutes })), ["19:00–20:00", "23:30–00:15", "08:05", ""]);
});
