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
// Only cache recent Windows icons in memory. Games and Quick Apps share pending requests.
const icons = new Map<string, Promise<string>>();
export function windowsIcon(scan: number, kind: Game["kind"], target: string) {
  const key = JSON.stringify([scan, kind, target.toLowerCase()]);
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

// Use the same Windows target checks without recording gameplay or hiding the Hub.
export function launchApp({ kind, target }: QuickApp) {
  return native<void>("launch_game", { kind, target, args: "" });
}
export async function openWeb(url: string) {
  if (!web(url)) throw Error("Use an HTTP or HTTPS address.");
  if (desktop) await openUrl(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}
