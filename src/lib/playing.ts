import type { Game } from "./model.ts";

export type Session = {
  target: string;
  session: string;
  exe: string;
  startedAt: number;
  multiple: boolean;
};

export function gameAction(active?: Session) {
  if (!active) return "Launch";
  return active.multiple ? "View activity for" : "Stop";
}

export function playingGames(
  games: Game[],
  session: (game: Game) => Session | undefined,
) {
  const seen = new Set<string>();
  return games
    .flatMap((game) => {
      const active = session(game);
      if (!active || seen.has(active.session)) return [];
      seen.add(active.session);
      return [{ game, active }];
    })
    .sort((a, b) => b.active.startedAt - a.active.startedAt);
}

export function elapsed(startedAt: number, now: number) {
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const pad = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return (
    (hours ? hours + ":" : "") +
    pad(Math.floor(seconds / 60) % 60) +
    ":" +
    pad(seconds % 60)
  );
}
