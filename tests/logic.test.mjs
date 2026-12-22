import test from "node:test";
import assert from "node:assert/strict";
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
  all("almost", "die Straße", "die strasse", "die Strase");
  all("wrong", "das Haus", "", "?", "die Maus", "Garten");
  all("wrong", "rot", "tot");
  all("right", "家", "家");
  all("wrong", "家", "車");
});
