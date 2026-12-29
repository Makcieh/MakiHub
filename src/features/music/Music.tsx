import {
  FilePicker,
  Shelves,
  Spectrum,
  Lyrics,
  library,
  removeAudio,
} from "./Library";
import { localSong } from "../../lib/sound";
import { Progress } from "../home/HomePlayer";
import { thumbnail } from "../../stores/player";
import { FloatButton, History, PlaylistFolders } from "./Extras";
import { useState } from "react";
import { YouTubeLibrary } from "./YouTube";
import {
  Maximize2,
  GripVertical,
  Plus,
  ArrowUp,
  ArrowDown,
  ListPlus,
  ListStart,
  Music2,
  Heart,
  Disc3,
  X,
} from "lucide-react";
import {
  Actions,
  Dialog,
  Field,
  Heading,
  Icon,
  Empty,
} from "../../components/ui";
import { Art, Controls, Like } from "../../components/MiniPlayer";
import { data, modal, notify, update, useHub } from "../../stores/hub";
import { parseYoutube, type Track } from "../../lib/model";
import {
  dropTrack,
  enqueue,
  play,
  playList,
  reorder,
  unknownTrack,
  usePlayer,
} from "../../stores/player";
export const addSong = () => modal({ kind: "song" });
export function SongDialog({ playlist = false }: { playlist?: boolean }) {
  const [url, set] = useState(""),
    [name, title] = useState(""),
    [error, fail] = useState("");
  const parsed = parseYoutube(url);
  function submit(now: boolean) {
    const { playlists, queue } = data();
    if (playlist || parsed?.list) {
      if (!parsed?.list && !queue.length)
        return fail("Queue a track before saving a playlist.");
      const list = {
        id: crypto.randomUUID(),
        name: name.trim() || "Playlist " + (playlists.length + 1),
        list: parsed?.list,
        tracks: parsed?.list ? [] : queue,
      };
      update({ playlists: [list, ...playlists] });
      modal(null);
      notify("Playlist saved");
      if (now && !playlist) playList(list);
      return;
    }
    if (!parsed?.video)
      return fail(
        "Paste a valid YouTube video ID, video URL, or playlist URL.",
      );
    const t = unknownTrack(parsed.video);
    if (name.trim()) t.title = name.trim();
    modal(null);
    if (now) play([...queue, t], queue.length);
    else enqueue(t);
  }
  return (
    <Dialog title={playlist ? "Save queue as playlist" : "Add music"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(true);
        }}
      >
        {!playlist && (
          <Field label="YouTube video, ID, or playlist">
            <input
              required
              autoFocus
              value={url}
              onChange={(e) => set(e.target.value)}
              placeholder="Paste a YouTube link or video ID"
            />
          </Field>
        )}
        <Field
          label={
            playlist || parsed?.list
              ? "Playlist name"
              : "Track title (optional)"
          }
        >
          <input
            autoFocus={playlist}
            value={name}
            onChange={(e) => title(e.target.value)}
            placeholder={
              playlist || parsed?.list ? "My playlist" : "Fetched on playback"
            }
          />
        </Field>
        {error && <p className="error">{error}</p>}
        <Actions
          label={
            playlist
              ? "Save playlist"
              : parsed?.list
                ? "Save & play"
                : "Play now"
          }
        >
          {!playlist && (
            <button
              type="button"
              className="secondary mr-auto"
              onClick={() => submit(false)}
            >
              {parsed?.list ? "Save playlist" : "Add to queue"}
            </button>
          )}
        </Actions>
      </form>
    </Dialog>
  );
}
export function TrackRows({
  tracks,
  queue = false,
  local = false,
}: {
  tracks: Track[];
  queue?: boolean;
  local?: boolean;
}) {
  const index = useHub((s) => s.data.index);
  return (
    <>
      {tracks.map((track, i) => (
        <div
          className={"track row " + (queue && index === i ? "active" : "")}
          draggable={queue}
          onDragStart={(e) => {
            if (queue) e.dataTransfer.setData("text/queue", String(i));
          }}
          onDragOver={(e) => {
            if (queue) e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            const v = e.dataTransfer.getData("text/queue");
            if (queue && /^\d+$/.test(v) && Number(v) < tracks.length)
              reorder(Number(v), i);
          }}
          key={track.video + i}
        >
          <button
            className="row text-left flex-1 min-w-0"
            aria-label={"Play " + track.title}
            title={"Play " + track.title}
            onClick={() => play(tracks, i)}
          >
            {queue && <GripVertical size={14} />}
            <Art track={track} />
            <span className="min-w-0">
              <b className="truncate block">{track.title}</b>
              <small className="block truncate">{track.artist}</small>
            </span>
          </button>
          {queue ? (
            <>
              <Icon
                icon={ListStart}
                label="Play next"
                disabled={index === i}
                onClick={() => reorder(i, index + (i > index ? 1 : 0), true)}
              />
              <Icon
                icon={ArrowUp}
                label="Move up"
                disabled={!i}
                onClick={() => reorder(i, i - 1)}
              />
              <Icon
                icon={ArrowDown}
                label="Move down"
                disabled={i === tracks.length - 1}
                onClick={() => reorder(i, i + 1)}
              />
              <Icon icon={X} label="Remove" onClick={() => dropTrack(i)} />
            </>
          ) : (
            <>
              <Icon
                icon={ListStart}
                label="Play next"
                onClick={() => enqueue(track, true)}
              />
              <Icon
                icon={ListPlus}
                label="Add to queue"
                onClick={() => enqueue(track)}
              />
              <Like track={track} />
              {local && (
                <Icon
                  icon={X}
                  label="Remove local audio"
                  onClick={() => removeAudio(track)}
                />
              )}
            </>
          )}
        </div>
      ))}
    </>
  );
}
// Keep the host node mounted across navigation. The API owns its iframe.
export function Music() {
  const d = useHub((s) => s.data);
  const { queue, index, liked, playlists, localTracks = [] } = d;
  const [search, set] = useState("");
  const query = search.trim().toLowerCase();
  const found = query
    ? library(d).filter((t) =>
        (t.title + " " + t.artist).toLowerCase().includes(query),
      )
    : [];
  const { playing, loading } = usePlayer();
  const [tab, select] = useState("Queue");
  const track = queue[index];
  return (
    <>
      <Heading title="Music">
        <div className="row">
          <FloatButton />
          <FilePicker />
          <button className="primary" onClick={addSong}>
            <Plus />
            Add music
          </button>
        </div>
      </Heading>
      <div className="music-layout">
        <section className="card now">
          {track && (
            <img alt="" className="audio-halo" src={thumbnail(track)} />
          )}
          <div className="row between">
            <h2>Now playing</h2>
            {track && (
              <Icon
                label="Immersive player"
                icon={Maximize2}
                onClick={() => modal({ kind: "expanded" })}
              />
            )}
          </div>
          <div className="stage">
            <div
              id="youtube"
              className={
                !localSong(track?.video) && (track || playing || loading)
                  ? ""
                  : "concealed"
              }
            />
            {track && localSong(track.video) && <Spectrum track={track} />}
            {!track && !loading && !playing && (
              <div className="record">
                <div />
              </div>
            )}
          </div>
          <div className="row between">
            <div className="min-w-0">
              <h3 className="truncate">{track?.title || "Nothing playing"}</h3>
              <small>
                {track?.artist || "Add a YouTube track or playlist"}
              </small>
            </div>
            {track && <Like track={track} />}
          </div>
          {track && <Progress />}
          <Controls />
          {track && <Lyrics key={track.video} track={track} />}
        </section>
        <section className="card tracks">
          <input
            className="song-search"
            type="search"
            placeholder="Search songs, artists and playlists"
            aria-label="Search music"
            value={search}
            onChange={(e) => set(e.target.value)}
          />
          <div className="segmented">
            {["Queue", "Playlists", "Liked", "Local", "History", "YouTube"].map(
              (t) => (
                <button
                  key={t}
                  onClick={() => {
                    set("");
                    select(t);
                  }}
                  className={tab === t ? "selected" : ""}
                >
                  {t}
                </button>
              ),
            )}
          </div>
          <div hidden={!!query || tab !== "YouTube"}>
            <YouTubeLibrary active={tab === "YouTube"} />
          </div>
          {query ? (
            <>
              <small>
                {found.length} matching tracks · Playlist results below
              </small>
              <TrackRows tracks={found} />
            </>
          ) : tab === "Local" ? (
            localTracks.length ? (
              <TrackRows tracks={localTracks} local />
            ) : (
              <Empty icon={Music2} title="Your music, on this PC">
                <p>
                  Import MP3, FLAC, WAV, OGG or M4A. A copy stays on this PC.
                </p>
                <FilePicker />
              </Empty>
            )
          ) : tab === "History" ? (
            <History />
          ) : tab === "YouTube" ? null : tab === "Queue" ? (
            queue.length ? (
              <>
                <TrackRows queue tracks={queue} />
                <button
                  className="secondary w-full mt-4"
                  onClick={() => modal({ kind: "playlist" })}
                >
                  <ListPlus />
                  Save queue as playlist
                </button>
              </>
            ) : (
              <Empty icon={Music2} title="Your queue is empty">
                <button className="secondary" onClick={addSong}>
                  <Plus />
                  Add music
                </button>
              </Empty>
            )
          ) : tab === "Liked" ? (
            liked.length ? (
              <TrackRows tracks={liked} />
            ) : (
              <Empty icon={Heart} title="No liked tracks">
                <p>Use the heart beside a track to save it.</p>
              </Empty>
            )
          ) : playlists.length ? (
            <PlaylistFolders />
          ) : (
            <Empty icon={Disc3} title="No playlists">
              <p>Save your queue or paste a YouTube playlist.</p>
              <button className="secondary" onClick={addSong}>
                Add music
              </button>
            </Empty>
          )}
        </section>
      </div>
      <Shelves query={query} />
    </>
  );
}
