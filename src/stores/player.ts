import { localSong, audioStore, localArt } from "../lib/sound";
import { localDay } from "../lib/plan";
import { create } from "zustand";
import { data, modal, notify, prefs, update } from "./hub";
import { moveQueue, type Playlist, type Track } from "../lib/model";
import { nextIndex, uniqueQueue } from "../lib/playback";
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
    audio.pause();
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
  localSong(track.video)
    ? localArt(track.video)
    : "https://i.ytimg.com/vi/" + track.video + "/mqdefault.jpg";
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
            if (
              target !== player ||
              localSong(active) ||
              (!active && !pendingList)
            )
              return;
            state({ playing: code === 1, loading: code === 3 });
            if (code === 1) {
              syncInfo(target);
              logSong();
            }
            if (code === 0 && !pendingList && active) next(1, true);
          },
          onError: ({ data: code }) => {
            if (localSong(active)) return;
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
            if (localSong(active)) return;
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
  if (localSong(active)) {
    state({ elapsed: audio.currentTime, duration: audio.duration || 0 });
    return;
  }
  if (!player || (!active && !pendingList)) return;
  if (pendingList || usePlayer.getState().playing) syncInfo(player);
  state({
    elapsed: player.getCurrentTime() || 0,
    duration: player.getDuration() || 0,
  });
}, 600);
const audio = new Audio();
let context: AudioContext | undefined, analyser: AnalyserNode | undefined;
export const EQ = {
  Flat: [0, 0, 0, 0, 0],
  Warm: [4, 2, 0, -1, -2],
  Voice: [-3, -2, 3, 3, 0],
  Bright: [-1, 0, 0, 2, 4],
  Deep: [6, 3, -1, 0, 1],
};
export const frequencies = [80, 250, 1000, 4000, 12000];
const filters: BiquadFilterNode[] = [];
let headroom: GainNode | undefined;
export function applyEQ(bands: number[]) {
  if (!context || !headroom) return;
  filters.forEach((filter, i) =>
    filter.gain.setTargetAtTime(bands[i], context!.currentTime, 0.025),
  );
  headroom.gain.setTargetAtTime(
    10 ** (-Math.max(0, ...bands) / 20),
    context.currentTime,
    0.025,
  );
}
export function levels() {
  return analyser;
}
function wake() {
  if (!context) {
    context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = 256;
    headroom = context.createGain();
    context.createMediaElementSource(audio).connect(headroom);
    let node: AudioNode = headroom;
    for (const [i, freq] of frequencies.entries()) {
      const filter = context.createBiquadFilter();
      filter.type =
        i === 0
          ? "lowshelf"
          : i === frequencies.length - 1
            ? "highshelf"
            : "peaking";
      filter.frequency.value = freq;
      filter.Q.value = 0.85;
      filters.push(filter);
      node.connect(filter);
      node = filter;
    }
    node.connect(analyser);
    applyEQ(data().prefs.bands ?? EQ.Flat);
    analyser.connect(context.destination);
  }
  void context.resume();
}
audio.onplaying = () => {
  if (localSong(active)) {
    state({ loading: false, playing: true });
    logSong();
  }
};
audio.onpause = () => {
  if (localSong(active)) state({ playing: false });
};
audio.onended = () => {
  if (localSong(active)) next(1, true);
};
function unload() {
  audio.pause();
  if (audio.src) URL.revokeObjectURL(audio.src);
  audio.removeAttribute("src");
  audio.load();
}
setInterval(() => {
  if (usePlayer.getState().playing) {
    const key = localDay();
    const days = data().listenSeconds ?? {};
    update({ listenSeconds: { ...days, [key]: (days[key] ?? 0) + 15 } });
  }
}, 15000);
async function load(track?: Track, list?: Playlist) {
  heard = false;
  const seq = ++request;
  active = "";
  pendingList = undefined;
  state({ loading: true, elapsed: 0, duration: 0, playing: false });
  try {
    unload();
    if (track && localSong(track.video)) {
      player?.pauseVideo();
      active = track.video;
      wake();
      const file = await audioStore(active);
      if (seq !== request) return;
      if (!(file instanceof Blob))
        throw Error(
          "Audio unavailable on this PC. Import the original file again.",
        );
      audio.src = URL.createObjectURL(file);
      volume();
      await audio.play();
      return;
    }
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
    if (seq !== request) return;
    if (!localSong(active)) ready = undefined;
    else active = "";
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
  unload();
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
  } else
    play(
      list.tracks,
      Math.min(list.resumeIndex ?? 0, Math.max(0, list.tracks.length - 1)),
    );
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
  if (localSong(active) && active === current()?.video && audio.src) {
    if (!audio.paused) audio.pause();
    else {
      wake();
      void audio.play().catch(notify);
    }
    return;
  }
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
function queueUndo(message: string, queue: Track[], index: number) {
  const expected = data().queue;
  notify(message, () => {
    const now = data();
    if (
      now.queue.length !== expected.length ||
      now.queue.some((t, i) => t.video !== expected[i]?.video)
    )
      return notify("The queue changed. Undo skipped.");
    const active = usePlayer.getState().playing;
    if (now.queue[now.index]?.video !== queue[index]?.video) {
      stop(false);
      if (active) play(queue, index);
      else update({ queue, index });
    } else update({ queue, index });
    notify("Queue restored");
  });
}
export function dedupe() {
  const { queue, index } = data();
  const next = uniqueQueue(queue, index);
  if (next.queue.length === queue.length) return notify("No duplicates");
  update(next);
  state({ queuedNext: false });
  queueUndo(
    "Removed " + (queue.length - next.queue.length) + " duplicates",
    queue,
    index,
  );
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
    if (items.length && playing) {
      play(items, cursor);
      return queueUndo("Track removed", queue, index);
    }
  }
  if (i === index || i === index + 1) state({ queuedNext: false });
  update({ queue: items, index: cursor });
  queueUndo("Track removed", queue, index);
}
export function seek(elapsed: number) {
  if (active) {
    if (localSong(active)) audio.currentTime = elapsed;
    else player?.seekTo(elapsed, true);
    state({ elapsed });
  }
}
export function volume(
  level = data().prefs.volume,
  muted = data().prefs.muted,
) {
  if (level !== data().prefs.volume || muted !== data().prefs.muted)
    prefs({ volume: level, muted });
  audio.volume = level / 100;
  audio.muted = muted;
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
