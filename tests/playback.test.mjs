import test from "node:test";
import assert from "node:assert/strict";
import { nextIndex } from "../src/lib/playback.ts";
import { defaults, moveQueue } from "../src/lib/model.ts";

const library = (index, repeat = "off", shuffle = false) => ({
  queue: ["first", "second", "third", "fourth"],
  index,
  prefs: { ...defaults.prefs, shuffle, repeat },
});
const state = { shuffleRoll: 0.99, queuedNext: false };

test("Up next handles an empty queue, the last track and manual skips", () => {
  assert.equal(nextIndex(defaults, state), null);
  assert.equal(nextIndex(library(0), state), 1);
  assert.equal(nextIndex(library(3), state), null);
  assert.equal(nextIndex(library(3), state, "skip"), 0);
  assert.equal(nextIndex(library(0), state, "previous"), 3);
});

test("Repeat previews the actual next track and can be skipped", () => {
  assert.equal(nextIndex(library(3, "queue"), state), 0);
  assert.equal(nextIndex(library(1, "track", true), state), 1);
  assert.equal(nextIndex(library(1, "track"), state, "skip"), 2);
});

test("Shuffle preview is stable and excludes the current track", () => {
  for (const index of [0, 1, 2, 3]) {
    const data = library(index, "off", true);
    const choices = [0, 0.5, 0.99999].map((shuffleRoll) => {
      const draw = { ...state, shuffleRoll };
      const preview = nextIndex(data, draw);
      assert.equal(nextIndex(data, draw, "skip"), preview);
      assert.notEqual(preview, index);
      return preview;
    });
    assert.equal(new Set(choices).size, 3);
  }
  assert.equal(
    nextIndex({ ...library(0, "off", true), queue: ["one"] }, state),
    null,
  );
});

test("Explicit Play next works from either side of the current track, even on shuffle", () => {
  const data = library(1, "off", true);
  for (const from of [0, 3]) {
    const moved = {
      ...data,
      ...moveQueue(data, from, from > data.index ? 2 : 1),
    };
    const forced = { ...state, queuedNext: true };
    assert.equal(moved.queue[moved.index], "second");
    assert.equal(moved.queue[nextIndex(moved, forced)], data.queue[from]);
    assert.equal(nextIndex(moved, forced), nextIndex(moved, forced, "skip"));
  }
});
