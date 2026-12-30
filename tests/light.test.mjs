import { test } from "node:test";
import assert from "node:assert/strict";
import { uniqueQueue } from "../src/lib/playback.ts";
import { conflicts, firstOverlap } from "../src/lib/agenda.ts";
import { schema, defaults } from "../src/lib/model.ts";

const tasks = [
  {
    id: "work",
    title: "Build",
    start: "2026-12-30",
    time: "10:00",
    end: "11:00",
    completed: [],
    days: [3],
  },
];
const games = [
  {
    id: "game",
    name: "Adventure",
    schedule: { repeat: "weekly", days: [3], time: "10:30" },
  },
];
test("task and game overlap checks respect recurring dates and completed work", () => {
  assert.equal(conflicts(tasks, games, "2026-12-30").length, 1);
  assert.equal(conflicts(tasks, games, "2026-12-29").length, 0);
  assert.equal(
    conflicts([{ ...tasks[0], completed: ["2026-12-30"] }], games, "2026-12-30")
      .length,
    0,
  );
  assert.equal(
    firstOverlap(tasks, games, "2026-12-31", [3], {
      id: "ggame",
      label: "Test",
      time: "10:45",
    }).day,
    "2027-01-06",
  );
  assert.equal(
    firstOverlap(tasks, games, "2026-12-30", undefined, {
      id: "ggame",
      label: "Test",
      time: "11:00",
    }),
    undefined,
  );
  assert.equal(
    conflicts([{ ...tasks[0], end: undefined }], games, "2026-12-30").length,
    0,
  );
});
test("midnight checks both an existing game and a new late session", () => {
  const overnight = [
    { ...games[0], schedule: { ...games[0].schedule, time: "23:40" } },
  ];
  const morning = [{ ...tasks[0], days: [4], time: "00:15", end: "00:45" }];
  assert.equal(conflicts(morning, overnight, "2026-12-31").length, 1);
  assert.equal(
    firstOverlap(morning, [], "2026-12-30", undefined, {
      id: "g1",
      label: "Evening",
      time: "23:50",
      minutes: 45,
    }).day,
    "2026-12-31",
  );
});
test("deduplication keeps the playing occurrence and position among remaining tracks", () => {
  const a = { video: "a" },
    b = { video: "b" },
    current = { video: "a", title: "playing" };
  const result = uniqueQueue([a, b, b, current, a], 3);
  assert.deepEqual(result, { queue: [b, current], index: 1 });
  assert.deepEqual(uniqueQueue([], 0), { queue: [], index: 0 });
});
test("existing libraries keep maintenance and dynamic themes opt-in", () => {
  const old = schema.parse(defaults);
  assert.equal(old.prefs.backupDays, undefined);
  assert.equal(old.prefs.downloadUpdates, undefined);
  assert.equal(old.prefs.dynamicTheme, undefined);
  assert.equal(
    schema.safeParse({
      ...defaults,
      prefs: { ...defaults.prefs, backupDays: 3 },
    }).success,
    false,
  );
});
