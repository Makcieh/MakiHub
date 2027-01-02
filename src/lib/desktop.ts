import { invoke, isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { web, type QuickApp, type Game } from "./model";
export const desktop = isTauri();
export const win = () => getCurrentWindow();
export function native<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  if (!desktop)
    return Promise.reject(
      new Error("Open the Windows app to use this feature."),
    );
  return invoke<T>(cmd, args);
}
export const setHubVisible = (visible: boolean) =>
  native<void>("set_hub_visible", { visible });

// Share requests between games and Quick Apps. A few large shortcut images
// can otherwise outweigh the rest of the icon cache combined.
const icons = new Map<string, { request: Promise<string>; chars: number }>();
const iconBudget = 2 * 1024 * 1024;
let cachedChars = 0;
function trimIcons() {
  for (const [key, entry] of icons) {
    if (icons.size <= 80 && cachedChars <= iconBudget) break;
    icons.delete(key);
    cachedChars -= entry.chars;
  }
}
export function windowsIcon(scan: number, kind: Game["kind"], target: string) {
  const key = JSON.stringify([scan, kind, target.toLowerCase()]);
  const cached = icons.get(key);
  if (cached) {
    icons.delete(key);
    icons.set(key, cached);
    return cached.request;
  }
  const request = native<string | null>("game_icon", { kind, target })
    .then((icon) => icon ?? "")
    .catch(() => "");
  const entry = { request, chars: 0 };
  icons.set(key, entry);
  trimIcons();
  void request.then((src) => {
    if (icons.get(key) !== entry) return;
    if (src.length > iconBudget) {
      icons.delete(key);
      return;
    }
    entry.chars = src.length;
    cachedChars += entry.chars;
    trimIcons();
  });
  return request;
}

// Use the same Windows target checks without recording gameplay or hiding the Hub.
export function launchApp({ kind, target }: QuickApp) {
  return native<void>("launch_game", { kind, target, args: "" });
}
export async function openWeb(url: string) {
  if (!web(url)) throw Error("Use an HTTP or HTTPS address.");
  if (desktop) await openUrl(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}
