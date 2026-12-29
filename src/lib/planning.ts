import { asDate, shiftDay, weekDays, weekOrder } from "./plan.ts";
import type { Task } from "./model.ts";

export function parseQuick(input: string, day: string) {
  let title = input.trim(),
    start = day,
    time: string | undefined,
    days: number[] | undefined;
  const match = title.match(
    /\s+(?:at\s+)?(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/i,
  );
  if (match && (match[2] || match[3] || / at /i.test(match[0]))) {
    let hour = Number(match[1]);
    if (match[3]) {
      if (!hour || hour > 12) throw Error("Check the hour.");
      hour = (hour % 12) + (match[3].toLowerCase() === "pm" ? 12 : 0);
    }
    if (hour > 23) throw Error("Check the hour.");
    time = String(hour).padStart(2, "0") + ":" + (match[2] ?? "00");
    title = title.slice(0, match.index).trim();
  }
  const when = title.match(
    /\s+(today|tomorrow|daily|every day|weekdays|every (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))$/i,
  );
  if (when) {
    const phrase = when[1].toLowerCase();
    if (phrase === "tomorrow") start = shiftDay(day, 1);
    else if (phrase === "weekdays") days = [1, 2, 3, 4, 5];
    else if (phrase === "daily" || phrase === "every day") days = weekOrder;
    else if (phrase !== "today")
      days = [
        weekOrder[
          weekDays.findIndex((n) => n.toLowerCase() === phrase.slice(6))
        ],
      ];
    title = title.slice(0, when.index).trim();
  }
  if (!title || title.length > 160)
    throw Error("Enter a title of up to 160 characters.");
  return { title, start, time, days };
}

export function moveBlock(t: Task, day: string, time: string) {
  if (t.days) throw Error("Edit the repeating schedule to change weekdays.");
  const minutes = (s: string) =>
    Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const finish =
    t.end && t.time && time
      ? minutes(time) + minutes(t.end) - minutes(t.time)
      : 0;
  if (finish >= 1440) throw Error("This block would end after midnight.");
  const move = (d: string) => (d === t.start ? day : d);
  return {
    ...t,
    start: day,
    time: time || undefined,
    end: finish
      ? String(Math.floor(finish / 60)).padStart(2, "0") +
        ":" +
        String(finish % 60).padStart(2, "0")
      : undefined,
    completed: t.completed.map(move),
    doing: t.doing?.map(move),
    steps: t.steps?.map((s) => ({ ...s, done: s.done.map(move) })),
  };
}
export function shortDay(day: string) {
  return asDate(day).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}
