import type { Data, Layout, Mode, Task, Game } from "./model.ts";
import { localDay, shiftDay } from "./plan.ts";
import { playingGames, type Session } from "./playing.ts";
export const sets: Record<Mode, Layout> = {
  Default: [
    { name: "Games", span: 2 },
    { name: "Music", span: 1 },
    { name: "Projects", span: 3 },
    { name: "Clock", span: 1 },
    { name: "Today", span: 1 },
    { name: "Notes", span: 1 },
  ],
  Work: [
    { name: "Today", span: 2 },
    { name: "Focus", span: 1 },
    { name: "Projects", span: 3 },
    { name: "Notes", span: 2 },
    { name: "Habits", span: 1 },
  ],
  Gaming: [
    { name: "Games", span: 2 },
    { name: "Stats", span: 1 },
    { name: "Music", span: 2 },
    { name: "Clock", span: 1 },
  ],
  Chill: [
    { name: "Music", span: 3 },
    { name: "Clock", span: 1 },
    { name: "Notes", span: 2 },
  ],
  Night: [
    { name: "Clock", span: 1 },
    { name: "Music", span: 2 },
    { name: "Notes", span: 2 },
    { name: "Habits", span: 1 },
  ],
  Focus: [
    { name: "Focus", span: 1 },
    { name: "Today", span: 2 },
  ],
};
export function activeMode(p: Data["prefs"], now: Date): Mode {
  if (p.automatic) {
    const t = now.toTimeString().slice(0, 5),
      day = now.getDay();
    const rule = p.routines?.find((r) =>
      r.from < r.until
        ? r.days.includes(day) && t >= r.from && t < r.until
        : (r.days.includes(day) && t >= r.from) ||
          (r.days.includes((day + 6) % 7) && t < r.until),
    );
    if (rule) return rule.mode;
  }
  return p.mode ?? "Default";
}
export function streak(dates: string[], day: string) {
  const hits = new Set(dates);
  let d = hits.has(day) ? day : shiftDay(day, -1),
    n = 0;
  while (hits.has(d)) {
    n++;
    d = shiftDay(d, -1);
  }
  return n;
}
export function stage(t: Task, d: string) {
  return t.completed.includes(d)
    ? "Done"
    : t.doing?.includes(d)
      ? "In progress"
      : "To do";
}
export function moveTask(t: Task, d: string, column: string) {
  const done = t.completed.filter((v) => v !== d),
    doing = (t.doing ?? []).filter((v) => v !== d);
  if (column === "Done") done.push(d);
  if (column === "In progress") doing.push(d);
  return {
    ...t,
    completed: done,
    ...(doing.length || t.doing ? { doing } : {}),
  };
}
export type Log = NonNullable<Data["playLog"]>;
export const duration = (n: number) =>
  n < 60
    ? Math.floor(n) + "s"
    : n < 3600
      ? Math.floor(n / 60) + "m"
      : Math.floor(n / 3600) + "h " + Math.floor((n / 60) % 60) + "m";
export function recordSession(
  log: Log,
  games: Game[],
  current: (g: Game) => Session | undefined,
  previous: Map<string, number>,
  now: number,
) {
  const snapshot = new Map<string, number>(),
    next = log.slice();
  for (const { game, active } of playingGames(games, current)) {
    const last = previous.get(active.session);
    snapshot.set(active.session, now);
    if (!last || now <= last || now - last > 120000) continue;
    let start = last;
    while (start < now) {
      const day = localDay(new Date(start)),
        boundary = new Date(shiftDay(day, 1) + "T00:00:00").getTime(),
        end = Math.min(now, boundary);
      const ix = next.findIndex(
        (r) =>
          r.session === active.session && r.game === game.id && r.day === day,
      );
      const row = {
        game: game.id,
        name: game.name,
        session: active.session,
        day,
        seconds: (next[ix]?.seconds ?? 0) + (end - start) / 1000,
        at: end,
      };
      if (ix < 0) next.unshift(row);
      else next[ix] = row;
      start = end;
    }
  }
  return { log: next, snapshot };
}
export function summary(log: Log, from: string, through: string) {
  const totals = new Map<string, number>();
  let seconds = 0;
  for (const r of log)
    if (r.day >= from && r.day <= through) {
      seconds += r.seconds;
      totals.set(r.name, (totals.get(r.name) ?? 0) + r.seconds);
    }
  return { seconds, ranking: [...totals].sort((a, b) => b[1] - a[1]) };
}
export function topSongs(history: NonNullable<Data["listening"]>) {
  const counts = new Map<
    string,
    { track: Data["queue"][number]; count: number }
  >();
  for (const { track } of history) {
    const old = counts.get(track.video);
    if (old) old.count++;
    else counts.set(track.video, { track, count: 1 });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}
