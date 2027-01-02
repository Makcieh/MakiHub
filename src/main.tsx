import { usePlayer } from "./stores/player";
import { useFocus } from "./features/tasks/Focus";
import { useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter/index.css";
import "./styles.css";
import { Inbox } from "./features/home/Brief";
import { GameDetails, GameRules } from "./features/games/Details";
import { Home } from "./features/home/Home";
import { PlayerDialog } from "./features/home/HomePlayer";

import { PlayingDialog } from "./features/games/Playing";
import { FocusDialog, PlanDialog } from "./features/games/Planner";

import { Editor } from "./features/music/Library";
import { Music, SongDialog } from "./features/music/Music";

import { Welcome, UpdateCheck } from "./features/settings/Welcome";
import { Tasks, TaskDialog, TaskReminders } from "./features/tasks/Tasks";
import { Sidebar, Titlebar } from "./components/Shell";
import { MiniPlayer } from "./components/MiniPlayer";
import { Dialog } from "./components/ui";
import { Palette } from "./components/Palette";
import { accents, ambientDefaults } from "./lib/model";
import { localSong } from "./lib/sound";
import { useAmbient } from "./features/ambient/useAmbient";
import { AmbientScreen } from "./features/ambient/AmbientScreen";
import { desktop, native, setHubVisible } from "./lib/desktop";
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
import { Board, Pomodoro } from "./features/tasks/Tools";
import { Habits, HabitDialog, GroupDialog } from "./features/tasks/Habits";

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
import "./studio.css";
import "./features/music/deck.css";
import "./features/music/fit.css";
import "./features/ambient/ambient.css";
import { toggle } from "./stores/player";
const Settings = lazy(() =>
  import("./features/settings/Settings").then((m) => ({ default: m.Settings })),
);
const Games = lazy(() =>
  import("./features/games/Games").then((m) => ({ default: m.Games })),
);
const QuickApps = lazy(() => import("./features/apps/QuickApps"));
const GameDialog = lazy(() =>
  import("./features/games/GameDialog").then((m) => ({
    default: m.GameDialog,
  })),
);
const Workspace = lazy(() =>
  import("./features/projects/Workspace").then((m) => ({
    default: m.Workspace,
  })),
);
const Projects = lazy(() =>
  import("./features/projects/Projects").then((m) => ({ default: m.Projects })),
);
const ProjectDialog = lazy(() =>
  import("./features/projects/Projects").then((m) => ({
    default: m.ProjectDialog,
  })),
);
const pages = { Home, Games, Music, Projects, Settings, Tasks };
function Overlay() {
  const m = useHub((s) => s.modal);
  switch (m?.kind) {
    case "apps":
      return <QuickApps />;
    case "details":
      return <GameDetails game={m.game} />;
    case "inbox":
      return <Inbox />;
    case "listEditor":
      return <Editor id={m.list} />;
    case "timer":
      return (
        <Dialog title="Focus timer">
          <Pomodoro />
        </Dialog>
      );
    case "habit":
      return <HabitDialog id={m.id} />;
    case "habitGroup":
      return <GroupDialog id={m.id} />;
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
      return (
        <TaskDialog
          at={m.at}
          item={m.item}
          day={m.day}
          projectId={m.projectId}
        />
      );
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
    modal: openedDialog,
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
      const shortcut = useHub.getState().data.prefs.keys ?? {};
      if (e.ctrlKey && !e.altKey && !e.shiftKey && !e.repeat) {
        const key = e.key.toLowerCase();
        if (key === "7" && !document.querySelector("dialog[open]")) {
          e.preventDefault();
          modal({ kind: "apps" });
          return;
        }
        if (key === (shortcut.task ?? "j")) {
          e.preventDefault();
          modal({ kind: "task" });
          return;
        }
        if (key === (shortcut.focus ?? "i")) {
          e.preventDefault();
          modal({ kind: "timer" });
          return;
        }
      }
      if (e.ctrlKey && e.key.toLowerCase() === (shortcut.search ?? "k")) {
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
    const el = document.querySelector("main");
    el?.scrollTo(0, 0);
    if (
      !useHub.getState().data.prefs.reduceMotion &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      el?.animate(
        [
          { opacity: 0.45, transform: "translateY(4px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 180 },
      );
  }, [page]);
  useEffect(() => {
    const days = prefs.backupDays;
    if (!desktop || !days) return;
    const run = () => void native("backups", { days }).catch(notify);
    const start = setTimeout(run, 10000);
    const timer = setInterval(run, 3600000);
    return () => {
      clearTimeout(start);
      clearInterval(timer);
    };
  }, [prefs.backupDays]);
  const watches = useHub((s) => s.data.projects.some((p) => p.watchDeploy));
  useEffect(() => {
    if (!desktop || !watches) return;
    const run = () =>
      void import("./lib/deployments")
        .then((m) => m.watchDeployments())
        .catch(notify);
    const start = setTimeout(run, 12000);
    const timer = setInterval(run, 900000);
    return () => {
      clearTimeout(start);
      clearInterval(timer);
    };
  }, [watches]);
  const View = pages[page];
  const focusing = useFocus((s) => s.length > 0 && !s.rest);
  const gaming = useHub((s) => !!s.running.size && !!s.data.prefs.autoGaming);
  const mode = focusing
    ? "Focus"
    : gaming
      ? "Gaming"
      : activeMode(prefs, clock);
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.loading);
  const current = useHub((s) => s.data.queue[s.data.index]?.video);
  const ambientOptions = prefs.ambient ?? ambientDefaults;
  const ambient = useAmbient(
    ambientOptions,
    !!(compact || prefs.setupPending || openedDialog || error),
    page === "Music" &&
      !!current &&
      !localSong(current) &&
      (playing || loading),
  );
  const dynamic = prefs.dynamicTheme;
  const hour = clock.getHours();
  const tone =
    dynamic === "Time"
      ? hour < 6 || hour >= 21
        ? 0
        : hour < 12
          ? 1
          : hour < 18
            ? 2
            : 3
      : dynamic === "Music" && playing && current
        ? Array.from(current).reduce((a, c) => (a + c.charCodeAt(0)) % 4, 0)
        : undefined;
  const theme =
    tone === undefined
      ? prefs.theme
      : ["Classic", "Daylight", "Lagoon", "Dusk"][tone];
  const light =
    mode !== "Night" &&
    (tone === undefined ? prefs.light : theme === "Daylight");
  return (
    <ModeContext.Provider value={mode}>
      <div
        ref={ambient.shell}
        data-mode={mode}
        data-ambient={ambient.active ? ambientOptions.style : undefined}
        data-return={ambientOptions.returnAnimation}
        data-hidden={ambient.hidden || undefined}
        data-compact-nav={prefs.compactNav}
        data-quiet={prefs.reduceMotion}
        className={
          "app " +
          (compact ? "compact " : "") +
          (light ? "light" : "") +
          (prefs.wallpaper || prefs.slides?.length || prefs.video
            ? " custom-bg"
            : "")
        }
        data-theme={mode === "Night" ? "Classic" : theme}
        style={
          {
            "--color":
              tone === undefined
                ? accents[prefs.accent]
                : [accents.Violet, accents.Sky, accents.Mint, accents.Rose][
                    tone
                  ],
            "--glass": 100 - (prefs.glass ?? 8) + "%",
            "--ambient-brightness": ambientOptions.brightness / 100,
            zoom: compact ? 1 : (prefs.scale ?? 100) / 100,
            height: compact ? "100dvh" : 10000 / (prefs.scale ?? 100) + "dvh",
          } as React.CSSProperties
        }
      >
        <Backdrop
          tone={ambient.active ? undefined : tone}
          ambient={ambient.active}
          hidden={ambient.hidden || compact}
        />
        <MusicKeys />
        <GameRules />
        {compact && <FloatingPlayer />}
        <TaskReminders />
        <Titlebar />
        <Sidebar page={page} />
        <main>
          <div className="content" data-page={page}>
            {error && <p className="error">{error}</p>}
            {page !== "Music" && (
              <Suspense fallback={<small>Loading…</small>}>
                <View />
              </Suspense>
            )}
            <div hidden={page !== "Music"}>
              <Music
                suspendVisualizer={ambient.active || ambient.hidden || compact}
              />
            </div>
          </div>
        </main>
        <MiniPlayer />
        {prefs.setupPending ? (
          <Welcome />
        ) : (
          <Suspense fallback={null}>
            <Overlay />
          </Suspense>
        )}
        <UpdateCheck />
        {ambient.active && (
          <AmbientScreen options={ambientOptions} dismiss={ambient.dismiss} />
        )}
        {toast && (
          <div role="status" className="toast">
            {toast}{" "}
            {useHub.getState().undo && (
              <button
                className="on ml-3"
                onClick={() => useHub.getState().undo?.()}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </ModeContext.Provider>
  );
}
const root = createRoot(document.getElementById("root")!);
hydrate()
  .then(() => {
    const habits = location.hash === "#habits";
    if (habits) go("Tasks");
    root.render(<App />);
    if (desktop)
      void setHubVisible(
        habits || !useHub.getState().data.prefs.startInTray,
      ).catch(notify);
  })
  .catch(() => {
    if (desktop) void setHubVisible(true).catch(notify);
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
