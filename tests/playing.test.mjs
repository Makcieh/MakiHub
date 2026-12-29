import test from "node:test";
import assert from "node:assert/strict";
import { playingGames, elapsed, gameAction } from "../src/lib/playing.ts";

test("Playing shows each running session once, newest first", () => {
  const library = [
    { name: "Older", target: "a" },
    { name: "Alias", target: "a" },
    { name: "Offline", target: "b" },
    { name: "New", target: "c" },
  ];
  const running = new Map([
    ["a", { session: "session1", startedAt: 100 }],
    ["c", { session: "session3", startedAt: 300 }],
  ]);
  const active = () =>
    playingGames(library, (g) => running.get(g.target)).map(
      ({ game }) => game.name,
    );
  assert.deepEqual(active(), ["New", "Older"]);
  running.delete("c");
  assert.deepEqual(active(), ["Older"]);
  running.clear();
  assert.deepEqual(active(), []);
});
test("Playing timer uses elapsed time including hour and day boundaries", () => {
  assert.equal(elapsed(2500, 1000), "00:00");
  assert.equal(elapsed(1000, 60999), "00:59");
  assert.equal(elapsed(1000, 61000), "01:00");
  assert.equal(elapsed(1000, 3601000), "1:00:00");
  assert.equal(elapsed(1000, 90003000), "25:00:02");
});
test("Multiple windows allow activity details without offering Stop", () => {
  assert.equal(gameAction(), "Launch");
  assert.equal(gameAction({ multiple: false }), "Stop");
  assert.equal(gameAction({ multiple: true }), "View activity for");
});
