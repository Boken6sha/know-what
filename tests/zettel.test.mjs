import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../web/logic.mjs";

const day = "2026-12-30";
test("a to-do hangs in the lane of its date, late ones under today", () => {
  const todos = [{ id: "a", due: "" }, { id: "b", due: "2027-01-05" }, { id: "c", due: day }, { id: "d", due: "2026-12-01" }, { id: "e", due: "2026-12-31" }, { id: "f" }];
  const rows = L.todoLanes(todos, day);
  assert.deepEqual(Object.values(rows).map((r) => r.map((t) => t.id)), [["d", "c"], ["e"], ["b"], ["a", "f"]]);
});
test("the date a lane gives leads back to the same lane", () => {
  for (const lane of L.LANES) assert.equal(L.todoLane({ due: L.laneDue(lane, day) }, day), lane);
});
test("ideas without a place get one, the others stay", () => {
  const ideas = [{ x: 40, y: 10 }, ...Array.from({ length: 7 }, () => ({}))];
  assert.equal(L.placeIdeas(ideas), true);
  assert.deepEqual([ideas[0].x, ideas[0].y], [40, 10]);
  for (const [i, a] of ideas.entries()) for (const b of ideas.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= L.STICKY || Math.abs(a.y - b.y) >= L.STICKY);
  assert.equal(L.placeIdeas(ideas), false);
});
