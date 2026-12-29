import { invoke, isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { web } from "./model";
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
export async function openWeb(url: string) {
  if (!web(url)) throw Error("Use an HTTP or HTTPS address.");
  if (desktop) await openUrl(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}
