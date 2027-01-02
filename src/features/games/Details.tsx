import { useRef, useEffect } from "react";
import { Dialog, Field, Switch } from "../../components/ui";
import { localDay } from "../../lib/plan";
import type { Game } from "../../lib/model";
import {
  useHub,
  update,
  data,
  notify,
  modal,
  useSessions,
  controlGame,
  reminder,
} from "../../stores/hub";
import { toggle, current, usePlayer } from "../../stores/player";
import { readWallpaper } from "../settings/Appearance";
import { useGameArtwork } from "./useGameArtwork";
import { gameAction } from "../../lib/playing";
export function GameDetails({ game }: { game: Game }) {
  const g = useHub((s) => s.data.games.find((x) => x.id === game.id)) ?? game;
  const { src, onError } = useGameArtwork(g);
  const active = useSessions()(g);
  const records =
    useHub((s) => s.data.playLog)?.filter((x) => x.game === game.id) ?? [];
  const total = Math.floor(records.reduce((n, x) => n + x.seconds, 0) / 60);
  const today = Math.floor(
    records
      .filter((x) => x.day === localDay())
      .reduce((n, x) => n + x.seconds, 0) / 60,
  );
  function save(p: Partial<Game>) {
    update({
      games: data().games.map((x) => (x.id === g.id ? { ...x, ...p } : x)),
    });
  }
  return (
    <Dialog title={g.name} wide>
      <section className="game-banner">
        {(g.banner || src) && (
          <img
            src={g.banner || src}
            alt=""
            onError={g.banner ? undefined : onError}
          />
        )}
        <div>
          <small>
            {g.platform} · {g.status ?? "In library"}
          </small>
          <h2>
            {total} min played · {today} today
          </h2>
          <p>
            {g.lastPlayed
              ? "Last launched " + new Date(g.lastPlayed).toLocaleDateString()
              : "No launches recorded"}
          </p>
        </div>
      </section>
      <div className="row flex-wrap">
        <button
          className="primary"
          onClick={() => {
            modal(null);
            void controlGame(g, active);
          }}
        >
          {gameAction(active)}
        </button>
        <button
          className="secondary"
          onClick={() => modal({ kind: "plan", gameId: g.id })}
        >
          Schedule
        </button>
        <button
          className="secondary"
          onClick={() => modal({ kind: "game", item: g })}
        >
          Edit game
        </button>
      </div>
      <Switch
        label="Add to wishlist"
        value={!!g.wishlist}
        onChange={(wishlist) => save({ wishlist })}
      />
      <Switch
        label="Pause music while playing"
        value={!!g.pauseMusic}
        onChange={(pauseMusic) => save({ pauseMusic })}
      />
      <div className="task-fields">
        {(["goal", "limit"] as const).map((k) => (
          <Field
            key={k}
            label={k === "goal" ? "Daily goal (min)" : "Limit reminder (min)"}
          >
            <input
              type="number"
              min="0"
              max="1440"
              placeholder="Off"
              value={g[k] || ""}
              onChange={(e) =>
                save({
                  [k]: Math.min(1440, Math.max(0, Number(e.target.value))),
                })
              }
            />
          </Field>
        ))}
      </div>
      {!!g.goal && <progress max={g.goal} value={today} />}
      <small>Limits send a reminder. They never force a game to close.</small>
      <Field label="Banner image">
        <input
          type="file"
          accept="image/jpeg,image/webp,image/png"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file)
              void readWallpaper(file, 1100, 620)
                .then((banner) => save({ banner }))
                .catch(notify);
          }}
        />
      </Field>
      {g.banner && (
        <button onClick={() => save({ banner: undefined })}>
          Reset banner
        </button>
      )}
    </Dialog>
  );
}
export function GameRules() {
  const session = useSessions();
  const {
    games,
    playLog,
    prefs: { playLimit },
  } = useHub((s) => s.data);
  const paused = useRef(""),
    sent = useRef(new Set<string>());
  const shouldPause = games.some((g) => g.pauseMusic && session(g));
  useEffect(() => {
    if (shouldPause && usePlayer.getState().playing) {
      paused.current = current()?.video ?? "";
      toggle();
    }
    if (!shouldPause && paused.current) {
      if (paused.current === current()?.video && !usePlayer.getState().playing)
        toggle();
      paused.current = "";
    }
  }, [shouldPause]);
  useEffect(() => {
    const today = localDay();
    if (
      playLimit &&
      !sent.current.has(today) &&
      games.some((g) => session(g)) &&
      (playLog ?? []).reduce(
        (n, r) => n + (r.day === today ? r.seconds : 0),
        0,
      ) >=
        playLimit * 60
    ) {
      sent.current.add(today);
      reminder(
        "Daily playtime limit reached · " + playLimit + " min across all games",
      );
    }
    for (const g of games) {
      if (!g.limit || !session(g)) continue;
      const id = g.id + today;
      if (
        !sent.current.has(id) &&
        (playLog ?? [])
          .filter((x) => x.game === g.id && x.day === today)
          .reduce((s, x) => s + x.seconds, 0) >=
          g.limit * 60
      ) {
        sent.current.add(id);
        reminder(g.name + " · Daily playtime limit reached");
      }
    }
  }, [games, playLog, session, playLimit]);
  return null;
}
