import { create } from "zustand";
import { data, modal, notify, prefs, update } from "./hub";
import { moveQueue, type Playlist, type Track } from "../lib/model";
import { nextIndex } from "../lib/playback";
export const usePlayer = create(() => ({
  playing: false,
  elapsed: 0,
  duration: 0,
  loading: false,
  shuffleRoll: Math.random(),
  queuedNext: false,
  sleepUntil: 0,
}));
const state = usePlayer.setState;
let player: YT.Player | undefined;
let ready: Promise<YT.Player> | undefined;
let sleepTimeout: number | undefined;
export function sleepTimer(minutes: number) {
  window.clearTimeout(sleepTimeout);
  const delay = minutes * 60_000;
  state({ sleepUntil: minutes ? Date.now() + delay : 0 });
  if (!minutes) return;
  sleepTimeout = window.setTimeout(() => {
    // Invalidate any loads still waiting for the iframe to initialize.
    request++;
    pendingList = undefined;
    player?.pauseVideo();
    state({ sleepUntil: 0, playing: false, loading: false });
    notify("Sleep timer finished");
  }, delay);
}
let heard = false;
function logSong() {
  const track = current();
  if (!heard && active && track?.video === active && !pendingList) {
    heard = true;
    update({
      listening: [{ track, at: Date.now() }, ...(data().listening ?? [])].slice(
        0,
        5000,
      ),
    });
  }
}
let active = "",
  pendingList: Playlist | undefined,
  request = 0;
export const current = () => data().queue[data().index];
export const thumbnail = (track: Track) =>
  "https://i.ytimg.com/vi/" + track.video + "/mqdefault.jpg";
export const unknownTrack = (video: string): Track => ({
  video,
  title: "YouTube · " + video,
  artist: "YouTube",
});
function syncInfo(p: YT.Player) {
  const video = p.getVideoData();
  if (!video?.video_id) return;
  if (pendingList) {
    const ids = p.getPlaylist()?.filter((id) => /^[\w-]{11}$/.test(id));
    if (!ids?.length || !ids.includes(video.video_id)) return;
    const queue = ids.map(
      (id) => data().liked.find((t) => t.video === id) ?? unknownTrack(id),
    );
    const list = pendingList;
    pendingList = undefined;
    active = video.video_id;
    update({
      queue,
      index: ids.indexOf(active),
      playlists: data().playlists.map((l) =>
        l.id === list.id ? { ...l, tracks: queue } : l,
      ),
    });
    // Switch to a single video so the local queue exclusively owns advancement.
    p.loadVideoById(active);
    return;
  }
  if (video.video_id !== active || current()?.video !== active || !video.title)
    return;
  const changed = {
    video: active,
    title: video.title,
    artist: video.author || "YouTube",
  };
  if (current().title === changed.title && current().artist === changed.artist)
    return;
  const sync = (t: Track) => (t.video === active ? changed : t);
  update({
    listening: data().listening?.map((r) => ({ ...r, track: sync(r.track) })),
    queue: data().queue.map(sync),
    liked: data().liked.map(sync),
    playlists: data().playlists.map((l) => ({
      ...l,
      tracks: l.tracks.map(sync),
    })),
  });
}
function init() {
  if (ready) return ready;
  ready = new Promise<YT.Player>((resolve, reject) => {
    const timeout = setTimeout(
      () =>
        reject(
          Error(
            "YouTube did not respond. Check your connection and try again.",
          ),
        ),
      20000,
    );
    const start = () => {
      const host = document.getElementById("youtube")!;
      host.replaceChildren(document.createElement("div"));
      new YT.Player(host.firstElementChild as HTMLElement, {
        height: 200,
        width: 356,
        playerVars: {
          playsinline: 1,
          origin: location.origin,
          controls: 1,
          rel: 0,
        },
        events: {
          onReady: ({ target }) => {
            clearTimeout(timeout);
            player = target;
            volume();
            resolve(target);
          },
          onStateChange: ({ data: code, target }) => {
            if (target !== player) return;
            state({ playing: code === 1, loading: code === 3 });
            if (code === 1) {
              syncInfo(target);
              logSong();
            }
            if (code === 0 && !pendingList && active) next(1, true);
          },
          onError: ({ data: code }) => {
            pendingList = undefined;
            active = "";
            state({ loading: false, playing: false });
            notify(
              "YouTube error " +
                code +
                ". Check the link and whether embedding is allowed.",
            );
          },
          onAutoplayBlocked: () => {
            state({ loading: false, playing: false });
            notify("Press play to start YouTube playback.");
          },
        } as YT.Events,
      });
    };
    if (window.YT?.Player) start();
    else {
      window.onYouTubeIframeAPIReady = start;
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.onerror = () => {
        clearTimeout(timeout);
        reject(Error("Cannot connect to YouTube. Try again when online."));
      };
      document.head.append(script);
    }
  });
  return ready;
}
setInterval(() => {
  if (!player || (!active && !pendingList)) return;
  if (pendingList || usePlayer.getState().playing) syncInfo(player);
  state({
    elapsed: player.getCurrentTime() || 0,
    duration: player.getDuration() || 0,
  });
}, 600);
async function load(track?: Track, list?: Playlist) {
  heard = false;
  const seq = ++request;
  active = "";
  pendingList = undefined;
  state({ loading: true, elapsed: 0, duration: 0, playing: false });
  try {
    const p = await init();
    if (seq !== request) return;
    if (list?.list) {
      pendingList = list;
      p.loadPlaylist({
        list: list.list,
        listType: "playlist",
        index: 0,
        startSeconds: 0,
      });
    } else if (track) {
      active = track.video;
      p.loadVideoById(track.video);
    }
  } catch (e) {
    ready = undefined;
    state({ loading: false });
    notify(e);
  }
}
export function stop(clearTimer = true) {
  if (clearTimer) sleepTimer(0);
  request++;
  active = "";
  pendingList = undefined;
  player?.stopVideo();
  state({
    playing: false,
    elapsed: 0,
    duration: 0,
    loading: false,
    queuedNext: false,
  });
}
export function play(queue: Track[], index = 0) {
  if (!queue[index]) return notify("Add a track first.");
  state({ shuffleRoll: Math.random(), queuedNext: false });
  update({ queue, index });
  void load(queue[index]);
}
export function playList(list: Playlist) {
  if (list.list) {
    state({ shuffleRoll: Math.random(), queuedNext: false });
    void load(undefined, list);
  } else play(list.tracks);
}
export function enqueue(track: Track, soon = false) {
  const { queue, index } = data();
  const items = [...queue];
  items.splice(soon ? index + 1 : queue.length, 0, track);
  if (soon && queue.length) state({ queuedNext: true });
  update({ queue: items });
  notify(soon ? "Playing next" : "Added to queue");
}
export function toggle() {
  if (usePlayer.getState().playing) {
    player?.pauseVideo();
    return;
  }
  if (player && active && active === current()?.video) {
    player.playVideo();
    return;
  }
  if (current()) void load(current());
  else modal({ kind: "song" });
}
export function next(dir = 1, ended = false) {
  const { queue } = data();
  if (!queue.length) return;
  if (dir < 0 && usePlayer.getState().elapsed > 4) {
    seek(0);
    return;
  }
  const target = nextIndex(
    data(),
    usePlayer.getState(),
    ended ? "ended" : dir < 0 ? "previous" : "skip",
  );
  if (target === null) {
    state({ playing: false });
    active = "";
    return;
  }
  play(queue, target);
}
export function reorder(from: number, to: number, soon = false) {
  state({ queuedNext: soon });
  update(moveQueue(data(), from, to));
}
export function dropTrack(i: number) {
  const { queue, index } = data();
  const items = queue.filter((_, j) => i !== j);
  const cursor = Math.max(
    0,
    Math.min(items.length - 1, index - Number(i < index)),
  );
  if (i === index) {
    const playing = usePlayer.getState().playing;
    stop(!items.length);
    if (items.length && playing) return play(items, cursor);
  }
  if (i === index || i === index + 1) state({ queuedNext: false });
  update({ queue: items, index: cursor });
}
export function seek(elapsed: number) {
  if (active) {
    player?.seekTo(elapsed, true);
    state({ elapsed });
  }
}
export function volume(
  level = data().prefs.volume,
  muted = data().prefs.muted,
) {
  if (level !== data().prefs.volume || muted !== data().prefs.muted)
    prefs({ volume: level, muted });
  player?.setVolume(level);
  if (muted) player?.mute();
  else player?.unMute();
}
export function like(t: Track) {
  const { liked } = data();
  const found = liked.some((x) => x.video === t.video);
  update({
    liked: found ? liked.filter((x) => x.video !== t.video) : [t, ...liked],
  });
  notify(found ? "Removed from liked tracks" : "Added to liked tracks");
}
