import { moveTask } from "./activity.ts";
import type { Task } from "./model.ts";
import { asDate, shiftDay, weekOf } from "./plan.ts";

export function occurs(task: Task, day: string) {
  return task.days
    ? day >= task.start && task.days.includes(asDate(day).getDay())
    : day === task.start;
}
export function nextDate(task: Task, today: string) {
  if (!task.days) return task.start;
  let date = task.start > today ? task.start : today;
  for (let i = 0; i < 7; i++) {
    if (occurs(task, date)) return date;
    date = shiftDay(date, 1);
  }
  return task.start;
}
export function occurrence(task: Task, date: string) {
  return { task, date, done: task.completed.includes(date) };
}
export type Occurrence = ReturnType<typeof occurrence>;
export function agenda(tasks: Task[], today: string, selected: string | null) {
  return tasks
    .flatMap((task) => {
      if (selected && !occurs(task, selected)) {
        // Keep unfinished one-off work visible on today's agenda.
        if (
          selected !== today ||
          task.days ||
          task.start >= today ||
          task.completed.includes(task.start)
        )
          return [];
        return [occurrence(task, task.start)];
      }
      return [occurrence(task, selected ?? nextDate(task, today))];
    })
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        a.date.localeCompare(b.date) ||
        ["High", "Normal", "Low"].indexOf(a.task.priority ?? "Normal") -
          ["High", "Normal", "Low"].indexOf(b.task.priority ?? "Normal") ||
        (a.task.time ?? "99").localeCompare(b.task.time ?? "99") ||
        a.task.title.localeCompare(b.task.title),
    );
}
export function toggleDone(task: Task, day: string) {
  return moveTask(task, day, task.completed.includes(day) ? "To do" : "Done");
}
export function monthGrid(day: string) {
  const start = weekOf(day.slice(0, 7) + "-01")[0];
  return Array.from({ length: 42 }, (_, i) => shiftDay(start, i));
}
export function changeMonth(day: string, offset: number) {
  const first = asDate(day.slice(0, 7) + "-01");
  first.setMonth(first.getMonth() + offset);
  const end = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const last = Math.min(asDate(day).getDate(), end.getDate());
  return [
    first.getFullYear(),
    String(first.getMonth() + 1).padStart(2, "0"),
    String(last).padStart(2, "0"),
  ].join("-");
}
