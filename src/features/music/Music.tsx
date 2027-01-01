import { Deck, Skins } from "./Deck";
import { Discover, LibraryView, Equalizer } from "./StudioTools";
import {
  FilePicker,
  Shelves,
  Spectrum,
  Lyrics,
  library,
  removeAudio,
} from "./Library";
import { localSong } from "../../lib/sound";
import { Pages } from "./Pages";
import { thumbnail } from "../../stores/player";
import { FloatButton, History, PlaylistFolders } from "./Extras";
import { useState, lazy, Suspense } from "react";

import { useYouTubeSearch } from "./useYouTubeSearch";
import {
  Youtube,
  History as SearchHistory,
  SlidersHorizontal,
  MicVocal,
  Star,
  ArrowUpRight,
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
import { Art, Like } from "../../components/MiniPlayer";
import { data, modal, notify, update, useHub, visit } from "../../stores/hub";
import { parseYoutube, type Track } from "../../lib/model";
import {
  dedupe,
  dropTrack,
  enqueue,
  play,
  playList,
  reorder,
  unknownTrack,
  usePlayer,
} from "../../stores/player";
const YouTubeLibrary = lazy(() =>
  import("./YouTube").then((m) => ({ default: m.YouTubeLibrary })),
);
export const addSong = () => modal({ kind: "song" });
export function SongDialog({ playlist = false }: { playlist?: boolean }) {
  const [url, set] = useState(""),
    [name, title] = useState(""),
    [error, fail] = useState("");
  const [snapshot, savePosition] = useState(false);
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
        ...(playlist && snapshot
          ? { folder: "Queues", resumeIndex: data().index }
          : {}),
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
        {playlist && (
          <label className="row">
            <input
              type="checkbox"
              checked={snapshot}
              onChange={(e) => savePosition(e.target.checked)}
            />
            Save in Queues and remember the current track
          </label>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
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
function bookmark(field: "favoriteArtists" | "savedSearches", name: string) {
  const items = data()[field] ?? [];
  update({
    [field]: items.includes(name)
      ? items.filter((value) => value !== name)
      : [name, ...items],
  });
}
function playResult(track: Track) {
  const { queue, index } = data();
  if (queue[index]?.video === track.video) return play(queue, index);
  const position = queue.length ? index + 1 : 0;
  const items = [...queue];
  items.splice(position, 0, track);
  play(items, position);
}
export function TrackRows({
  tracks,
  queue = false,
  local = false,
  youtube = false,
}: {
  tracks: Track[];
  queue?: boolean;
  local?: boolean;
  youtube?: boolean;
}) {
  const index = useHub((s) => s.data.index);
  const favorites = useHub((s) => s.data.favoriteArtists);
  return (
    <Pages items={tracks} active={queue ? index : undefined}>
      {(track, i) => (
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
            onClick={() => (youtube ? playResult(track) : play(tracks, i))}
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
              {youtube && track.artist && (
                <Icon
                  icon={Star}
                  label={"Favorite artist · " + track.artist}
                  aria-pressed={!!favorites?.includes(track.artist)}
                  className={
                    favorites?.includes(track.artist) ? "on filled" : ""
                  }
                  onClick={() => bookmark("favoriteArtists", track.artist)}
                />
              )}
              {youtube && (
                <Icon
                  icon={ArrowUpRight}
                  label="Open on YouTube"
                  onClick={() =>
                    visit("https://www.youtube.com/watch?v=" + track.video)
                  }
                />
              )}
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
      )}
    </Pages>
  );
}
// Keep the host node mounted across navigation. The API owns its iframe.
export function Music({
  suspendVisualizer = false,
}: {
  suspendVisualizer?: boolean;
}) {
  const d = useHub((s) => s.data);
  const { queue, index, liked, playlists, localTracks = [] } = d;
  const [search, set] = useState("");
  const visible = useHub((s) => s.page === "Music");
  const [connectedTab, openConnection] = useState(false);
  const online = useYouTubeSearch();
  const { results } = online;
  const query = search.trim().toLowerCase();
  const found =
    visible && query && !results
      ? library(d).filter((t) =>
          (t.title + " " + t.artist).toLowerCase().includes(query),
        )
      : [];
  const playing = usePlayer((s) => s.playing),
    loading = usePlayer((s) => s.loading);
  const [tab, select] = useState("Discover");
  const [panel, openPanel] = useState("");
  const dismiss = () => openPanel("");
  const [showLists, showPlaylists] = useState(false);
  const matches = query
    ? playlists.filter((p) => p.name.toLowerCase().includes(query))
    : [];
  const hasHistory = !!(
    d.favoriteArtists?.length ||
    d.recentSearches?.length ||
    d.savedSearches?.length
  );
  const track = queue[index];
  const libraryTabs = [
    "Songs",
    "Artists",
    "Albums",
    "Playlists",
    "Liked",
    "Local",
    "History",
  ];
  const libraryTab = libraryTabs.includes(tab);
  const skin = d.prefs.skin ?? "Vinyl";
  function changeTab(name: string) {
    if (name === "YouTube") openConnection(true);
    online.clear();
    set("");
    select(name);
  }
  return (
    <div className="music-screen">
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
            <div className="row sound-tools">
              <Icon
                icon={SlidersHorizontal}
                label="Local equalizer"
                onClick={() => openPanel("Local equalizer")}
              />
              {track && (
                <Icon
                  icon={MicVocal}
                  label="Synced lyrics"
                  onClick={() => openPanel("Synced lyrics")}
                />
              )}
              {track && (
                <Icon
                  label="Immersive player"
                  icon={Maximize2}
                  onClick={() => modal({ kind: "expanded" })}
                />
              )}
            </div>
          </div>
          <Skins />
          <div
            className={
              "media-space" +
              (track && !localSong(track.video) && skin !== "Classic"
                ? " paired"
                : "")
            }
          >
            {visible && (!track || skin !== "Classic") && (
              <div className="skin-stage">
                <Deck track={track} />
              </div>
            )}
            <div
              className="stage"
              hidden={!track || (localSong(track.video) && skin !== "Classic")}
            >
              <div
                id="youtube"
                style={
                  visible && track && !localSong(track.video)
                    ? { backgroundImage: 'url("' + thumbnail(track) + '")' }
                    : undefined
                }
                className={
                  !localSong(track?.video) && (track || playing || loading)
                    ? ""
                    : "concealed"
                }
              />
              {visible &&
                !suspendVisualizer &&
                track &&
                localSong(track.video) &&
                skin === "Classic" && <Spectrum track={track} />}
            </div>
          </div>
          <div className="row between music-caption">
            <div className="min-w-0">
              <h3 className="truncate" title={track?.title}>
                {track?.title || "Nothing playing"}
              </h3>
              <small>
                {track?.artist || "Add a YouTube track or playlist"}
              </small>
            </div>
            {track && <Like track={track} />}
          </div>
        </section>
        <section className="card tracks">
          <form
            className="row inline-form song-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              void online.search(search);
            }}
          >
            <input
              type="search"
              placeholder="Song or artist"
              aria-label="Search music"
              maxLength={200}
              value={search}
              onChange={(e) => {
                online.clear();
                showPlaylists(false);
                set(e.target.value);
              }}
            />
            <button
              type="submit"
              className="secondary youtube-submit"
              aria-label="Search YouTube"
              title="Search all of YouTube (Enter)"
              disabled={!query || online.busy}
            >
              <Youtube />
              <span>Search YouTube</span>
            </button>
            {hasHistory && (
              <Icon
                icon={SearchHistory}
                label="Search history & favorites"
                onClick={() => openPanel("Search history & favorites")}
              />
            )}
          </form>
          {panel === "Search history & favorites" && visible && (
            <Dialog title={panel} onDismiss={dismiss}>
              <div className="discovery">
                {(
                  [
                    "favoriteArtists",
                    "savedSearches",
                    "recentSearches",
                  ] as const
                ).map((key) =>
                  d[key]?.length ? (
                    <div key={key}>
                      <div className="row between">
                        <small>
                          {
                            {
                              favoriteArtists: "Favorite artists",
                              savedSearches: "Saved searches",
                              recentSearches: "Recent searches",
                            }[key]
                          }
                        </small>
                        {key === "recentSearches" && (
                          <button
                            className="selection-link"
                            onClick={() => update({ recentSearches: [] })}
                          >
                            Clear history
                          </button>
                        )}
                      </div>
                      <div className="row flex-wrap">
                        {d[key].map((name) => (
                          <span key={name} className="chip min-w-0">
                            <button
                              className="truncate"
                              title={"Search YouTube for " + name}
                              onClick={() => {
                                dismiss();
                                set(name);
                                void online.search(name);
                              }}
                            >
                              {name}
                            </button>
                            {key !== "recentSearches" && (
                              <button
                                aria-label={"Remove " + name}
                                onClick={() => bookmark(key, name)}
                              >
                                <X size={13} />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null,
                )}
              </div>
            </Dialog>
          )}
          <div className="segmented">
            {["Discover", "Library", "Queue", "YouTube"].map((t) => (
              <button
                key={t}
                onClick={() => changeTab(t === "Library" ? "Songs" : t)}
                className={
                  !query && (tab === t || (t === "Library" && libraryTab))
                    ? "selected"
                    : ""
                }
              >
                {t}
              </button>
            ))}
          </div>
          {libraryTab && !query && (
            <div className="library-nav">
              {libraryTabs.map((t) => (
                <button
                  aria-pressed={tab === t}
                  key={t}
                  onClick={() => changeTab(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className="linked-catalog" hidden={!!query || tab !== "YouTube"}>
            {connectedTab && (
              <Suspense fallback={<small>Loading…</small>}>
                <YouTubeLibrary active={tab === "YouTube"} />
              </Suspense>
            )}
          </div>
          {!visible ? null : results ? (
            <div className="youtube-results">
              <div className="row between">
                <h3>YouTube results</h3>
                <button className="selection-link" onClick={online.clear}>
                  Library results
                </button>
              </div>
              <button
                className="row selection-link"
                onClick={() => bookmark("savedSearches", results.query)}
              >
                <Star size={14} />
                {d.savedSearches?.includes(results.query)
                  ? "Unsave search"
                  : "Save search"}
              </button>
              <TrackRows key={results.query} tracks={results.tracks} youtube />
              {online.busy ? (
                <small role="status">Searching YouTube…</small>
              ) : results.error ? (
                <div className="stack">
                  <p role="alert" className="error">
                    {results.error}
                  </p>
                  <div className="row flex-wrap">
                    <button
                      className="secondary"
                      onClick={() =>
                        void online.search(results.query, !!results.next)
                      }
                    >
                      Retry
                    </button>
                    <button
                      className="selection-link"
                      onClick={() => changeTab("YouTube")}
                    >
                      Manage connection
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {!results.tracks.length && (
                    <small role="status">
                      No playable results. Try another song or artist.
                    </small>
                  )}
                  {results.next && (
                    <button
                      className="secondary w-full"
                      onClick={() => void online.search(results.query, true)}
                    >
                      Show more results
                    </button>
                  )}
                </>
              )}
              <button
                className="row selection-link"
                onClick={() =>
                  visit(
                    "https://www.youtube.com/results?search_query=" +
                      encodeURIComponent(results.query),
                  )
                }
              >
                Search on YouTube <ArrowUpRight size={14} />
              </button>
            </div>
          ) : query ? (
            <>
              <div className="library-nav">
                <button
                  aria-pressed={!showLists}
                  onClick={() => showPlaylists(false)}
                >
                  Songs · {found.length}
                </button>
                <button
                  aria-pressed={showLists}
                  onClick={() => showPlaylists(true)}
                >
                  Playlists · {matches.length}
                </button>
              </div>
              {showLists ? (
                <PlaylistFolders key={query} subset={matches} />
              ) : (
                <TrackRows key={query} tracks={found} />
              )}
            </>
          ) : tab === "Discover" ? (
            <Discover mixes={() => openPanel("Your mixes")} />
          ) : ["Songs", "Albums", "Artists"].includes(tab) ? (
            <LibraryView key={tab} section={tab} choose={changeTab} />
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
                <div className="row between queue-actions">
                  <button
                    className="row selection-link"
                    onClick={() => modal({ kind: "playlist" })}
                  >
                    <ListPlus size={16} />
                    Save queue as playlist
                  </button>
                  {queue.length > 1 && (
                    <button className="selection-link" onClick={dedupe}>
                      Remove duplicates
                    </button>
                  )}
                </div>
                <TrackRows queue tracks={queue} />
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
      {visible && panel && panel !== "Search history & favorites" && (
        <Dialog title={panel} onDismiss={dismiss}>
          {panel === "Local equalizer" ? (
            <Equalizer />
          ) : panel === "Your mixes" ? (
            <Shelves />
          ) : track ? (
            <Lyrics key={track.video} track={track} />
          ) : (
            <p>Choose a track to see lyrics.</p>
          )}
        </Dialog>
      )}
    </div>
  );
}
