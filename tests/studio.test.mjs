import test from "node:test";
import assert from "node:assert/strict";
import { parseQuick, moveBlock } from "../src/lib/planning.ts";
import { parseLyrics, uniqueTracks, localSong } from "../src/lib/sound.ts";
import { defaults, schema } from "../src/lib/model.ts";
import { agenda } from "../src/lib/tasks.ts";
test("Quick entry handles weekdays, noon, midnight and year boundaries", () => {
  const day = "2026-12-31";
  assert.deepEqual(parseQuick("Review website every Monday at 9 AM", day), {
    start: day,
    title: "Review website",
    days: [1],
    time: "09:00",
  });
  assert.equal(parseQuick("Call tomorrow at 12 AM", day).start, "2027-01-01");
  assert.equal(parseQuick("Run daily at 12 pm", day).time, "12:00");
  assert.equal(parseQuick("Team weekdays 17:30", day).days.length, 5);
  assert.equal(parseQuick("Finish sprint 3", day).title, "Finish sprint 3");
  assert.throws(() => parseQuick("Run at 26:00", day));
});
test("Rescheduling preserves block length and completion without altering a series", () => {
  const start = "2026-12-30",
    day = "2027-01-02";
  const t = {
    id: "task",
    title: "Review",
    start,
    time: "10:30",
    end: "11:15",
    completed: [start],
    steps: [{ label: "Check", done: [start] }],
  };
  const moved = moveBlock(t, day, "16:00");
  assert.equal(moved.end, "16:45");
  assert.deepEqual(moved.steps[0].done, [day]);
  assert.equal(agenda([moved], day, day)[0].done, true);
  assert.throws(() => moveBlock({ ...t, days: [3] }, day, "09:00"));
  assert.throws(() => moveBlock(t, day, "23:55"));
});
test("Time-tag parsing supports repeated cues and blank metadata", () => {
  assert.deepEqual(parseLyrics("[ar:]\n[00:04.20][00:01.02]Check"), [
    { seconds: 1.02, text: "Check" },
    { seconds: 4.2, text: "Check" },
  ]);
});
test("Saved local tracks, sessions, reminders and templates survive validation", () => {
  const t = {
    video: "local:df19932b-1277-489c-970d-187620f5305b",
    artist: "Test",
    title: "Silence",
  };
  assert.equal(localSong(t.video), true);
  assert.equal(uniqueTracks([t, t]).length, 1);
  const x = {
    ...defaults,
    localTracks: [t],
    queue: [t],
    sessions: [
      { day: "2026-12-30", title: "Planning", task: "", seconds: 122 },
    ],
    inbox: [{ id: "m", at: 77, message: "Ready", again: 88 }],
    templates: [],
  };
  assert.deepEqual(schema.parse(x), x);
  assert.equal(
    schema.safeParse({ ...defaults, queue: [{ ...t, video: "local:bad" }] })
      .success,
    false,
  );
});
