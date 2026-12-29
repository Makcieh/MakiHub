import { useState } from "react";
import { useHub } from "../../stores/hub";
import { duration, summary } from "../../lib/activity";
import { localDay, weekOf, shiftDay, asDate } from "../../lib/plan";
export function Stats({ compact = false }: { compact?: boolean }) {
  const rows = useHub((s) => s.data.playLog) ?? [],
    day = localDay(),
    [period, choose] = useState("Week");
  const spans: Record<string, string> = {
    Today: day,
    Week: weekOf(day)[0],
    Month: day.slice(0, 8) + "01",
    Lifetime: "",
  };
  const { seconds, ranking } = summary(rows, spans[period], day);
  const byDay = new Map<string, number>();
  for (const r of rows) byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.seconds);
  const dates = Array.from({ length: compact ? 49 : 140 }, (_, i) =>
    shiftDay(weekOf(day)[6], i - (compact ? 48 : 139)),
  );
  return (
    <div className="stats-panel">
      <div className="row between">
        <div>
          <small>Time played</small>
          <h2>{duration(seconds)}</h2>
        </div>
        <select
          aria-label="Playtime period"
          value={period}
          onChange={(e) => choose(e.target.value)}
        >
          {Object.keys(spans).map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>
      <div
        className="heat"
        style={{ gridTemplateColumns: "repeat(" + dates.length / 7 + ",1fr)" }}
      >
        {dates.map((d) => {
          const t = byDay.get(d) ?? 0;
          return (
            <span
              key={d}
              title={d + " · " + duration(t)}
              style={{
                background: t ? "var(--accent)" : "var(--track)",
                opacity:
                  d > day ? 0.16 : t ? Math.min(0.38 + t / 14000, 1) : 0.52,
              }}
            />
          );
        })}
      </div>
      <small>
        {dates[0]} — {day} · Darker cells mean less time
      </small>
      {ranking.slice(0, compact ? 3 : 10).map(([name, t]) => (
        <div className="row between stat-line" key={name}>
          <b className="truncate">{name}</b>
          <small>{duration(t)}</small>
        </div>
      ))}
      {!ranking.length && (
        <p>Play a detected game with MakiHub running to start tracking.</p>
      )}
      {!compact && (
        <>
          <h3>Recent sessions</h3>
          {rows
            .slice()
            .sort((a, b) => b.at - a.at)
            .slice(0, 40)
            .map((r) => (
              <div
                key={r.day + r.session + r.game}
                className="row between stat-line"
              >
                <b>{r.name}</b>
                <small>
                  {asDate(r.day).toLocaleDateString()} · {duration(r.seconds)}
                </small>
              </div>
            ))}
        </>
      )}
    </div>
  );
}
