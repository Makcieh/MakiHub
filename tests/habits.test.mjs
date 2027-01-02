import assert from "node:assert/strict";
import test from "node:test";
import { defaults, schema } from "../src/lib/model.ts";
import {
  checkIn,
  dailyHabits,
  importGroups,
  inWindow,
  removeGroup,
  sortedGroups,
  commonDates,
} from "../src/lib/habits.ts";

const early = {
  id: "early",
  name: "Before work",
  from: "04:00",
  until: "06:00",
};
const today = "2027-01-02";
const habit = {
  id: "h1",
  name: "Stretch",
  dates: ["2026-12-31", "2027-01-01"],
};

test("No automatic groups on an empty library, or after removing all groups", () => {
  assert.deepEqual(importGroups(), []);
  assert.deepEqual(importGroups([habit]), []);
  const morning = {
    id: "morning",
    name: "Morning",
    from: "06:00",
    until: "12:00",
  };
  assert.deepEqual(importGroups([], [morning, early]), [
    { ...early, dates: [] },
  ]);
  assert.deepEqual(importGroups([], [{ ...morning, name: "Prep" }]), [
    { ...morning, name: "Prep", dates: [] },
  ]);
  assert.deepEqual(importGroups([{ ...habit, groupId: "morning" }], []), []);
  assert.deepEqual(importGroups([{ ...habit, groupId: "morning" }]), [
    { ...morning, dates: habit.dates },
  ]);
});

test("Custom names and optional local windows support overnight and all-day routines", () => {
  const free = { id: "free", name: "Read" };
  assert.equal(sortedGroups([free, early])[0].id, early.id);
  assert.equal(inWindow(free, "05:00"), false);
  assert.equal(inWindow(early, "03:59"), false);
  assert.equal(inWindow(early, "04:00"), true);
  assert.equal(inWindow(early, "05:59"), true);
  assert.equal(inWindow(early, "06:00"), false);
  const overnight = { ...early, from: "23:15", until: "01:00" };
  for (const time of ["23:15", "00:00", "00:59"])
    assert.equal(inWindow(overnight, time), true);
  assert.equal(inWindow(overnight, "01:00"), false);
  assert.equal(inWindow(overnight, "12:00"), false);
  assert.ok(schema.safeParse({ ...defaults, habitGroups: [free] }).success);
  for (const change of [
    { from: "24:00" },
    { until: "04:00" },
    { name: " " },
    { from: undefined },
    { dates: ["bad"] },
  ]) {
    assert.equal(
      schema.safeParse({ ...defaults, habitGroups: [{ ...early, ...change }] })
        .success,
      false,
    );
  }
  assert.equal(
    schema.safeParse({ ...defaults, habitGroups: [early, early] }).success,
    false,
  );
});

test("Only dates shared by every old member count, and moving a habit preserves group history", () => {
  const members = [
    { ...habit, groupId: "early" },
    { id: "h2", groupId: "early", name: "Water", dates: ["2027-01-01", today] },
  ];
  const groups = importGroups(members, [early]);
  assert.deepEqual(groups[0].dates, ["2027-01-01"]);
  const checked = checkIn(groups, "early", today);
  const saved = schema.parse(
    JSON.parse(
      JSON.stringify({ ...defaults, habits: [habit], habitGroups: checked }),
    ),
  );
  const stats = dailyHabits(
    saved.habits,
    importGroups(saved.habits, saved.habitGroups),
    today,
  );
  assert.deepEqual(stats.top, { run: 2, name: "Before work" });
  assert.deepEqual(
    stats.week.map((x) => x.count),
    [0, 0, 0, 0, 0, 1, 1],
  );
  assert.equal(stats.completed, 1);
  assert.deepEqual(stats.ungrouped, [habit]);
  assert.deepEqual(checkIn(checked, "early", today), groups);
  assert.equal(dailyHabits(members, checked, "2027-01-04").top, undefined);
  assert.deepEqual(commonDates([habit]), habit.dates);
});

test("A single group contributes at most one completion, independent of its member count", () => {
  const groups = [
    { ...early, dates: [today, today] },
    { id: "free", name: "Read", dates: [] },
  ];
  const habits = [
    { ...habit, groupId: "early" },
    { ...habit, id: "other", groupId: "early" },
  ];
  const stats = dailyHabits(habits, groups, today);
  assert.equal(stats.completed, 1);
  assert.equal(stats.week.at(-1).count, 1);
  assert.equal(stats.sections[0].items.length, 2);
  assert.equal(stats.sections[0].run, 1);
  assert.equal(
    dailyHabits(habits, checkIn(groups, "free", today), today).completed,
    2,
  );
  const removed = removeGroup(groups, habits, "early");
  assert.equal(removed.habitGroups.length, 1);
  assert.deepEqual(removed.habits[0].dates, habit.dates);
  assert.equal(removed.habits[0].groupId, undefined);
});
