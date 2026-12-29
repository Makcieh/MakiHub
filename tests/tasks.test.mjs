import test from "node:test";
import assert from "node:assert/strict";
import {
  agenda,
  occurs,
  changeMonth,
  monthGrid,
  nextDate,
  toggleDone,
} from "../src/lib/tasks.ts";
import { schema, taskSchema, defaults } from "../src/lib/model.ts";
const task = {
  id: "t",
  title: "Review release",
  start: "2026-12-29",
  completed: [],
};
const weekly = { ...task, days: [1, 4] };
test("Weekly reminders respect the start date, year boundary, and weekday selection", () => {
  assert.equal(occurs(weekly, "2026-12-28"), false);
  assert.equal(occurs(weekly, "2026-12-29"), false);
  assert.equal(nextDate(weekly, "2026-12-01"), "2026-12-31");
  assert.equal(nextDate(weekly, "2027-01-01"), "2027-01-04");
  assert.equal(occurs(weekly, "2027-01-04"), true);
});
test("Recurring completion is per date and reversible", () => {
  const done = toggleDone(weekly, "2026-12-31");
  assert.ok(agenda([done], "2026-12-31", null)[0].done);
  assert.equal(agenda([done], "2027-01-04", "2027-01-04")[0].done, false);
  assert.deepEqual(toggleDone(done, "2026-12-31"), weekly);
});
test("Today includes unfinished one-off tasks before scheduled and anytime entries", () => {
  const today = "2027-01-04";
  const daily = {
    ...weekly,
    id: "two",
    days: [0, 1, 2, 3, 4, 5, 6],
    time: "11:00",
  };
  assert.deepEqual(
    agenda([weekly, daily, task], today, today).map(
      (x) => x.date + " " + (x.task.time ?? "-"),
    ),
    ["2026-12-29 -", "2027-01-04 11:00", "2027-01-04 -"],
  );
  assert.equal(agenda([task], today, "2027-01-05").length, 0);
  const done = toggleDone(task, task.start);
  assert.equal(agenda([done], today, today).length, 0);
  assert.ok(agenda([done], today, null)[0].done);
});
test("Calendar clamps month changes and uses a Monday-first six-week grid", () => {
  assert.equal(changeMonth("2028-01-31", 1), "2028-02-29");
  assert.equal(changeMonth("2027-01-01", -1), "2026-12-01");
  const grid = monthGrid("2026-12-29");
  assert.equal(grid[0], "2026-11-30");
  assert.equal(grid.at(-1), "2027-01-10");
});
test("Old libraries, task history, and local wallpaper round-trip through backups", () => {
  const previous = structuredClone(defaults);
  delete previous.tasks;
  delete previous.prefs.intensity;
  delete previous.prefs.blur;
  assert.deepEqual(schema.parse(previous), defaults);
  const lib = {
    ...defaults,
    tasks: [toggleDone(weekly, "2026-12-31")],
    prefs: {
      ...defaults.prefs,
      theme: "Dusk",
      wallpaper: "data:image/webp;base64,UklGRg==",
      intensity: 28,
      blur: 8,
    },
  };
  assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(lib))), lib);
  for (const wallpaper of [
    "https://site.test/a.jpg",
    "data:image/svg+xml;base64,AA==",
  ])
    assert.equal(
      schema.safeParse({ ...lib, prefs: { ...lib.prefs, wallpaper } }).success,
      false,
    );
  assert.equal(
    schema.safeParse({ ...lib, tasks: [weekly, weekly] }).success,
    false,
  );
  for (const invalid of [
    { days: [] },
    { days: [1, 1] },
    { time: "24:15" },
    { title: " " },
    { start: "2026-02-29" },
  ])
    assert.equal(taskSchema.safeParse({ ...task, ...invalid }).success, false);
});
