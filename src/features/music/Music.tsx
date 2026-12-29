import { FloatButton, History, PlaylistFolders } from "./Extras";
import { useState } from "react";
import { YouTubeLibrary } from "./YouTube";
import {
  Youtube,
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
}: {
  tracks: Track[];
  queue?: boolean;
}) {
  const index = useHub((s) => s.data.index);
  return (
    <>
      {tracks.map((track, i) => (
        <div
          className={"track row " + (queue && index === i ? "active" : "")}
          key={track.video + i}
        >
          <button
            className="row text-left flex-1 min-w-0"
            title={"Play " + track.title}
            onClick={() => play(tracks, i)}
          >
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
            </>
          )}
        </div>
      ))}
    </>
  );
}
// Keep the host node mounted across navigation. The API owns its iframe.
export function Music() {
  const { queue, index, liked, playlists } = useHub((s) => s.data);
  const { playing, loading } = usePlayer();
  const [tab, select] = useState("Queue");
  const track = queue[index];
  return (
    <>
      <Heading title="Music">
        <div className="row">
          <FloatButton />
          <button className="secondary" onClick={() => select("YouTube")}>
            <Youtube />
            YouTube library
          </button>
          <button className="primary" onClick={addSong}>
            <Plus />
            Add music
          </button>
        </div>
      </Heading>
      <div className="music-layout">
        <section className="card now">
          <h2>Now playing</h2>
          <div className="stage">
            <div
              id="youtube"
              className={track || playing || loading ? "" : "concealed"}
            />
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
          <Controls />
        </section>
        <section className="card tracks">
          <div className="segmented">
            {["Queue", "Playlists", "Liked tracks", "History", "YouTube"].map(
              (t) => (
                <button
                  key={t}
                  onClick={() => select(t)}
                  className={tab === t ? "selected" : ""}
                >
                  {t}
                </button>
              ),
            )}
          </div>
          <div hidden={tab !== "YouTube"}>
            <YouTubeLibrary active={tab === "YouTube"} />
          </div>
          {tab === "History" ? (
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
          ) : tab === "Liked tracks" ? (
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
    </>
  );
}
