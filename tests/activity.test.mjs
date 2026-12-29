import test from "node:test";
import assert from "node:assert/strict";
import { schema, defaults, modes } from "../src/lib/model.ts";
import {
  sets,
  activeMode,
  streak,
  moveTask,
  stage,
  recordSession,
  summary,
  topSongs,
} from "../src/lib/activity.ts";
import { agenda } from "../src/lib/tasks.ts";

test("Each mode has a distinct restorable layout with safe sizes", () => {
  const prefs = {
    ...defaults.prefs,
    layouts: sets,
    mode: "Work",
    scale: 110,
    glass: 15,
    sidebar: ["Games", "Home", "Tasks", "Projects", "Music"],
  };
  const saved = { ...defaults, prefs };
  assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(saved))), saved);
  for (const m of modes) assert.ok(sets[m].length);
  for (const layout of [
    [{ name: "Today", span: 4 }],
    [...sets.Default, sets.Default[0]],
  ])
    assert.ok(
      !schema.safeParse({
        ...saved,
        prefs: { ...prefs, layouts: { Default: layout } },
      }).success,
    );
});
test("Scheduled modes use local weekdays, rollover, priority and manual fallback", () => {
  const prefs = {
    mode: "Work",
    automatic: true,
    routines: [
      { mode: "Night", days: [1], from: "22:00", until: "06:00" },
      { mode: "Gaming", days: [2], from: "05:00", until: "09:00" },
    ],
  };
  const check = (d) => activeMode(prefs, new Date(d));
  assert.equal(check("2026-12-28T21:59"), "Work");
  assert.equal(check("2026-12-28T22:00"), "Night");
  assert.equal(check("2026-12-29T05:59"), "Night");
  assert.equal(check("2026-12-29T06:00"), "Gaming");
  assert.equal(check("2026-12-29T09:00"), "Work");
  assert.equal(
    activeMode({ ...prefs, automatic: false }, new Date("2026-12-28T23:45")),
    "Work",
  );
});
test("Habits preserve yesterday's streak until today ends", () => {
  const hits = ["2026-12-31", "2027-01-01", "2027-01-01"];
  assert.equal(streak(hits, "2027-01-01"), 2);
  assert.equal(streak(hits, "2027-01-02"), 2);
  assert.equal(streak(hits, "2027-01-03"), 0);
});
test("Board movement affects one date and task priority orders that day's agenda", () => {
  const date = "2026-12-29",
    task = { title: "B", start: date, completed: [], days: [2, 3], id: "test" };
  const next = moveTask(task, date, "In progress");
  assert.equal(stage(next, date), "In progress");
  const done = moveTask(next, date, "Done");
  assert.equal(stage(done, "2026-12-30"), "To do");
  assert.equal(stage(done, date), "Done");
  assert.equal(stage(moveTask(done, date, "To do"), date), "To do");
  assert.equal(
    agenda(
      [task, { ...task, title: "C", id: "priority", priority: "High" }],
      date,
      date,
    )[0].task.id,
    "priority",
  );
});
test("One process is counted once, split at local midnight, excluding long observation gaps", () => {
  const start = new Date("2026-12-31T23:59:49").getTime(),
    games = [
      { name: "Alpha", id: "game" },
      { name: "Also Alpha", id: "copy" },
    ];
  const session = () => ({ session: "p1", startedAt: start - 90000 });
  const run = (old, seconds) =>
    recordSession(
      old.log,
      games,
      session,
      old.snapshot,
      start + seconds * 1000,
    );
  let now = run({ log: [], snapshot: new Map() }, 0);
  assert.equal(now.log.length, 0);
  now = run(now, 25);
  now = run(now, 35);
  assert.equal(summary(now.log, "2026-12-31", "2026-12-31").seconds, 11);
  assert.equal(summary(now.log, "2027-01-01", "2027-01-01").seconds, 24);
  now = run(now, 500);
  assert.deepEqual(summary(now.log, "", "2099-01-01"), {
    seconds: 35,
    ranking: [["Alpha", 35]],
  });
});
test("Most played combines repeated IDs and keeps latest metadata", () => {
  const song = (video, title) => ({ track: { video, title } });
  const top = topSongs([
    song("a", "New"),
    song("b", "Another"),
    song("a", "Old"),
  ]);
  assert.equal(top[0].track.title, "New");
  assert.equal(top[0].count, 2);
});
