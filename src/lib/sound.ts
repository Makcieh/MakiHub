import type { Track } from "./model.ts";
export const localSong = (id?: string) => !!id?.startsWith("local:");
export function uniqueTracks(items: Track[]) {
  const seen = new Set<string>();
  return items.filter((t) => !seen.has(t.video) && seen.add(t.video));
}
export function parseLyrics(s: string) {
  return s
    .split(/\r?\n/)
    .flatMap((line) => {
      const text = line.replace(/\[[^\]]+\]/g, "").trim();
      return [...line.matchAll(/\[(\d+):([0-5]\d(?:\.\d+)?)\]/g)].map((m) => ({
        seconds: Number(m[1]) * 60 + Number(m[2]),
        text,
      }));
    })
    .sort((a, b) => a.seconds - b.seconds);
}

let opening: Promise<IDBDatabase> | undefined;
export async function audioStore(
  key: string,
  value?: Blob | string | null,
): Promise<Blob | string | undefined> {
  const db = await (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("makihub-audio", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      "files",
      value === undefined ? "readonly" : "readwrite",
    );
    const store = tx.objectStore("files");
    const req =
      value === undefined
        ? store.get(key)
        : value === null
          ? store.delete(key)
          : store.put(value, key);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
export function localArt(id: string) {
  const hue = Array.from(id).reduce(
    (n, c) => (31 * n + c.charCodeAt(0)) % 360,
    0,
  );
  return (
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300"><defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="hsl(' +
        hue +
        ',70%,65%)"/><stop offset="1" stop-color="#161127"/></linearGradient></defs><path fill="url(#a)" d="M0 0h480v300H0z"/><g fill="#100c21" opacity=".7"><circle cx="240" cy="150" r="125"/><circle cx="240" cy="150" r="49" fill="url(#a)"/><circle cx="240" cy="150" r="8"/></g><circle cx="240" cy="150" r="102" stroke="#ffffff25" fill="none"/></svg>',
    )
  );
}
