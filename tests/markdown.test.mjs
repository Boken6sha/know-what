import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../web/markdown.mjs";
import * as L from "../web/logic.mjs";

const put = (text, c) => text.slice(0, c.from) + c.insert + text.slice(c.to);
const memo = (id, title, text = "", changed = 0) => ({ id, title, text, pinned: false, changed });

test("lines become blocks", () => {
  const list = M.blocks("# Titel\n- a\n  2. b\n- [x] c\n[ ] d\n> e\n---\n```\n# f\n```\n\n#tag h");
  assert.deepEqual(list.map((b) => b.type), ["head", "item", "item", "box", "box", "quote", "rule", "code", "blank", "text"]);
  assert.deepEqual([list[2].deep, list[2].mark, list[3].done, list[4].done, list[7].line], [1, "2.", true, false, 8]);
});
test("pieces of a line", () => {
  const types = (s) => M.inline(s).map((p) => p.type);
  assert.deepEqual(types("**a** *b* _c_ ~~d~~ `e`").filter((x) => x !== "text"), ["bold", "italic", "italic", "strike", "code"]);
  assert.deepEqual(M.inline("[[Uni|dort]]"), [{ type: "link", to: "Uni", text: "dort" }]);
  assert.deepEqual(M.inline("siehe https://a.de/x_y_z.")[1], { type: "url", href: "https://a.de/x_y_z", text: "https://a.de/x_y_z" });
  assert.deepEqual(types("[x](javascript:alert(1)) snake_case_name 2*3*4 C# a#b #1"), ["text"]);
});
test("tags and plain lines", () => {
  assert.deepEqual(M.tagsIn("#Uni **#mathe/1** #uni `#no`\n```\n#code\n```\n# Kopf #über"), ["uni", "mathe/1", "über"]);
  assert.deepEqual(M.plainLines("## **Hallo** [[Welt|du]]\n\n- [ ] x"), ["Hallo du", "x"]);
});
test("ticking, lists and buttons", () => {
  assert.equal(M.tickLine("- [ ] a\n- [x] b", 1), "- [ ] a\n- [ ] b");
  assert.equal(M.tickLine("- [] a", 0), "- [x] a");
  assert.equal(put("9. a", M.nextLine("9. a", 4)), "9. a\n10. ");
  assert.equal(put("- [x] a", M.nextLine("- [x] a", 7)), "- [x] a\n- [ ] ");
  assert.equal(put("- a\n- ", M.nextLine("- a\n- ", 6)), "- a\n");
  assert.equal(M.nextLine("a", 1), null);
  assert.equal(put("ab", M.format("ab", 0, 2, "bold")), "**ab**");
  assert.equal(put("**ab**", M.format("**ab**", 2, 4, "bold")), "ab");
  assert.equal(put("a\n- b", M.format("a\n- b", 0, 5, "box")), "- [ ] a\n- [ ] b");
  assert.equal(put("- [ ] a", M.format("- [ ] a", 7, 7, "box")), "a");
  assert.equal(put("", M.format("", 0, 0, "item")), "- ");
  assert.deepEqual(M.typing("x [[Un", 6), { kind: "link", from: 4, query: "Un" });
  assert.deepEqual(M.typing("#un", 3), { kind: "tag", from: 1, query: "un" });
  assert.equal(M.typing("[[Uni]] ", 8), null);
});
test("links between notes follow a new title", () => {
  const a = memo("a", "Uni [2027]"), b = memo("b", "", "# Plan\nsiehe [[uni 2027|hier]] #Uni"), all = [a, b];
  assert.equal(L.memoNamed(all, "UNI 2027"), a);
  assert.deepEqual(L.memosLinking(all, a), [b]);
  assert.deepEqual(L.memoTags(all), [["Uni", 1]]);
  assert.deepEqual(L.memoList(all, "", "uni"), [b]);
  assert.equal(L.memoTitle(b), "Plan");
  const before = L.memoTitle(a);
  a.title = "Studium";
  assert.ok(L.memoRenamed(all, a, before));
  assert.equal(b.text, "# Plan\nsiehe [[Studium|hier]] #Uni");
  all.push(memo("c", "Studium")); a.title = "X";
  assert.ok(!L.memoRenamed(all, a, "Studium")); // the link fits the other note now
});
