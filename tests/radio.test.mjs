import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as R from "../web/radio.mjs";

test("every song of the lo-fi player is there", () => {
  for (const name of R.TRACKS) assert.equal(readFileSync(new URL(`../web/lofi/lofi-${name}.ogg`, import.meta.url)).toString("latin1", 0, 4), "OggS", name);
});

test("broken settings of the player are repaired, and the song suits the design until one is chosen", () => {
  assert.deepEqual(R.tuned(undefined, "westen"), { song: "lagerfeuer", volume: 60, noises: [] });
  assert.deepEqual(R.tuned({ song: "gone", volume: 700, noises: ["feuer", "?", "regen"] }), { song: "regenfenster", volume: 100, noises: ["regen", "feuer"] });
  assert.deepEqual(R.tuned({ song: "sonntag", volume: "x", noises: "regen" }, "neon"), { song: "sonntag", volume: 60, noises: [] });
});

test("the songs run in a circle", () => {
  assert.equal(R.beside(R.TRACKS.at(-1), 1), R.TRACKS[0]);
  assert.equal(R.beside(R.TRACKS[0], -1), R.TRACKS.at(-1));
  assert.deepEqual([R.minutes(0), R.minutes(185.9), R.minutes(NaN)], ["0:00", "3:05", "–:––"]);
});

test("background sounds are audible, never too loud and have no click where they start again", () => {
  let s = 7;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const kind of R.NOISES) {
    const x = R.noise(kind, 8000, random), jump = (i) => Math.abs(x.at(i) - x.at(i - 1)), usual = Math.max(...Array.from({ length: 4000 }, (_, i) => jump(20000 + i)));
    assert.equal(x.length, 8000 * R.SECONDS[kind]);
    assert.ok(x.every((v) => Math.abs(v) <= 1), kind);
    assert.ok(Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length) > 0.003, kind);
    assert.ok(jump(0) <= usual, kind);
  }
});
