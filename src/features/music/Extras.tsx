import { Pages } from "./Pages";
import { Cover } from "./Library";
import { Progress } from "../home/HomePlayer";
import { Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { create } from "zustand";
import {
  LogicalSize,
  PhysicalSize,
  PhysicalPosition,
} from "@tauri-apps/api/dpi";
import { listen } from "@tauri-apps/api/event";
import {
  Maximize2,
  PictureInPicture2,
  Trash2,
  FolderInput,
} from "lucide-react";
import { desktop, native, win } from "../../lib/desktop";
import {
  data,
  modal,
  notify,
  prefs,
  remove,
  update,
  useHub,
} from "../../stores/hub";
import { next, play, playList, toggle } from "../../stores/player";
import { topSongs } from "../../lib/activity";
import { Art, Controls, Volume } from "../../components/MiniPlayer";
import { Icon } from "../../components/ui";

export const useFloat = create(() => ({ active: false }));
let original: PhysicalSize,
  position: PhysicalPosition,
  maximized = false,
  changing = false;
export async function floating(on: boolean) {
  if (changing || !desktop) return;
  changing = true;
  const w = win();
  try {
    if (on) {
      maximized = await w.isMaximized();
      if (maximized) await w.unmaximize();
      original = await w.innerSize();
      position = await w.outerPosition();
      await w.setMinSize(new LogicalSize(350, 194));
      await w.setSize(new LogicalSize(380, 212));
      await w.setAlwaysOnTop(true);
    } else {
      await w.setAlwaysOnTop(false);
      await w.setMinSize(new LogicalSize(920, 660));
      await w.setSize(original);
      await w.setPosition(position);
      if (maximized) await w.maximize();
    }
    useFloat.setState({ active: on });
  } catch (e) {
    notify(e);
    if (on) {
      await w.setMinSize(new LogicalSize(920, 660)).catch(notify);
      if (original) await w.setSize(original).catch(notify);
    }
  } finally {
    changing = false;
  }
}
export function FloatingPlayer() {
  const track = useHub((s) => s.data.queue[s.data.index]);
  return (
    <div className="floating">
      <div data-tauri-drag-region className="row">
        <Art track={track} />
        <div data-tauri-drag-region className="flex-1 min-w-0">
          <b className="block truncate">{track?.title ?? "MakiHub"}</b>
          <small className="block truncate">{track?.artist}</small>
        </div>
        <Icon
          label="Restore window"
          icon={Maximize2}
          onClick={() => floating(false)}
        />
      </div>
      <Controls />
      <Progress />
      <div className="row justify-center">
        <Volume />
      </div>
    </div>
  );
}
export function FloatButton() {
  const queued = useHub((s) => s.data.queue.length > 0);
  return (
    <button
      className="secondary"
      disabled={!desktop || !queued}
      title={
        queued ? "Always-on-top player" : "Queue a song to float the player"
      }
      onClick={() => floating(true)}
    >
      <PictureInPicture2 />
      Float
    </button>
  );
}
export function MusicKeys() {
  const enabled = useHub((s) => !!s.data.prefs.hotkeys);
  useEffect(() => {
    if (!desktop || !enabled) return;
    let disposed = false;
    const listener = listen<number>("music-key", (e) => {
      if (!disposed) {
        if (e.payload === 2) toggle();
        else next(e.payload === 1 ? -1 : 1);
      }
    });
    listener
      .then(() => {
        if (!disposed) return native("music_keys", { enabled: true });
      })
      .catch((e) => {
        if (!disposed) {
          prefs({ hotkeys: false });
          notify(e);
        }
      });
    return () => {
      disposed = true;
      listener.then((off) => off()).catch(() => {});
      void native("music_keys", { enabled: false }).catch(notify);
    };
  }, [enabled]);
  return null;
}
export function History() {
  const log = useHub((s) => s.data.listening) ?? [];
  const [top, rank] = useState(false);
  const rows = top
    ? topSongs(log).map((r) => ({ track: r.track, label: r.count + " plays" }))
    : log.map((r) => ({
        track: r.track,
        label: new Date(r.at).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }),
      }));

  return (
    <>
      <div className="row between tools-row">
        <button className="secondary" onClick={() => rank(!top)}>
          {top ? "Recently played" : "Most played"}
        </button>
        <small>{top ? "Most played" : "Recent plays"}</small>
      </div>
      {!rows.length && (
        <p>Your listening history starts when you play a track.</p>
      )}
      <Pages key={String(top)} items={rows}>
        {({ track, label }, i) => (
          <button
            key={i}
            className="track row w-full text-left"
            onClick={() =>
              play(
                rows.map((r) => r.track),
                i,
              )
            }
          >
            <Art track={track} />
            <span className="flex-1 min-w-0 mx-2">
              <b className="block truncate">{track.title}</b>
              <small className="block truncate">{track.artist}</small>
            </span>
            <small>{label}</small>
          </button>
        )}
      </Pages>
    </>
  );
}
export function PlaylistFolders({
  subset,
}: { subset?: import("../../lib/model").Playlist[] } = {}) {
  const all = useHub((s) => s.data.playlists);
  const lists = subset ?? all;
  const [filter, change] = useState(""),
    [id, edit] = useState(""),
    [folder, set] = useState("");
  const folders = [...new Set(lists.map((l) => l.folder).filter(Boolean))];
  return (
    <>
      <select
        aria-label="Playlist folder"
        value={filter}
        onChange={(e) => change(e.target.value)}
      >
        <option value="">All folders</option>
        {folders.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      <datalist id="folders">
        {folders.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </datalist>
      <Pages
        key={filter}
        items={lists.filter((l) => !filter || l.folder === filter)}
      >
        {(l) => (
          <div key={l.id}>
            {id !== l.id && (
              <div className="row track">
                <button
                  className="row flex-1 min-w-0 text-left"
                  onClick={() => playList(l)}
                >
                  <Cover list={l} />
                  <span className="min-w-0">
                    <b className="block truncate">{l.name}</b>
                    <small className="block truncate">
                      {l.resumeIndex !== undefined
                        ? "Resume #" +
                          Math.min(l.resumeIndex + 1, l.tracks.length) +
                          " · "
                        : l.folder
                          ? l.folder + " · "
                          : ""}
                      {l.list
                        ? "YouTube"
                        : l.tracks.length +
                          (l.tracks.length === 1 ? " track" : " tracks")}
                    </small>
                  </span>
                </button>
                <Icon
                  icon={Pencil}
                  label="Edit playlist"
                  onClick={() => modal({ kind: "listEditor", list: l.id })}
                />
                <Icon
                  icon={FolderInput}
                  label="Move to folder"
                  onClick={() => {
                    edit(id === l.id ? "" : l.id);
                    set(l.folder ?? "");
                  }}
                />
                <Icon
                  label="Remove playlist"
                  icon={Trash2}
                  onClick={() => {
                    change("");
                    remove("playlists", l);
                  }}
                />
              </div>
            )}
            {id === l.id && (
              <form
                className="row inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  update({
                    playlists: data().playlists.map((v) =>
                      v.id === id
                        ? { ...v, folder: folder.trim() || undefined }
                        : v,
                    ),
                  });
                  edit("");
                  change("");
                }}
              >
                <input
                  list="folders"
                  autoFocus
                  value={folder}
                  onChange={(e) => set(e.target.value)}
                  placeholder="Folder name or blank to remove"
                />
                <button className="primary">Save</button>
                <button
                  className="secondary"
                  type="button"
                  onClick={() => edit("")}
                >
                  Cancel
                </button>
              </form>
            )}
          </div>
        )}
      </Pages>
    </>
  );
}
