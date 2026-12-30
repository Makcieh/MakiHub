import type { Task, Game } from "./model.ts";
import { occurs } from "./tasks.ts";
import { asDate, dueOn, shiftDay } from "./plan.ts";

export type Slot = {
  id: string;
  label: string;
  time: string;
  end?: string;
  minutes?: number;
};
function minute(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}
function starting(tasks: Task[], games: Game[], day: string) {
  const items: Slot[] = [];
  for (const t of tasks)
    if (t.time && occurs(t, day) && !t.completed.includes(day))
      items.push({ id: "t" + t.id, label: t.title, time: t.time, end: t.end });
  for (const g of games)
    if (g.schedule?.time && dueOn(g.schedule, day))
      items.push({
        id: "g" + g.id,
        label: g.name,
        time: g.schedule.time,
        minutes: g.planMinutes ?? 60,
      });
  return items;
}
function finish(s: Slot) {
  return s.end ? minute(s.end) : minute(s.time) + (s.minutes ?? 30);
}
function afterMidnight(slot: Slot): Slot | undefined {
  const minutes = finish(slot) - 1440;
  return minutes > 0
    ? { id: slot.id, label: slot.label, time: "00:00", minutes }
    : undefined;
}
function slots(tasks: Task[], games: Game[], day: string) {
  const rows = starting(tasks, games, day);
  for (const s of starting(tasks, games, shiftDay(day, -1))) {
    const tail = afterMidnight(s);
    if (tail) rows.push(tail);
  }
  return rows.sort((a, b) => a.time.localeCompare(b.time));
}
export function overlaps(a: Slot, b: Slot) {
  return minute(a.time) < finish(b) && minute(b.time) < finish(a);
}
export function conflicts(tasks: Task[], games: Game[], day: string) {
  const list = slots(tasks, games, day);
  const hits: string[] = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (
      let j = i + 1;
      j < list.length && minute(list[j].time) < finish(a);
      j++
    ) {
      hits.push(list[j].time + " · " + a.label + " / " + list[j].label);
      if (hits.length === 5) return hits;
    }
  }
  return hits;
}
export function firstOverlap(
  tasks: Task[],
  games: Game[],
  start: string,
  days: number[] | undefined,
  draft: Slot,
) {
  if (!start || !draft.time) return;
  for (let i = 0; i < (days ? 28 : 1); i++) {
    const day = shiftDay(start, i);
    if (days && !days.includes(asDate(day).getDay())) continue;
    const hit = slots(tasks, games, day).find(
      (s) => s.id !== draft.id && overlaps(s, draft),
    );
    if (hit) return { day, hit };
    const tail = afterMidnight(draft);
    if (tail) {
      const tomorrow = shiftDay(day, 1);
      const next = starting(tasks, games, tomorrow).find(
        (s) => s.id !== draft.id && overlaps(s, tail),
      );
      if (next) return { day: tomorrow, hit: next };
    }
  }
}
