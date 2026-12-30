import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ListMusic,
  Headphones,
  Compass,
  Disc3,
  Music2,
} from "lucide-react";
import { EQ, applyEQ, frequencies, play, thumbnail } from "../../stores/player";
import { notify, prefs, useHub } from "../../stores/hub";
import type { Track } from "../../lib/model";
import { uniqueTracks } from "../../lib/sound";
import { topSongs } from "../../lib/activity";
import { library } from "./Library";
import { TrackRows } from "./Music";
import { Pages } from "./Pages";

export function Equalizer() {
  const p = useHub((s) => s.data.prefs);
  const selected = p.equalizer ?? "Flat";
  const bands = p.bands ?? EQ.Flat;
  const [values, set] = useState(bands);
  function save(next: number[], equalizer: typeof selected) {
    set(next);
    applyEQ(next);
    prefs({ bands: next, equalizer });
  }
  return (
    <div className="tone-settings">
      <div className="row flex-wrap tone-presets">
        {Object.entries(EQ).map(([name, v]) => (
          <button
            aria-pressed={selected === name}
            key={name}
            onClick={() => save(v, name as keyof typeof EQ)}
          >
            {name}
          </button>
        ))}
      </div>
      {values.map((value, i) => (
        <label key={i}>
          <span>
            {frequencies[i] >= 1000
              ? frequencies[i] / 1000 + "k"
              : frequencies[i]}{" "}
            Hz
          </span>
          <input
            type="range"
            min="-9"
            max="9"
            step="1"
            value={value}
            aria-label={frequencies[i] + " Hz"}
            onChange={(e) => {
              const next = values.slice();
              next[i] = Number(e.target.value);
              save(next, "Custom");
            }}
          />
          <span>
            {value > 0 ? "+" : ""}
            {value} dB
          </span>
        </label>
      ))}
      <small>Applies to imported audio. Flat resets all bands.</small>
    </div>
  );
}

export function Discover({ mixes }: { mixes: () => void }) {
  const [feed, selectFeed] = useState("Recent");
  const d = useHub((s) => s.data);
  const { familiar, discovery, recent } = useMemo(() => {
    const history = d.listening ?? [],
      favorites = new Set(d.favoriteArtists ?? []),
      all = library(d);
    const recent = uniqueTracks(history.map((row) => row.track));
    const heard = new Set(recent.map((t) => t.video));
    const familiar = uniqueTracks([
      ...topSongs(history).map((row) => row.track),
      ...d.liked,
      ...all.filter((t) => favorites.has(t.artist)),
    ]).slice(0, 30);
    const discovery = all
      .filter((t) => !heard.has(t.video))
      .sort(
        (a, b) =>
          Number(favorites.has(b.artist)) - Number(favorites.has(a.artist)),
      )
      .slice(0, 30);
    return { familiar, discovery, recent };
  }, [
    d.listening,
    d.favoriteArtists,
    d.queue,
    d.playlists,
    d.localTracks,
    d.liked,
  ]);
  const recentSelected =
    !!recent.length && (!discovery.length || feed === "Recent");
  return (
    <div className="discover-panel">
      <div className="row between">
        <h3>Made for you</h3>
        <button className="row selection-link" onClick={mixes}>
          <ListMusic size={15} />
          Mixes
        </button>
      </div>
      <div className="mix-pair">
        {(
          [
            ["Familiar", familiar, Headphones, "Liked & most played"],
            ["Discovery", discovery, Compass, "Unplayed in your library"],
          ] as const
        ).map(([name, items, Icon, desc]) => (
          <button
            key={name}
            className="mix-choice"
            onClick={() =>
              items.length
                ? play(items)
                : notify(
                    name === "Familiar"
                      ? "Like a track or play music to build this mix."
                      : "Add unplayed tracks to your library first.",
                  )
            }
          >
            <Icon size={22} />
            <b>{name}</b>
            <small>
              {items.length ? "Play " + items.length + " tracks" : desc}
            </small>
          </button>
        ))}
      </div>
      {(recent.length > 0 || discovery.length > 0) && (
        <>
          <div className="feed-selector row">
            {!!recent.length && (
              <button
                aria-pressed={recentSelected}
                onClick={() => selectFeed("Recent")}
              >
                Recently played
              </button>
            )}
            {!!discovery.length && (
              <button
                aria-pressed={!recentSelected}
                onClick={() => selectFeed("Rediscover")}
              >
                Rediscover your library
              </button>
            )}
          </div>
          <TrackRows
            key={String(recentSelected)}
            tracks={recentSelected ? recent : discovery}
          />
        </>
      )}
      {!recent.length && !discovery.length && (
        <p>Import audio or add a YouTube link to start your first mix.</p>
      )}
    </div>
  );
}

export function LibraryView({
  section,
  choose,
}: {
  section: string;
  choose: (tab: string) => void;
}) {
  const d = useHub((s) => s.data);
  const tracks = useMemo(
    () => library(d),
    [d.queue, d.playlists, d.localTracks, d.liked, d.listening],
  );
  const [group, select] = useState("");
  const albums = section === "Albums";
  const groups = useMemo(() => {
    if (section === "Songs") return [];
    const map = new Map<string, Track[]>();
    for (const t of tracks) {
      const key = albums ? t.album || "Unfiled" : t.artist || "Unknown artist";
      const list = map.get(key) ?? [];
      list.push(t);
      map.set(key, list);
    }
    return [...map].sort(([a], [b]) => a.localeCompare(b));
  }, [tracks, section, albums]);
  const selected = groups.find(([name]) => name === group);
  if (section === "Songs")
    return (
      <>
        {tracks.length ? (
          <TrackRows tracks={tracks} />
        ) : (
          <p>Add a track or import local files to start your library.</p>
        )}
      </>
    );
  if (selected)
    return (
      <>
        <div className="row between group-title">
          <button className="row selection-link" onClick={() => select("")}>
            <ArrowLeft size={15} />
            {section}
          </button>
          <button className="secondary" onClick={() => play(selected[1])}>
            Play all
          </button>
        </div>
        <h3 className="truncate" title={group}>
          {group}
        </h3>
        <TrackRows tracks={selected[1]} />
      </>
    );
  return (
    <>
      {albums && (
        <small>
          Albums use MP3 or FLAC tags, or filenames like Artist - Album - Title.
        </small>
      )}
      <Pages items={groups} tiles>
        {([name, items]) => (
          <button key={name} onClick={() => select(name)}>
            <img
              loading="lazy"
              src={thumbnail(items[0])}
              className={albums ? "" : "round-art"}
              alt=""
            />
            <b className="truncate">{name}</b>
            <small>
              {items.length} {items.length === 1 ? "song" : "songs"}
            </small>
          </button>
        )}
      </Pages>
      {!groups.length && (
        <button className="secondary" onClick={() => choose("Local")}>
          {albums ? <Disc3 /> : <Music2 />}Import your first tracks
        </button>
      )}
    </>
  );
}
