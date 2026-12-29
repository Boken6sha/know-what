import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as K from "../web/klang.mjs";
import { normalise } from "../web/logic.mjs";

test("every world has a song for the map and one for the date", () => {
  assert.deepEqual([...K.SONGS].sort(), ["1-date", "1-karte", "2-date", "2-karte", "3-date", "3-karte"]);
  for (const name of K.SONGS) assert.equal(readFileSync(new URL(`../web/spiel/lied-${name}.ogg`, import.meta.url)).toString("latin1", 0, 4), "OggS", name);
});

test("pitches", () => {
  assert.equal(K.hertz(69), 440);
});

test("without a sound device the game stays quiet instead of breaking", () => {
  K.setSound({ gameMusic: 100, gameEffects: 100 });
  K.music("1-karte");
  K.effect("richtig");
  K.stop();
  assert.equal(K.nowPlaying(), "");
  K.setSound({ gameMusic: "?", gameEffects: -7 });
});

test("music and effects have a loudness of their own and can be off", () => {
  assert.deepEqual([{}, { gameMusic: 20 }, { gameMusic: 20, gameMusicOff: true }, { gameMusic: 900 }, { gameMusic: "?" }].map((s) => K.levelOf(s, "gameMusic")), [65, 20, 0, 100, 65]);
  assert.equal(K.levelOf({ gameMusicOff: true, gameEffects: 40 }, "gameEffects"), 40);
});

test("the old choice of sounds becomes the two controls", () => {
  const now = (settings) => { const s = normalise({ settings }).settings; assert.ok(!("gameSound" in s) && !("gameVolume" in s)); return K.CONTROLS.map((name) => K.levelOf(s, name)); };
  assert.deepEqual(now({ gameSound: "alles", gameVolume: "laut" }), [100, 100]);
  assert.deepEqual(now({ gameSound: "klaenge", gameVolume: "leise" }), [0, 35]);
  assert.deepEqual(now({ gameSound: "aus", gameVolume: "mittel" }), [0, 0]);
  assert.deepEqual(now({ gameMusic: 10, gameEffectsOff: true }), [10, 0]);
});
