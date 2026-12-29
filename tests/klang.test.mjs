import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as K from "../web/klang.mjs";

test("every world has a song for the map and one for the date", () => {
  assert.deepEqual([...K.SONGS].sort(), ["1-date", "1-karte", "2-date", "2-karte", "3-date", "3-karte"]);
  for (const name of K.SONGS) assert.equal(readFileSync(new URL(`../web/spiel/lied-${name}.ogg`, import.meta.url)).toString("latin1", 0, 4), "OggS", name);
});

test("pitches", () => {
  assert.equal(K.hertz(69), 440);
});

test("without a sound device the game stays quiet instead of breaking", () => {
  K.setSound({ gameSound: "alles", gameVolume: "laut" });
  K.music("1-karte");
  K.effect("richtig");
  K.stop();
  assert.equal(K.nowPlaying(), "");
  K.setSound({ gameSound: "?", gameVolume: 7 });
});
