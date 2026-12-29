import type { Game, PlaySchedule } from "./model.ts";

export const weekDays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export const weekOrder = [1, 2, 3, 4, 5, 6, 0];

// Store calendar dates in local time so midnight and daylight saving changes don't shift a plan.
export function localDay(date = new Date()) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export const asDate = (day: string) => new Date(day + "T12:00:00");
export function shiftDay(day: string, step: number) {
  const date = asDate(day);
  date.setDate(date.getDate() + step);
  return localDay(date);
}
export function weekOf(day: string) {
  const offset = weekOrder.indexOf(asDate(day).getDay());
  return weekOrder.map((_, i) => shiftDay(day, i - offset));
}
export function dueOn(plan: PlaySchedule | undefined, day: string) {
  if (!plan) return false;
  return plan.repeat === "once"
    ? plan.date === day
    : plan.days.includes(asDate(day).getDay());
}
export function gamesForDay(games: Game[], day: string) {
  return games
    .filter((g) => dueOn(g.schedule, day))
    .sort(
      (a, b) =>
        (a.schedule?.time ?? "99").localeCompare(b.schedule?.time ?? "99") ||
        a.name.localeCompare(b.name),
    );
}
export function planLabel(plan: PlaySchedule) {
  if (plan.repeat === "once")
    return asDate(plan.date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  if (plan.days.length === 7) return "Every day";
  if (plan.days.length === 1)
    return "Every " + weekDays[weekOrder.indexOf(plan.days[0])];
  return (
    "Every " +
    weekDays
      .filter((_, i) => plan.days.includes(weekOrder[i]))
      .map((d) => d.slice(0, 3))
      .join(", ")
  );
}
export function clockLabel(time?: string) {
  if (!time) return "Any time";
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}
