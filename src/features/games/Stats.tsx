import { useState } from "react";
import { Gamepad2 } from "lucide-react";
import { GameThumb } from "./Planner";
import type { Game } from "../../lib/model";
import { prefs, useHub } from "../../stores/hub";
import { duration, summary, streak } from "../../lib/activity";
import { localDay, weekOf, shiftDay, asDate } from "../../lib/plan";

function GameLabel({ game, name }: { game?: Game; name: string }) {
  return (
    <div className="row min-w-0">
      {game ? (
        <GameThumb game={game} preferIcon />
      ) : (
        <span className="plan-thumb">
          <Gamepad2 size={18} />
        </span>
      )}
      <b className="truncate" title={name}>
        {name}
      </b>
    </div>
  );
}

export function Stats({ compact = false }: { compact?: boolean }) {
  const rows = useHub((s) => s.data.playLog) ?? [],
    day = localDay(),
    [period, choose] = useState("Week");
  const games = useHub((s) => s.data.games);
  const limit = useHub((s) => s.data.prefs.playLimit ?? 0);
  const spans: Record<string, string> = {
    Today: day,
    Week: weekOf(day)[0],
    Month: day.slice(0, 8) + "01",
    Lifetime: "",
  };
  const { seconds, ranking } = summary(rows, spans[period], day);
  const byDay = new Map<string, number>();
  const byId = new Map(games.map((g) => [g.id, g]));
  const byName = new Map<string, Game>();
  for (const r of rows) {
    byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.seconds);
    // Rankings group by the name at play time, which can differ from today's title.
    const game = byId.get(r.game);
    if (game && !byName.has(r.name)) byName.set(r.name, game);
  }
  for (const g of games) if (!byName.has(g.name)) byName.set(g.name, g);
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
      <small>
        {streak([...byDay.keys()], day)} day streak ·{" "}
        {duration(summary(rows, spans.Month, day).seconds)} this month
      </small>
      {!compact && (
        <label className="row between">
          Daily limit reminder (all games)
          <select
            aria-label="Daily play limit"
            value={limit}
            onChange={(e) => prefs({ playLimit: Number(e.target.value) })}
          >
            {[0, 30, 60, 90, 120, 180, 240].map((n) => (
              <option key={n} value={n}>
                {n ? n + " min" : "Off"}
              </option>
            ))}
          </select>
        </label>
      )}
      {!!limit && (
        <progress
          max={limit * 60}
          value={byDay.get(day) ?? 0}
          aria-label="Daily playtime"
        />
      )}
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
          <GameLabel name={name} game={byName.get(name)} />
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
                <GameLabel
                  name={r.name}
                  game={byId.get(r.game) ?? byName.get(r.name)}
                />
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
