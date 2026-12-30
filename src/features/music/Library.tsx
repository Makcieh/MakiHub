import { useState, useEffect, useRef } from "react";
import {
  Disc3,
  ArrowUp,
  ArrowDown,
  X,
  FolderOpen,
  AudioLines,
} from "lucide-react";
import { Icon, Dialog, Field } from "../../components/ui";

import { useHub, update, data, notify, modal } from "../../stores/hub";
import {
  play,
  thumbnail,
  usePlayer,
  levels,
  stop,
  seek,
} from "../../stores/player";
import {
  uniqueTracks,
  audioStore,
  parseLyrics,
  localSong,
} from "../../lib/sound";
import { topSongs } from "../../lib/activity";
import type { Data, Track, Playlist } from "../../lib/model";
import { localTags } from "./metadata";
import { readWallpaper } from "../settings/Appearance";
export function library(d: Data) {
  return uniqueTracks([
    ...d.queue,
    ...d.liked,
    ...(d.localTracks ?? []),
    ...d.playlists.flatMap((l) => l.tracks),
    ...(d.listening ?? []).map((x) => x.track),
  ]);
}
export function Cover({ list }: { list: Playlist }) {
  const tiles = uniqueTracks(list.tracks).slice(0, 4);
  return (
    <span
      className={
        "sleeve-grid " + (!list.cover && tiles.length === 4 ? "quad" : "")
      }
    >
      {list.cover ? (
        <img alt="" src={list.cover} />
      ) : tiles.length ? (
        tiles
          .slice(0, tiles.length === 4 ? 4 : 1)
          .map((t) => <img alt="" key={t.video} src={thumbnail(t)} />)
      ) : (
        <Disc3 />
      )}
    </span>
  );
}
export function FilePicker() {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, set] = useState(false);
  async function load(files: File[]) {
    set(true);
    try {
      const tracks: Track[] = [];
      for (const file of files) {
        if (!/\.(flac|wav|mp3|ogg|m4a|aac)$/i.test(file.name)) continue;
        const id = "local:" + crypto.randomUUID();
        await audioStore(id, file);
        const tags = await localTags(file);
        tracks.push({ video: id, ...tags });
      }
      if (!tracks.length) throw Error("Select supported audio files.");
      update({
        localTracks: [...tracks, ...(data().localTracks ?? [])],
        queue: [...data().queue, ...tracks],
      });
      notify("Added " + tracks.length + " to Local and Queue");
    } catch (err) {
      notify(err);
    } finally {
      set(false);
    }
  }
  return (
    <>
      <input
        type="file"
        ref={ref}
        hidden
        multiple
        accept=".mp3,.flac,.wav,.ogg,.m4a,.aac"
        onChange={(e) => {
          void load(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <button
        className="secondary"
        disabled={busy}
        onClick={() => ref.current?.click()}
      >
        <FolderOpen />
        {busy ? "Importing…" : "Import audio"}
      </button>
    </>
  );
}
export function removeAudio(t: Track) {
  modal({
    kind: "confirm",
    title: "Remove local audio?",
    text:
      "Remove " +
      t.title +
      " from MakiHub, including playlists and the stored audio copy. Your original file stays on disk.",
    label: "Remove",
    action: () => {
      const d = data(),
        keep = (s: Track) => s.video !== t.video;
      const queue = d.queue.filter(keep);
      if (d.queue[d.index]?.video === t.video) stop();
      update({
        localTracks: d.localTracks?.filter(keep),
        queue,
        index: Math.max(
          0,
          Math.min(
            queue.length - 1,
            d.queue.slice(0, d.index).filter(keep).length,
          ),
        ),
        liked: d.liked.filter(keep),
        playlists: d.playlists.map((l) => ({
          ...l,
          tracks: l.tracks.filter(keep),
        })),
        listening: d.listening?.filter((x) => keep(x.track)),
      });
      void Promise.all([
        audioStore(t.video, null),
        audioStore("lyrics:" + t.video, null),
      ]).catch(notify);
    },
  });
}
export function Lyrics({ track }: { track: Track }) {
  const elapsed = usePlayer((s) => s.elapsed);
  const [lines, set] = useState<ReturnType<typeof parseLyrics>>([]);
  const key = "lyrics:" + track.video;

  const [offset, setOffset] = useState(
    () => Number(localStorage.getItem(key + ":offset")) || 0,
  );
  const view = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    void audioStore(key)
      .then((text) => {
        if (active) set(parseLyrics(String(text ?? "")));
      })
      .catch(notify);
    return () => {
      active = false;
    };
  }, [key]);
  let i = -1;
  for (const [n, l] of lines.entries()) {
    if (l.seconds + offset > elapsed) break;
    i = n;
  }
  useEffect(() => {
    const el = view.current;
    const row = el?.children[Math.max(i, 0)] as HTMLElement | undefined;
    if (!el || !row) return;
    el.scrollTo({
      top: row.offsetTop - el.clientHeight / 2 + row.offsetHeight / 2,
      behavior:
        matchMedia("(prefers-reduced-motion: reduce)").matches ||
        data().prefs.reduceMotion
          ? "instant"
          : "smooth",
    });
  }, [i, lines]);
  return (
    <div className="lyrics">
      <small>
        Synced lyrics · {lines.length ? lines.length + " lines" : "Import LRC"}
      </small>
      {lines.length > 0 && (
        <>
          <div className="words" ref={view}>
            {lines.map((line, n) => (
              <button
                key={n}
                aria-current={n === i}
                onClick={() => seek(Math.max(0, line.seconds + offset))}
              >
                {line.text || "♪"}
              </button>
            ))}
          </div>
          <div className="row between">
            <label>Timing · {offset.toFixed(1)} s</label>
            <input
              type="range"
              aria-label="Lyric timing"
              min={-5}
              max={5}
              step={0.1}
              value={offset}
              onChange={(e) => {
                setOffset(Number(e.target.value));
                localStorage.setItem(key + ":offset", e.target.value);
              }}
            />
            <button
              className="on"
              onClick={() => {
                setOffset(0);
                localStorage.removeItem(key + ":offset");
              }}
            >
              Reset
            </button>
          </div>
        </>
      )}
      <input
        type="file"
        aria-label="Load LRC lyrics"
        accept=".lrc"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            if (file.size > 512000) throw Error("Choose an LRC under 500 KB.");
            const text = await file.text(),
              parsed = parseLyrics(text);
            if (!parsed.length) throw Error("No timed lines found.");
            await audioStore(key, text);
            set(parsed);
          } catch (err) {
            notify(err);
          }
        }}
      />
      {lines.length > 0 && (
        <button
          className="secondary"
          onClick={() =>
            void audioStore(key, null)
              .then(() => set([]))
              .catch(notify)
          }
        >
          Remove lyrics
        </button>
      )}
    </div>
  );
}
export function Spectrum({ track }: { track: Track }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const playing = usePlayer((s) => s.playing),
    reduce = useHub((s) => s.data.prefs.reduceMotion);
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas?.getContext("2d");
    if (
      !canvas ||
      !ctx ||
      !playing ||
      reduce ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let frame = 0;
    const bins = new Uint8Array(128);
    const draw = () => {
      if (!canvas.getClientRects().length || document.hidden) return;
      levels()?.getByteFrequencyData(bins);
      ctx.clearRect(0, 0, 480, 120);
      ctx.fillStyle = "#ffffffcc";
      for (let i = 0; i < 60; i++) {
        const h = Math.max(3, bins[i] * 0.39);
        ctx.fillRect(i * 8, 120 - h, 5, h);
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [playing, reduce]);
  return (
    <div
      className="local-stage"
      style={{ backgroundImage: 'url("' + thumbnail(track) + '")' }}
    >
      <canvas width={480} height={120} ref={ref} />
    </div>
  );
}
export function Shelves() {
  const d = useHub((s) => s.data);
  const history = d.listening ?? [];
  const recent = uniqueTracks(history.map((x) => x.track));
  const favorites = topSongs(history)
    .slice(0, 25)
    .map((x) => x.track);
  const forgotten = d.liked.filter(
    (t) => !recent.slice(0, 30).some((s) => s.video === t.video),
  );
  const mixes = [
    { title: "On repeat", tracks: favorites },
    { title: "Fresh likes", tracks: d.liked.slice(0, 30) },
    { title: "Rediscover", tracks: forgotten },
  ];
  const artists = new Map<string, number>();
  for (const { track } of history)
    artists.set(track.artist, (artists.get(track.artist) ?? 0) + 1);
  const top = [...artists].sort((a, b) => b[1] - a[1])[0];
  return (
    <div className="shelves">
      {top && (
        <small className="block truncate">
          {history.length} plays · Top artist {top[0]}
        </small>
      )}
      {mixes.some((m) => m.tracks.length) && (
        <div className="row flex-wrap">
          {mixes
            .filter((m) => m.tracks.length)
            .map((m) => (
              <button
                className="secondary"
                key={m.title}
                onClick={() => play(m.tracks)}
              >
                <AudioLines size={16} />
                {m.title} · {m.tracks.length}
              </button>
            ))}
        </div>
      )}
      {!mixes.some((m) => m.tracks.length) && (
        <p>Play a song or like a track to start building mixes.</p>
      )}
    </div>
  );
}
export function Editor({ id }: { id: string }) {
  const [l, edit] = useState(() => data().playlists.find((x) => x.id === id)!);
  const [q, set] = useState("");
  const items = library(data()).filter(
    (t) =>
      (t.title + " " + t.artist).toLowerCase().includes(q.toLowerCase()) &&
      !l.tracks.some((s) => s.video === t.video),
  );
  function move(i: number, to?: number) {
    const tracks = [...l.tracks];
    const [v] = tracks.splice(i, 1);
    if (to !== undefined) tracks.splice(to, 0, v);
    edit({ ...l, tracks });
  }
  return (
    <Dialog title="Edit playlist" wide>
      <Field label="Playlist name">
        <input
          value={l.name}
          onChange={(e) => edit({ ...l, name: e.target.value })}
        />
      </Field>
      <div className="row">
        <Cover list={l} />
        <Field label="Custom cover">
          <input
            type="file"
            accept="image/png,image/webp,image/jpeg"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f)
                void readWallpaper(f, 512, 512)
                  .then((cover) => edit((v) => ({ ...v, cover })))
                  .catch(notify);
            }}
          />
        </Field>
        {l.cover && (
          <Icon
            icon={X}
            label="Reset cover"
            onClick={() => edit({ ...l, cover: undefined })}
          />
        )}
      </div>
      {l.list ? (
        <p>
          This playlist follows YouTube. Play it first, then save the queue as a
          separate playlist to edit its tracks.
        </p>
      ) : (
        <>
          {l.tracks.map((t, i) => (
            <div className="row" key={i}>
              <span className="flex-1 truncate">{t.title}</span>
              <Icon
                icon={ArrowUp}
                label="Move earlier"
                disabled={!i}
                onClick={() => move(i, i - 1)}
              />
              <Icon
                icon={ArrowDown}
                label="Move later"
                disabled={i === l.tracks.length - 1}
                onClick={() => move(i, i + 1)}
              />
              <Icon icon={X} label="Remove track" onClick={() => move(i)} />
            </div>
          ))}
          <input
            value={q}
            onChange={(e) => set(e.target.value)}
            placeholder="Find a track to add"
          />
          {items.slice(0, 6).map((t) => (
            <button
              className="text-left truncate"
              key={t.video}
              onClick={() => edit({ ...l, tracks: [...l.tracks, t] })}
            >
              + {t.title} · {localSong(t.video) ? "Local" : t.artist}
            </button>
          ))}
        </>
      )}
      <button
        className="primary"
        disabled={!l.name.trim()}
        onClick={() => {
          update({
            playlists: data().playlists.map((x) =>
              x.id === id ? { ...l, name: l.name.trim() } : x,
            ),
          });
          modal(null);
        }}
      >
        Save playlist
      </button>
    </Dialog>
  );
}
