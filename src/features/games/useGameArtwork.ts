import { useEffect, useState } from "react";
import { windowsIcon, desktop } from "../../lib/desktop";
import { gameArt, type Game } from "../../lib/model";
import { useHub } from "../../stores/hub";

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
  const smallIcon = small && !failed.includes(small) ? small : "";
  const file =
    (kind === "exe" && /\.exe$/i.test(target)) ||
    (kind === "lnk" && /\.lnk$/i.test(target));
  const request =
    desktop &&
    target &&
    (file || kind === "app") &&
    (mode === "icon"
      ? !smallIcon
      : !custom && (!art || (!game.source && file)));
  const key = request ? JSON.stringify([scan, kind, target.toLowerCase()]) : "";
  useEffect(() => {
    if (!key) return;
    let current = true;
    const timer = window.setTimeout(
      () => {
        windowsIcon(scan, kind, target).then((src) => {
          if (current) setIcon({ key, src });
        });
      },
      mode === "preview" ? 220 : 0,
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [key, kind, target, mode, scan]);
  const windows =
    key && key === icon.key && !failed.includes(icon.src) ? icon.src : "";
  const src = smallIcon || windows || custom || art;
  return {
    src,
    icon:
      !!(smallIcon || windows) ||
      (!!src &&
        !custom &&
        !src.startsWith("data:image/jpeg;") &&
        !src.endsWith(".jpeg")),
    loading: !!key && key !== icon.key,
    onError: () =>
      setFailed((prev) => [...prev.filter((v) => v !== src).slice(-2), src]),
  };
}
