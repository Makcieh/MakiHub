import { Gamepad2 } from "lucide-react";
import type { Game } from "../../lib/model";
import { gameAction } from "../../lib/playing";
import { controlGame, modal, useSessions } from "../../stores/hub";
import { useGameArtwork } from "../games/useGameArtwork";
import { PinRow } from "./PinRow";

function GameShortcut({ game }: { game: Game }) {
  const active = useSessions()(game);
  const { src, icon, onError } = useGameArtwork(game, "icon");
  const label = gameAction(active) + " " + game.name;
  return (
    <button
      className="home-game-pin"
      data-playing={!!active || undefined}
      title={label}
      aria-label={label}
      aria-description="Right-click for game details"
      onClick={() => controlGame(game, active)}
      onContextMenu={(event) => {
        event.preventDefault();
        modal({ kind: "details", game });
      }}
    >
      <span className="app-glyph" aria-hidden="true">
        {src ? (
          <img
            className={icon ? undefined : "pin-cover"}
            src={src}
            alt=""
            onError={onError}
          />
        ) : (
          <Gamepad2 size="90%" />
        )}
      </span>
    </button>
  );
}

export function PinnedGames({ games }: { games: Game[] }) {
  return (
    <PinRow kind="games" key={games[0].id} pins={games}>
      {(game) => <GameShortcut key={game.id} game={game} />}
    </PinRow>
  );
}
