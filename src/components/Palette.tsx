import { useState, useEffect } from "react";
import {
  Gamepad2,
  Square,
  Globe2,
  Music2,
  Disc3,
  ArrowUpRight,
  Plus,
  CalendarCheck2,
  LayoutGrid,
} from "lucide-react";
import { launchApp } from "../lib/desktop";
import { Dialog, SearchBox } from "./ui";
import {
  useGames,
  useHub,
  modal,
  notify,
  visit,
  controlGame,
  useSessions,
} from "../stores/hub";
import { play, playList } from "../stores/player";
export function Palette() {
  const games = useGames();
  const session = useSessions();
  const { projects, playlists, queue, liked, tasks, quickApps } = useHub(
    (s) => s.data,
  );
  const [q, search] = useState(""),
    [index, set] = useState(0);
  const tracks = [
    ...new Map(
      [
        ...(useHub.getState().data.localTracks ?? []),
        ...liked,
        ...queue,
        ...playlists.flatMap((l) => l.tracks),
      ].map((t) => [t.video, t]),
    ).values(),
  ];
  const items = [
    ...quickApps.map((app) => ({
      label: app.name,
      type: "App",
      icon: LayoutGrid,
      run: () => launchApp(app).catch(notify),
    })),
    {
      label: "Quick Apps",
      type: "Launcher",
      icon: LayoutGrid,
      run: () => modal({ kind: "apps" }),
    },
    ...games.map((g) => ({
      label: g.name,
      type: session(g)?.multiple
        ? "Playing"
        : session(g)
          ? "Stop game"
          : g.platform,
      icon: session(g) && !session(g)?.multiple ? Square : Gamepad2,
      run: () => controlGame(g, session(g)),
    })),
    ...projects.map((p) => ({
      label: p.name,
      type: "Project",
      icon: Globe2,
      run: () => visit(p.url),
    })),
    ...tasks.map((item) => ({
      label: item.title,
      type: "Task",
      icon: CalendarCheck2,
      run: () => modal({ kind: "task", item }),
    })),
    ...playlists.map((l) => ({
      label: l.name,
      type: "Playlist",
      icon: Disc3,
      run: () => playList(l),
    })),
    ...tracks.map((t) => ({
      label: t.title,
      type: t.artist,
      icon: Music2,
      run: () => play([t]),
    })),
    ...(["game", "song", "project", "task"] as const).map((kind) => ({
      label: "Add " + (kind === "song" ? "music" : kind),
      type: "Action",
      icon: Plus,
      run: () => modal({ kind }),
    })),
  ].filter((i) =>
    (i.label + " " + i.type).toLowerCase().includes(q.toLowerCase()),
  );
  function run(i: number) {
    if (items[i]) {
      modal(null);
      items[i].run();
    }
  }
  useEffect(() => {
    document
      .querySelector(".picker .selected")
      ?.scrollIntoView({ block: "nearest" });
  }, [index, q]);
  return (
    <Dialog title="Command palette" wide>
      <div
        className="stack"
        ref={(el) => {
          if (el && !el.contains(document.activeElement))
            el.querySelector("input")?.focus();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
            e.preventDefault();
            run(index);
          }
          if (items.length && ["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            set(
              (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                items.length,
            );
          }
        }}
      >
        <SearchBox
          value={q}
          set={(v) => {
            search(v);
            set(0);
          }}
          placeholder="Search apps, games, projects, tasks and music"
        />
        <div className="picker">
          {items.map(({ label, type, icon: Glyph }, i) => (
            <button
              key={i}
              className={"row " + (i === index ? "selected" : "")}
              onMouseMove={() => set(i)}
              onClick={() => run(i)}
            >
              <Glyph size={17} />
              <span className="flex-1 truncate">{label}</span>
              <small>{type}</small>
              <ArrowUpRight size={15} />
            </button>
          ))}
          {!items.length && <p>No results found.</p>}
        </div>
        <small>↑ ↓ Navigate　 Enter Open　 Esc Close</small>
      </div>
    </Dialog>
  );
}
