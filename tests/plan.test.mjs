import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  schema,
  playSchedule,
  scanSummary,
  installedArtwork,
  reconcileGames,
  visibleGames,
} from "../src/lib/model.ts";
import {
  localDay,
  weekOf,
  dueOn,
  gamesForDay,
  planLabel,
} from "../src/lib/plan.ts";

test("Calendar weeks start on Monday and span the new year in local time", () => {
  assert.equal(localDay(new Date(2026, 0, 5, 0, 10)), "2026-01-05");
  assert.deepEqual(weekOf("2027-01-03"), [
    "2026-12-28",
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
  ]);
});

test("Weekly plans recur on each selected day and one-time plans stay on their date", () => {
  const weekly = { repeat: "weekly", days: [1, 3] };
  const once = { repeat: "once", date: "2026-12-28" };
  assert.equal(planLabel({ ...weekly, days: [1] }), "Every Monday");
  assert.ok(dueOn(weekly, once.date));
  assert.ok(dueOn(weekly, "2026-12-30"));
  assert.ok(!dueOn(weekly, "2026-12-29"));
  assert.ok(dueOn(weekly, "2027-01-04"));
  assert.ok(!dueOn(once, "2027-01-04"));
  assert.ok(dueOn(once, once.date));
  const games = [
    { name: "Any", schedule: weekly },
    { name: "Evening", schedule: { ...once, time: "18:30" } },
    { name: "Morning", schedule: { ...weekly, time: "07:15" } },
    { name: "Unscheduled" },
  ];
  assert.deepEqual(
    gamesForDay(games, once.date).map((g) => g.name),
    ["Morning", "Evening", "Any"],
  );
});

test("Invalid calendar dates, weekdays and times cannot be saved", () => {
  for (const days of [[], [1, 1], [-1], [7], [1.5]])
    assert.ok(!playSchedule.safeParse({ repeat: "weekly", days }).success);
  assert.ok(
    !playSchedule.safeParse({ repeat: "once", date: "2026-02-29" }).success,
  );
  assert.ok(
    !playSchedule.safeParse({ repeat: "weekly", days: [1], time: "24:00" })
      .success,
  );
});

test("Focus and schedule survive saving, disappearance and rediscovery", () => {
  const found = [
    {
      kind: "uri",
      target: "steam://rungameid/123",
      source: "steam:123",
      platform: "Steam",
      name: "Example",
      art: "",
    },
  ];
  const installed = installedArtwork(found);
  const absent = installedArtwork([]);
  assert.deepEqual(scanSummary([], found, null), {
    count: 1,
    added: 1,
    returned: 0,
    missing: 0,
  });
  const [game] = reconcileGames([], found);
  const schedule = { repeat: "weekly", days: [1], time: "19:30" };
  const saved = schema.parse(
    JSON.parse(
      JSON.stringify({
        ...defaults,
        games: [{ ...game, focus: true, schedule }],
      }),
    ),
  ).games;
  assert.deepEqual(scanSummary(saved, found, installed), {
    count: 1,
    added: 0,
    returned: 0,
    missing: 0,
  });
  assert.equal(scanSummary(saved, [], installed).missing, 1);
  assert.deepEqual(visibleGames(saved, absent), []);
  assert.deepEqual(scanSummary(saved, found, absent), {
    count: 1,
    added: 0,
    returned: 1,
    missing: 0,
  });
  const visible = visibleGames(reconcileGames(saved, found), installed);
  assert.equal(visible.length, 1);
  assert.ok(visible[0].focus);
  assert.deepEqual(visible[0].schedule, schedule);
});
