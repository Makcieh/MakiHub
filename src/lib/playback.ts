import type { Track as QueueItem } from "./model.ts";
export function uniqueQueue(queue: QueueItem[], index: number) {
  const seen = new Set<string>();
  const items = queue.filter((track, i) => {
    if (track.video === queue[index]?.video) return i === index;
    if (seen.has(track.video)) return false;
    seen.add(track.video);
    return true;
  });
  return { queue: items, index: Math.max(0, items.indexOf(queue[index])) };
}
import type { Data } from "./model.ts";

// Keep a single random draw per playback so the preview and the player agree.
export function nextIndex(
  { queue, index, prefs }: Pick<Data, "queue" | "index" | "prefs">,
  { shuffleRoll, queuedNext }: { shuffleRoll: number; queuedNext: boolean },
  action: "ended" | "skip" | "previous" = "ended",
) {
  if (!queue.length) return null;
  if (action !== "previous" && queuedNext && index + 1 < queue.length)
    return index + 1;
  if (action === "ended" && prefs.repeat === "track") return index;
  if (prefs.shuffle && queue.length > 1) {
    const offset = 1 + Math.floor(shuffleRoll * (queue.length - 1));
    return (index + offset) % queue.length;
  }
  if (
    action === "ended" &&
    prefs.repeat === "off" &&
    index === queue.length - 1
  )
    return null;
  return (
    (index + (action === "previous" ? -1 : 1) + queue.length) % queue.length
  );
}
