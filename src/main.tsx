import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter/index.css";
import "./styles.css";
import { Home } from "./features/home/Home";
import { PlayerDialog } from "./features/home/HomePlayer";
import { Games } from "./features/games/Games";
import { PlayingDialog } from "./features/games/Playing";
import { FocusDialog, PlanDialog } from "./features/games/Planner";
import { GameDialog } from "./features/games/GameDialog";
import { Music, SongDialog } from "./features/music/Music";
import { Projects, ProjectDialog } from "./features/projects/Projects";
import { Settings } from "./features/settings/Settings";
import { Welcome, UpdateCheck } from "./features/settings/Welcome";
import { Tasks, TaskDialog, TaskReminders } from "./features/tasks/Tasks";
import { Sidebar, Titlebar } from "./components/Shell";
import { MiniPlayer } from "./components/MiniPlayer";
import { Dialog } from "./components/ui";
import { Palette } from "./components/Palette";
import { accents } from "./lib/model";
import { desktop, win } from "./lib/desktop";
import {
  scanGames,
  watchGames,
  check,
  go,
  hydrate,
  modal,
  notify,
  useHub,
  type Page,
} from "./stores/hub";
import { activeMode } from "./lib/activity";
import { Board, Pomodoro, Habits } from "./features/tasks/Tools";
import { Workspace } from "./features/projects/Workspace";
import {
  MusicKeys,
  FloatingPlayer,
  useFloat,
  floating,
} from "./features/music/Extras";
import {
  ModeContext,
  ModeSchedule,
  Customize,
} from "./features/home/Dashboard";
import { Backdrop } from "./features/settings/Studio";
import { useState } from "react";
import "./upgrade.css";
import { toggle } from "./stores/player";
const pages = { Home, Games, Music, Projects, Settings, Tasks };
function Overlay() {
  const m = useHub((s) => s.modal);
  switch (m?.kind) {
    case "timer":
      return (
        <Dialog title="Focus timer">
          <Pomodoro />
        </Dialog>
      );
    case "habits":
      return (
        <Dialog title="Daily habits">
          <Habits />
        </Dialog>
      );
    case "board":
      return <Board day={m.day} />;
    case "workspace":
      return <Workspace id={m.projectId} />;
    case "customize":
      return <Customize />;
    case "modes":
      return <ModeSchedule />;
    case "task":
      return <TaskDialog item={m.item} day={m.day} projectId={m.projectId} />;
    case "queue":
    case "expanded":
      return <PlayerDialog expanded={m.kind === "expanded"} />;
    case "playing":
      return <PlayingDialog />;
    case "focus":
      return <FocusDialog />;
    case "plan":
      return <PlanDialog gameId={m.gameId} day={m.day} />;
    case "game":
      return <GameDialog item={m.item} />;
    case "project":
      return <ProjectDialog item={m.item} />;
    case "song":
    case "playlist":
      return <SongDialog playlist={m.kind === "playlist"} />;
    case "palette":
      return <Palette />;
    case "confirm":
      return (
        <Dialog title={m.title}>
          <p>{m.text}</p>
          <div className="row justify-end">
            <button className="secondary" onClick={() => modal(null)}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                modal(null);
                m.action();
              }}
            >
              {m.label}
            </button>
          </div>
        </Dialog>
      );
    default:
      return null;
  }
}
function App() {
  const compact = useFloat((s) => s.active);
  const [clock, setClock] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  const {
    page,
    data: { prefs },
    toast,
    error,
  } = useHub();
  useEffect(() => {
    check();
    void scanGames();
    const stopWatching = watchGames();
    const timer = setInterval(() => check(), 300000);
    function key(e: KeyboardEvent) {
      if (useFloat.getState().active) {
        if (e.key === "Escape") void floating(false);
        return;
      }
      if (useHub.getState().modal || useHub.getState().data.prefs.setupPending)
        return;
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        modal({ kind: "palette" });
      }
      if (e.ctrlKey && /^[1-6]$/.test(e.key)) {
        e.preventDefault();
        go(Object.keys(pages)[Number(e.key) - 1] as Page);
      }
      if (e.code === "Space" && !e.repeat && e.target === document.body) {
        e.preventDefault();
        toggle();
      }
    }
    window.addEventListener("keydown", key);
    return () => {
      stopWatching?.();
      clearInterval(timer);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    document.querySelector("main")?.scrollTo(0, 0);
  }, [page]);
  const View = pages[page];
  const mode = activeMode(prefs, clock);
  const light = mode !== "Night" && prefs.light;
  return (
    <ModeContext.Provider value={mode}>
      <div
        data-mode={mode}
        className={
          "app " +
          (compact ? "compact " : "") +
          (light ? "light" : "") +
          (prefs.wallpaper || prefs.slides?.length || prefs.video
            ? " custom-bg"
            : "")
        }
        data-theme={mode === "Night" ? "Classic" : prefs.theme}
        style={
          {
            "--color": accents[prefs.accent],
            "--glass": 100 - (prefs.glass ?? 8) + "%",
            zoom: compact ? 1 : (prefs.scale ?? 100) / 100,
            height: compact ? "100dvh" : 10000 / (prefs.scale ?? 100) + "dvh",
          } as React.CSSProperties
        }
      >
        <Backdrop />
        <MusicKeys />
        {compact && <FloatingPlayer />}
        <TaskReminders />
        <Titlebar />
        <Sidebar page={page} />
        <main>
          <div className="content">
            {error && <p className="error">{error}</p>}
            {page !== "Music" && <View />}
            <div hidden={page !== "Music"}>
              <Music />
            </div>
          </div>
        </main>
        <MiniPlayer />
        {prefs.setupPending ? <Welcome /> : <Overlay />}
        <UpdateCheck />
        {toast && (
          <div role="status" className="toast">
            {toast}
          </div>
        )}
      </div>
    </ModeContext.Provider>
  );
}
const root = createRoot(document.getElementById("root")!);
hydrate()
  .then(() => {
    root.render(<App />);
    if (desktop && !useHub.getState().data.prefs.startInTray)
      void win().show().catch(notify);
  })
  .catch(() => {
    if (desktop) void win().show().catch(notify);
    root.render(
      <div className="app">
        <Titlebar />
        <main>
          <h2>Unable to read your library</h2>
          <p>
            Your saved data has been left untouched. Check library.json in
            %APPDATA%\\dev.maki.hub and restart MakiHub.
          </p>
        </main>
      </div>,
    );
  });
