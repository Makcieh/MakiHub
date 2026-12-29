import { useEffect, useState } from "react";
import { ChevronDown, Square } from "lucide-react";
import { Dialog } from "../../components/ui";
import { modal, useGames, useSessions, controlGame } from "../../stores/hub";
import { playingGames, elapsed } from "../../lib/playing";
import { GameThumb } from "./Planner";

function Duration({ start }: { start: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => {
      if (!document.hidden) setNow(Date.now());
    };
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  if (!start) return null;
  return (
    <span
      className="game-duration"
      title={"Game open since " + new Date(start).toLocaleString()}
    >
      {elapsed(start, now)}
    </span>
  );
}

export function PlayingStatus() {
  const games = playingGames(useGames(), useSessions());
  const current = games[0];
  if (!current) return null;
  const { game, active } = current;
  return (
    <button
      className="row playing-status"
      aria-haspopup="dialog"
      title={games.map(({ game }) => game.name).join(" · ")}
      onClick={() => modal({ kind: "playing" })}
    >
      <GameThumb game={game} />
      <span className="live-game">Now playing</span>
      <strong className="truncate" aria-live="polite">
        {game.name}
      </strong>
      {games.length > 1 && <b>+{games.length - 1}</b>}
      <Duration start={active.startedAt} />
      <ChevronDown size={14} />
    </button>
  );
}

export function PlayingDialog() {
  const games = playingGames(useGames(), useSessions());
  return (
    <Dialog title="Games now playing" wide>
      {games.length === 0 && <p>No games are running.</p>}
      {games.map(({ game, active }) => (
        <div key={active.session} className="row active-session">
          <GameThumb game={game} />
          <div className="min-w-0 flex-1">
            <h3 title={game.name} className="truncate">
              {game.name}
            </h3>
            <small>
              {game.platform} · <Duration start={active.startedAt} />
            </small>
            {active.multiple && (
              <p>Multiple windows detected. Exit from inside the game.</p>
            )}
          </div>
          {!active.multiple && (
            <button
              className="secondary stop-session"
              aria-label={"Stop " + game.name}
              onClick={() => controlGame(game, active)}
            >
              <Square fill="currentColor" />
              Stop
            </button>
          )}
        </div>
      ))}
    </Dialog>
  );
}
