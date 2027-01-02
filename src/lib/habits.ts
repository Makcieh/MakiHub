import type { Habit, HabitGroup } from "./model.ts";
import { streak } from "./activity.ts";
import { shiftDay } from "./plan.ts";

// The old UI could store group IDs without storing the corresponding presets.
// Recover only presets that were actually used, never seed a new library.
const legacyGroups: HabitGroup[] = [
  { id: "morning", name: "Morning", from: "06:00", until: "12:00" },
  { id: "afternoon", name: "Afternoon", from: "12:00", until: "18:00" },
  { id: "evening", name: "Evening", from: "18:00", until: "00:00" },
];

export function commonDates(members: Habit[]) {
  if (!members.length) return [];
  let days = [...new Set(members[0].dates)];
  for (const member of members.slice(1)) {
    if (!days.length) break;
    const checked = new Set(member.dates);
    days = days.filter((day) => checked.has(day));
  }
  return days;
}

export function importGroups(habits: Habit[] = [], groups = legacyGroups) {
  const result: HabitGroup[] = [];
  for (const group of groups) {
    if (group.dates) {
      result.push(group);
      continue;
    }
    const members = habits.filter((h) => h.groupId === group.id);
    const preset = legacyGroups.find((g) => g.id === group.id);
    if (
      !members.length &&
      preset &&
      group.name === preset.name &&
      group.from === preset.from &&
      group.until === preset.until
    )
      continue;
    // Snapshot once so changing the list later doesn't rewrite a group's past.
    result.push({ ...group, dates: commonDates(members) });
  }
  return result;
}

export function inWindow({ from, until }: HabitGroup, time: string) {
  if (!from || !until) return false;
  return from < until
    ? time >= from && time < until
    : time >= from || time < until;
}

export function sortedGroups(groups: HabitGroup[] = []) {
  return [...groups].sort(
    (a, b) =>
      (a.from ?? "99").localeCompare(b.from ?? "99") ||
      (a.until ?? "99").localeCompare(b.until ?? "99"),
  );
}

export function removeGroup(groups: HabitGroup[], habits: Habit[], id: string) {
  return {
    habitGroups: groups.filter((g) => g.id !== id),
    habits: habits.map((h) =>
      h.groupId === id ? { ...h, groupId: undefined } : h,
    ),
  };
}

export function checkIn(groups: HabitGroup[], id: string, today: string) {
  return groups.map((g) => {
    if (g.id !== id) return g;
    const dates = g.dates ?? [];
    return {
      ...g,
      dates: dates.includes(today)
        ? dates.filter((day) => day !== today)
        : [...dates, today],
    };
  });
}

export function dailyHabits(
  habits: Habit[],
  groups: HabitGroup[],
  today: string,
) {
  const week = Array.from({ length: 7 }, (_, i) => ({
    day: shiftDay(today, i - 6),
    count: 0,
  }));
  const buckets = new Map(groups.map((g) => [g.id, [] as Habit[]]));
  const ungrouped: Habit[] = [];
  for (const h of habits) (buckets.get(h.groupId ?? "") ?? ungrouped).push(h);
  let top: { name: string; run: number } | undefined;
  const sections = sortedGroups(groups).map((group) => {
    const dates = group.dates ?? [];
    const days = new Set(dates);
    for (const point of week) if (days.has(point.day)) point.count++;
    const run = streak(dates, today);
    if (run > (top?.run ?? 0)) top = { name: group.name, run };
    return { group, items: buckets.get(group.id)!, run, done: days.has(today) };
  });
  return { sections, ungrouped, week, top, completed: week[6].count };
}
