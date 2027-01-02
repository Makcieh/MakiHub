import {
  Gamepad2,
  Square,
  Target,
  CalendarDays,
  CalendarCheck,
  Star,
  Play,
  Ellipsis,
  Pin,
} from "lucide-react";
import { Icon } from "../../components/ui";
import {
  controlGame,
  useSessions,
  modal,
  update,
  data,
} from "../../stores/hub";
import { Info } from "lucide-react";
import { gameAction } from "../../lib/playing";
import { planLabel, clockLabel } from "../../lib/plan";
import { useGameArtwork } from "./useGameArtwork";
import { type Game } from "../../lib/model";
export function GameCard({
  game: g,
  list = false,
  home = false,
}: {
  game: Game;
  list?: boolean;
  home?: boolean;
}) {
  const active = useSessions()(g);
  const { src: cover, icon, onError } = useGameArtwork(g);
  function patch(part: Partial<Game>) {
    update({
      games: data().games.map((x) => (x.id === g.id ? { ...x, ...part } : x)),
    });
  }
  return (
    <article
      onContextMenu={(e) => {
        e.preventDefault();
        modal({ kind: "details", game: g });
      }}
      className={"game " + (list ? "list " : "") + (home ? "home-game" : "")}
    >
      <button
        className={active ? "launch running" : "launch"}
        onClick={() => controlGame(g, active)}
        aria-label={gameAction(active) + " " + g.name}
        title={gameAction(active) + " " + g.name}
      >
        <div className={icon ? "cover game-icon" : "cover"}>
          {cover ? (
            <>
              {icon && !list && (
                <img
                  className="game-glow"
                  loading="lazy"
                  src={cover}
                  alt=""
                  aria-hidden="true"
                />
              )}
              <img
                className="game-image"
                loading="lazy"
                src={cover}
                alt=""
                onError={onError}
              />
            </>
          ) : (
            <Gamepad2 size={list ? 24 : 58} />
          )}
          {active?.multiple ? (
            <span className="playing-chip">
              <Gamepad2 size={16} />
            </span>
          ) : active ? (
            <span className="stop-chip">
              <Square fill="currentColor" size={13} />
              {!list && "Stop"}
            </span>
          ) : (
            <span className="play-chip">
              <Play fill="currentColor" size={17} />
            </span>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="truncate">{g.name}</h3>
          <small title={g.source ? "Detected on this PC" : "Manually added"}>
            {active ? <span className="live-game">Playing</span> : g.platform}
            {list &&
              " · " +
                g.playCount +
                " launches · " +
                (g.lastPlayed
                  ? new Date(g.lastPlayed).toLocaleDateString()
                  : "Never played")}
          </small>
        </div>
      </button>
      {!home && (
        <>
          <div className="game-plan-tools row">
            <Icon
              icon={Info}
              label={"Details for " + g.name}
              onClick={() => modal({ kind: "details", game: g })}
            />
            <Icon
              label={g.focus ? "Remove from Focus" : "Add to Focus"}
              size={16}
              icon={Target}
              aria-pressed={!!g.focus}
              className={g.focus ? "on" : ""}
              onClick={() => patch({ focus: !g.focus })}
            />
            <Icon
              label={
                g.schedule
                  ? "Edit schedule · " +
                    planLabel(g.schedule) +
                    " · " +
                    clockLabel(g.schedule.time)
                  : "Schedule game"
              }
              size={16}
              icon={g.schedule ? CalendarCheck : CalendarDays}
              className={g.schedule ? "on" : ""}
              onClick={() => modal({ kind: "plan", gameId: g.id })}
            />
          </div>
          <div className="tools row">
            <Icon
              label="Pin to Home"
              aria-pressed={g.pinned}
              className={g.pinned ? "on" : ""}
              icon={Pin}
              onClick={() => patch({ pinned: !g.pinned })}
            />
            <Icon
              label="Favorite"
              icon={Star}
              className={g.favorite ? "filled on" : ""}
              onClick={() => patch({ favorite: !g.favorite })}
            />
            <Icon
              label="Edit game"
              icon={Ellipsis}
              onClick={() => modal({ kind: "game", item: g })}
            />
          </div>
        </>
      )}
    </article>
  );
}
export const addGame = () => modal({ kind: "game" });
