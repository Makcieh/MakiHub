import { recordSession } from "../lib/activity";
import { importGroups } from "../lib/habits";
import { create } from "zustand";
import type { Session } from "../lib/playing";
import { discoverIcons } from "../lib/projectIcons";
import { useMemo } from "react";
import {
  defaults,
  schema,
  detectedGame,
  installedArtwork,
  reconcileGames,
  scanSummary,
  visibleGames,
  type Data,
  type Game,
  type Project,
  type Task,
} from "../lib/model";
import { native, desktop, openWeb, setHubVisible } from "../lib/desktop";
export type Page =
  "Home" | "Games" | "Music" | "Projects" | "Settings" | "Tasks";
export type Modal =
  | { kind: "details"; game: Game }
  | { kind: "listEditor"; list: string }
  | { kind: "inbox" }
  | { kind: "board"; day: string }
  | { kind: "workspace"; projectId: string }
  | { kind: "customize" | "habits" | "timer" | "modes" }
  | { kind: "habit" | "habitGroup"; id?: string }
  | { kind: "task"; at?: string; item?: Task; day?: string; projectId?: string }
  | { kind: "game"; item?: Game }
  | { kind: "plan"; gameId?: string; day?: string }
  | { kind: "focus" | "playing" | "queue" | "expanded" }
  | { kind: "project"; item?: Project }
  | { kind: "palette" | "song" | "playlist" | "apps" }
  | {
      kind: "confirm";
      title: string;
      text: string;
      label: string;
      action: () => void;
    };
type Health = { online: boolean; latency: number; code?: number };

type Hub = {
  running: Map<string, Session>;
  scanning: boolean;
  lastScan?: ReturnType<typeof scanSummary> & { at: number };
  scanError?: string;
  installed: Map<string, string> | null;
  data: Data;
  page: Page;
  modal: Modal | null;
  toast: string;
  undo?: () => void;
  health: Record<string, Health | null>;
  projectIcons: Record<string, string[]>;
  error: string;
};
export const useHub = create<Hub>(() => ({
  running: new Map(),
  scanning: false,
  installed: null,
  data: defaults,
  page: "Home",
  modal: null,
  toast: "",
  health: {},
  projectIcons: {},
  error: "",
}));
export const data = () => useHub.getState().data;
export const go = (page: Page) => useHub.setState({ page, modal: null });
export const modal = (modal: Modal | null) => useHub.setState({ modal });
let timer: number;
export function notify(msg: unknown, undo?: () => void) {
  clearTimeout(timer);
  useHub.setState({
    undo,
    toast: String(msg instanceof Error ? msg.message : msg),
  });
  timer = window.setTimeout(
    () => useHub.setState({ toast: "", undo: undefined }),
    undo ? 9000 : 4000,
  );
}
let pending = Promise.resolve();
export const flush = () => pending;
export function update(part: Partial<Data>) {
  saveLibrary({ ...data(), ...part }, part.journal !== undefined);
}
export function saveLibrary(next: Data, debounce = false) {
  useHub.setState({ data: next });
  pending = pending
    .then(async () => {
      if (next !== data()) return;
      if (debounce) {
        // Batch typing while keeping the pending write visible to flush().
        await new Promise((resolve) => setTimeout(resolve, 350));
        if (next !== data()) return;
      }
      const json = JSON.stringify(next);
      if (desktop) await native("save_data", { data: json });
      else localStorage.setItem("makihub", json);
      useHub.setState({ error: "" });
    })
    .catch((e) =>
      useHub.setState({ error: "Changes could not be saved. " + String(e) }),
    );
}
export const prefs = (part: Partial<Data["prefs"]>) =>
  update({ prefs: { ...data().prefs, ...part } });
export async function hydrate() {
  const raw = desktop
    ? await native<string | null>("load_data")
    : localStorage.getItem("makihub");
  if (raw !== null) {
    const library = schema.parse(JSON.parse(raw));
    library.habitGroups = importGroups(library.habits, library.habitGroups);
    useHub.setState({ data: library, page: library.prefs.startPage });
  }
}
export function useGames() {
  const saved = useHub((s) => s.data.games);
  const installed = useHub((s) => s.installed);
  return useMemo(() => visibleGames(saved, installed), [saved, installed]);
}
export async function scanGames(manual = false) {
  if (useHub.getState().scanning || (!desktop && !manual)) return;
  useHub.setState({ scanning: true });
  try {
    const found = detectedGame
      .array()
      .parse(await native("scan_installed_games"));
    const installed = installedArtwork(found);
    const before = data().games;
    const report = scanSummary(before, found, useHub.getState().installed);
    const games = reconcileGames(before, found);
    if (games.length !== before.length || games.some((g, i) => g !== before[i]))
      update({ games });
    useHub.setState({
      installed,
      lastScan: { ...report, at: Date.now() },
      scanError: undefined,
    });
    void refreshRunning();
    if (manual) {
      const changes = [
        report.added && report.added + " new",
        report.returned && report.returned + " back",
        report.missing && report.missing + " unavailable",
      ].filter(Boolean);
      notify(
        [
          report.count + " detected",
          ...(changes.length ? changes : ["No changes"]),
        ].join(" · "),
      );
    }
  } catch (e) {
    useHub.setState({
      scanError: "Scan failed. Showing the previous library.",
    });
    notify(e);
  } finally {
    useHub.setState({ scanning: false });
  }
}
const targetKey = (target: string) =>
  target
    .trim()
    .replaceAll("\\", "/")
    .toLowerCase()
    .replace(/^steam:\/\/run\//, "steam://rungameid/")
    .replace(/\/$/, "");
export function useSessions() {
  const sessions = useHub((s) => s.running);
  return (game: Game) => sessions.get(targetKey(game.target));
}
let samples = new Map<string, number>(),
  checkpoint = 0;
function observeGames(
  running: Map<string, Session>,
  prior: Map<string, Session>,
) {
  const now = Date.now();
  if (!running.size && !prior.size) return;
  const changed =
    running.size !== prior.size ||
    [...running].some(([k, v]) => prior.get(k)?.session !== v.session);
  if (!changed && now - checkpoint < 30000) return;
  // Finish the last observed interval before switching to the new sessions.
  const result = recordSession(
    data().playLog ?? [],
    data().games,
    (g) => prior.get(targetKey(g.target)),
    samples,
    now,
  );
  if (samples.size && now - checkpoint <= 120000)
    update({ playLog: result.log });
  samples = new Map([...running.values()].map((v) => [v.session, now]));
  checkpoint = now;
}
export let quietFocus = false;
export function silence(value: boolean) {
  quietFocus = value;
}
export function reminder(text: string, urgent = false) {
  update({
    inbox: [
      { message: text, at: Date.now(), id: crypto.randomUUID() },
      ...(data().inbox ?? []),
    ].slice(0, 150),
  });
  if (quietFocus && !urgent) return;
  notify(text);
  if (desktop && data().prefs.alerts)
    void native("desktop_alert", { message: text }).catch(notify);
}
let checking: Promise<void> | undefined;
function refreshRunning(): Promise<void> {
  if (!desktop) return Promise.resolve();
  if (checking) return checking;
  checking = native<Session[]>("running_games")
    .then((items) => {
      const current = useHub.getState().running;
      const running = new Map(
        items.map((item) => [targetKey(item.target), item]),
      );
      observeGames(running, current);
      if (
        current.size !== running.size ||
        [...running].some(
          ([k, v]) =>
            current.get(k)?.session !== v.session ||
            current.get(k)?.multiple !== v.multiple,
        )
      )
        useHub.setState({ running });
    })
    .catch(() => {
      if (useHub.getState().running.size)
        useHub.setState({ running: new Map() });
    })
    .finally(() => {
      checking = undefined;
    });
  return checking;
}
export function watchGames() {
  if (!desktop) return;
  const refresh = () => {
    void refreshRunning();
  };
  refresh();
  const timer = window.setInterval(refresh, 3000);
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}

async function stopGame(game: Game, { target, session }: Session) {
  try {
    await native("stop_game", { target, session });
    notify(
      "Close requested. Check " + game.name + " for a save or exit prompt.",
    );
    window.setTimeout(refreshRunning, 700);
  } catch (e) {
    notify(e);
    void refreshRunning();
  }
}
export function controlGame(game: Game, active?: Session) {
  const running =
    active ?? useHub.getState().running.get(targetKey(game.target));
  if (!running) return launch(game);
  if (running.multiple) return modal({ kind: "playing" });
  modal({
    kind: "confirm",
    title: "Stop " + game.name + "?",
    text:
      "Save your progress first. MakiHub will ask " +
      running.exe +
      " to close. You may need to confirm inside the game.",
    label: "Stop game",
    action: () => void stopGame(game, running),
  });
}
const launching = new Set<string>();
async function launch(game: Game) {
  if (launching.has(game.id)) return;
  launching.add(game.id);
  try {
    notify("Launching " + game.name + "…");
    const { kind, target, args } = game;
    await native("launch_game", { kind, target, args });
    update({
      games: data().games.map((g) =>
        g.id === game.id
          ? { ...g, lastPlayed: Date.now(), playCount: g.playCount + 1 }
          : g,
      ),
    });
    if (data().prefs.gameTray) await setHubVisible(false);
  } catch (e) {
    notify(e);
  } finally {
    launching.delete(game.id);
  }
}
export function remove(
  kind: "games" | "projects" | "playlists",
  item: { name: string; id: string },
) {
  if (
    kind === "games" &&
    data().games.some((g) => g.id === item.id && g.source)
  ) {
    modal({
      kind: "confirm",
      title: "Hide " + item.name + "?",
      text: "This keeps it out of future scans. Restore hidden games from the Games page.",
      label: "Hide game",
      action: () =>
        update({
          games: data().games.map((g) =>
            g.id === item.id ? { ...g, hidden: true } : g,
          ),
        }),
    });
    return;
  }
  modal({
    kind: "confirm",
    title: "Remove " + item.name + "?",
    text:
      kind === "projects"
        ? "Linked tasks will be kept as personal tasks. Only the project entry is removed."
        : "This only removes the entry from MakiHub.",
    label: "Remove",
    action: () => {
      const previous = data();
      update({
        [kind]: data()[kind].filter((i) => i.id !== item.id),
        ...(kind === "projects" && {
          tasks: data().tasks.map((t) =>
            t.projectId === item.id ? { ...t, projectId: undefined } : t,
          ),
        }),
      });
      notify("Removed " + item.name, () => {
        if (!data()[kind].some((x) => x.id === item.id)) {
          const removed = previous[kind].find((x) => x.id === item.id);
          if (removed)
            update({
              [kind]: [removed, ...data()[kind]],
              ...(kind === "projects" && {
                tasks: data().tasks.map((t) =>
                  !t.projectId &&
                  previous.tasks.some(
                    (s) => s.id === t.id && s.projectId === item.id,
                  )
                    ? { ...t, projectId: item.id }
                    : t,
                ),
              }),
            });
        }
        notify("Restored");
      });
    },
  });
}
export const visit = (url: string) => {
  if (data().projects.some((p) => p.url === url))
    update({
      projects: data().projects.map((p) =>
        p.url === url ? { ...p, opened: Date.now() } : p,
      ),
    });
  return openWeb(url).catch(notify);
};
function saveCheck(url: string, status: Health) {
  if (!data().projects.some((p) => p.url === url)) return;
  update({
    projects: data().projects.map((p) =>
      p.url === url
        ? {
            ...p,
            checks: [
              {
                at: Date.now(),
                online: status.online,
                latency: status.latency ?? 0,
              },
              ...(p.checks ?? []),
            ].slice(0, 288),
          }
        : p,
    ),
  });
}
const checks: string[] = [];
let inFlight = 0;
function pump() {
  while (inFlight < 4 && checks.length) {
    const url = checks.shift()!;
    inFlight++;
    native<Health & { head?: string; page?: string }>("check_project_status", {
      url,
    })
      .then(({ head, page, ...status }) => {
        saveCheck(url, status);
        const icons = head && page ? discoverIcons(head, page) : [];
        useHub.setState((s) => ({
          health: { ...s.health, [url]: status },
          projectIcons:
            icons.length || status.online
              ? { ...s.projectIcons, [url]: icons }
              : s.projectIcons,
        }));
      })
      .catch(() => {
        const failure = { online: false, latency: 0 };
        saveCheck(url, failure);
        useHub.setState((s) => ({ health: { ...s.health, [url]: failure } }));
      })
      .finally(() => {
        inFlight--;
        pump();
      });
  }
}
export function check(items: Project[] = data().projects) {
  if (!desktop) return;
  for (const p of items) {
    if (useHub.getState().health[p.url] === null) continue;
    useHub.setState((s) => ({ health: { ...s.health, [p.url]: null } }));
    checks.push(p.url);
  }
  pump();
}
