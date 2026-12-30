import { useEffect, useState } from "react";
import { native, desktop } from "../../lib/desktop";
import { gameArt, type Game } from "../../lib/model";
import { useHub } from "../../stores/hub";

// The same game can be visible on Home, in the title bar and in a dialog.
// Share pending lookups. Keep icon bytes out of library.json and backups.
const icons = new Map<string, Promise<string>>();
function lookup(key: string, kind: Game["kind"], target: string) {
  let result = icons.get(key);
  if (!result) {
    result = native<string | null>("game_icon", { kind, target })
      .then((icon) => icon ?? "")
      .catch(() => "");
    icons.set(key, result);
    if (icons.size > 80) icons.delete(icons.keys().next().value!);
  }
  return result;
}
export function useGameArtwork(
  game: Game,
  mode: "cover" | "preview" | "icon" = "cover",
) {
  const small = useHub((s) =>
    mode === "icon" ? gameArt(game, s.installed, true) : "",
  );
  const installed = useHub((s) => gameArt(game, s.installed));
  const scan = useHub((s) => s.lastScan?.at ?? 0);
  const [failed, setFailed] = useState<string[]>([]);
  const [icon, setIcon] = useState({ key: "", src: "" });
  const target = game.target.trim();
  const kind = game.kind;
  const custom = game.cover && !failed.includes(game.cover) ? game.cover : "";
  const art = installed && !failed.includes(installed) ? installed : "";
  const file =
    (kind === "exe" && /\.exe$/i.test(target)) ||
    (kind === "lnk" && /\.lnk$/i.test(target));
  const request =
    desktop &&
    target &&
    !custom &&
    (file || kind === "app") &&
    (!art || (!game.source && file));
  const key = request ? JSON.stringify([scan, kind, target.toLowerCase()]) : "";
  useEffect(() => {
    if (!key) return;
    let current = true;
    const timer = window.setTimeout(
      () => {
        lookup(key, kind, target).then((src) => {
          if (current) setIcon({ key, src });
        });
      },
      mode === "preview" ? 220 : 0,
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [key, kind, target, mode]);
  const windows =
    key && key === icon.key && !failed.includes(icon.src) ? icon.src : "";
  const src =
    (small && !failed.includes(small) && small) || custom || windows || art;
  return {
    src,
    icon: !!src && !custom && !src.startsWith("data:image/jpeg;"),
    loading: !!key && key !== icon.key,
    onError: () =>
      setFailed((prev) => [...prev.filter((v) => v !== src).slice(-2), src]),
  };
}
