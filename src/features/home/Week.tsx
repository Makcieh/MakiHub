import { useMemo, useState } from "react";
import { useHub, useGames, prefs, go } from "../../stores/hub";
import { localDay, asDate, weekOf, dueOn, shiftDay } from "../../lib/plan";
import { occurs } from "../../lib/tasks";
import { duration } from "../../lib/activity";
import { conflicts } from "../../lib/agenda";

export function Week({ date }: { date: Date }) {
  const { tasks, projects, sessions, prefs: p } = useHub((s) => s.data);
  const [open, toggle] = useState(false);
  const games = useGames(),
    day = localDay(date),
    goal = p.weeklyGoal ?? 10;
  const { done, focus, next } = useMemo(() => {
    const days = weekOf(day);
    const done = tasks.reduce(
      (n, t) =>
        n +
        days.filter((d) => d <= day && occurs(t, d) && t.completed.includes(d))
          .length,
      0,
    );
    const focus = (sessions ?? []).reduce(
      (n, s) => n + (days.includes(s.day) && s.day <= day ? s.seconds : 0),
      0,
    );
    const next = !open
      ? []
      : Array.from({ length: 7 }, (_, i) => {
          const d = shiftDay(day, i);
          const entries = [
            ...tasks
              .filter((t) => occurs(t, d) && !t.completed.includes(d))
              .map((t) => ({
                name: t.title,
                time: t.time,
                page: "Tasks" as const,
              })),
            ...games
              .filter((g) => dueOn(g.schedule, d))
              .map((g) => ({
                name: g.name,
                time: g.schedule?.time,
                page: "Games" as const,
              })),
            ...projects
              .filter((proj) => proj.deadline === d)
              .map((proj) => ({
                name: proj.name + " · Deadline",
                time: undefined,
                page: "Projects" as const,
              })),
          ].sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));
          return {
            d,
            entries,
            clashes: entries.length ? conflicts(tasks, games, d) : [],
          };
        }).filter((row) => row.entries.length);
    return { done, focus, next };
  }, [open, day, games, projects, sessions, tasks]);
  return (
    <details
      className="card week-brief"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary>
        This week{" "}
        <span>
          {done} / {goal} tasks · {duration(focus)} focused
        </span>
        <progress value={done} max={goal} aria-label="Weekly task progress" />
      </summary>
      <label className="row between">
        Weekly task goal
        <input
          type="number"
          min={1}
          max={999}
          className="fit"
          defaultValue={goal}
          onBlur={(e) => {
            const n = e.target.valueAsNumber;
            if (e.target.validity.valid && Number.isInteger(n))
              prefs({ weeklyGoal: n });
            else e.target.value = String(goal);
          }}
        />
      </label>
      <h3>Next seven days</h3>
      {!next.length && <small>No upcoming plans or deadlines.</small>}
      {next.map(({ d, entries, clashes }) => (
        <div key={d} className="week-line">
          <b>
            {d === day
              ? "Today"
              : asDate(d).toLocaleDateString(undefined, {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                })}
          </b>
          <div>
            {entries.map((it, i) => (
              <button
                className="selection-link text-left block"
                onClick={() => go(it.page)}
                key={i}
              >
                {it.time ?? "Anytime"} · {it.name}
              </button>
            ))}
            {clashes.map((c, i) => (
              <small key={i}>Overlap · {c}</small>
            ))}
          </div>
        </div>
      ))}
    </details>
  );
}
