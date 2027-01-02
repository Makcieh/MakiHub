import { z } from "zod";
export const platforms = [
  "Minecraft",
  "Steam",
  "Epic",
  "Xbox",
  "Local",
  "Indie",
  "Riot",
  "Google Play",
] as const;
export const categories = [
  "Production",
  "Preview",
  "Tool",
  "Experiment",
] as const;
export const accents = {
  Violet: "#a58aff",
  Sky: "#75bdff",
  Mint: "#62d6ae",
  Rose: "#ff8eb4",
  Amber: "#ffc27a",
};
export const web = (value: string) => {
  try {
    const u = new URL(value);
    return (
      ["https:", "http:"].includes(u.protocol) &&
      !!u.hostname &&
      !u.username &&
      !u.password
    );
  } catch {
    return false;
  }
};
const url = z.string().refine(web);
const id = z.string().min(1);
const base = z.object({
  id,
  name: z.string().trim().min(1),
  pinned: z.boolean(),
});
const clockTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .optional();
const weekdays = z
  .array(z.number().int().min(0).max(6))
  .min(1)
  .max(7)
  .refine((days) => new Set(days).size === days.length);
export const playSchedule = z.discriminatedUnion("repeat", [
  z.object({ repeat: z.literal("once"), date: z.iso.date(), time: clockTime }),
  z.object({
    repeat: z.literal("weekly"),
    days: weekdays,
    time: clockTime,
  }),
]);
export type PlaySchedule = z.infer<typeof playSchedule>;
export const modes = [
  "Default",
  "Work",
  "Gaming",
  "Chill",
  "Night",
  "Focus",
] as const;
export const widgets = [
  "Games",
  "Music",
  "Projects",
  "Clock",
  "Today",
  "Notes",
  "Focus",
  "Habits",
  "Stats",
] as const;
export const backlog = ["Want to play", "Playing", "Completed"] as const;
export const priorities = ["Normal", "High", "Low"] as const;
const layout = z
  .array(
    z.object({ name: z.enum(widgets), span: z.number().int().min(1).max(3) }),
  )
  .max(widgets.length)
  .refine((rows) => new Set(rows.map((r) => r.name)).size === rows.length);
export type Layout = z.infer<typeof layout>;
export type Mode = (typeof modes)[number];
const imageData = z
  .string()
  .max(7000000)
  .regex(/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/);
export const taskSchema = z.object({
  id,
  title: z.string().trim().min(1).max(160),
  notes: z.string().optional(),
  label: z.string().optional(),
  end: clockTime,
  projectId: id.optional(),
  start: z.iso.date(),
  time: clockTime,
  days: weekdays.optional(),
  priority: z.enum(priorities).optional(),
  doing: z.array(z.iso.date()).optional(),
  steps: z
    .array(z.object({ label: id, done: z.array(z.iso.date()) }))
    .optional(),
  completed: z.array(z.iso.date()),
});
export type Task = z.infer<typeof taskSchema>;
export const themes = ["Classic", "Lagoon", "Dusk", "Daylight"] as const;
export const startPages = [
  "Home",
  "Games",
  "Music",
  "Projects",
  "Tasks",
] as const;
const game = base.extend({
  collection: z.string().optional(),
  wishlist: z.boolean().optional(),
  pauseMusic: z.boolean().optional(),
  limit: z.number().nonnegative().optional(),
  goal: z.number().nonnegative().optional(),
  banner: imageData.optional(),
  status: z.enum(backlog).optional(),
  focus: z.boolean().optional(),
  schedule: playSchedule.optional(),
  planMinutes: z.number().int().min(1).max(1440).optional(),
  source: id.optional(),
  hidden: z.boolean().optional(),
  target: id,
  kind: z.enum(["exe", "lnk", "uri", "app"]),
  platform: z.enum(platforms),
  args: z.string(),
  cover: z
    .string()
    .refine(
      (s) =>
        !s ||
        web(s) ||
        /^data:image\/(jpeg|png|gif|webp);base64,[a-zA-Z0-9+/=]+$/.test(s),
    ),
  favorite: z.boolean(),
  lastPlayed: z.number().nonnegative(),
  playCount: z.number().int().nonnegative(),
});
export const projectSchema = base.extend({
  url,
  opened: z.number().optional(),
  playlist: id.optional(),
  deadline: z.iso.date().optional(),
  port: z.number().int().min(1).max(65535).optional(),
  links: z.array(z.object({ name: id, url })).optional(),
  milestones: z.array(z.object({ name: id, done: z.boolean() })).optional(),
  notes: z.string().optional(),
  checks: z
    .array(
      z.object({ at: z.number(), online: z.boolean(), latency: z.number() }),
    )
    .optional(),
  logo: game.shape.cover.optional(),
  repo: url.or(z.literal("")),
  category: z.enum(categories),
  description: z.string(),
  watchDeploy: z.boolean().optional(),
  deployment: z.string().optional(),
  sourceId: z.string().optional(),
});
const track = z.object({
  album: z.string().max(160).optional(),
  video: z.string().regex(/^(?:[\w-]{11}|local:[a-f0-9-]{36})$/),
  title: id,
  artist: z.string(),
});
const playlist = z.object({
  cover: imageData.optional(),
  id,
  name: id,
  list: z
    .string()
    .regex(/^[\w-]+$/)
    .optional(),
  folder: z.string().optional(),
  resumeIndex: z.number().int().nonnegative().optional(),
  tracks: z.array(track),
});
const unique = <T extends { id: string }>(items: T[]) =>
  new Set(items.map((t) => t.id)).size === items.length;
export const ambientStyles = [
  "Pure",
  "Minimal",
  "Music",
  "Productivity",
  "Cinematic",
] as const;
export const ambientDelays = [30, 60, 120, 300, 600, 900] as const;
export const returnAnimations = [
  "Fade",
  "Slide up",
  "Zoom",
  "Edges",
  "Cascade",
  "Wipe",
  "Bounce",
  "None",
] as const;
const ambientSchema = z.object({
  enabled: z.boolean().default(false),
  seconds: z.literal(ambientDelays).default(120),
  style: z.enum(ambientStyles).default("Minimal"),
  returnAnimation: z.enum(returnAnimations).default("Fade"),
  brightness: z.number().int().min(20).max(100).default(100),
  rotate: z.boolean().default(true),
  clock: z.boolean().optional(),
  music: z.boolean().optional(),
  weather: z.boolean().optional(),
});
export const ambientDefaults = ambientSchema.parse({});
export type AmbientPreferences = z.infer<typeof ambientSchema>;

export function appKind(target: string) {
  if (!target || /[\x00-\x1f\x7f-\x9f]/.test(target)) return;
  if (/^[a-z]:[\\/][^:"<>|?*]+$/i.test(target)) {
    if (/\.exe$/i.test(target)) return "exe";
    if (/\.lnk$/i.test(target)) return "lnk";
  } else if (
    !/["/,:\\]/.test(target) &&
    new TextEncoder().encode(target).length <= 256
  ) {
    return "app";
  }
}
export const quickApp = z
  .object({
    name: z.string().trim().min(1),
    target: z.string().trim().min(1),
    kind: z.enum(["app", "exe", "lnk"]),
  })
  .refine((item) => appKind(item.target) === item.kind);
export type QuickApp = z.infer<typeof quickApp>;

const habit = z.object({
  id,
  name: id,
  dates: z.array(z.iso.date()),
  groupId: id.optional(),
});
export const habitGroup = z
  .object({
    id,
    name: z.string().trim().min(1).max(40),
    from: clockTime,
    until: clockTime,
    dates: z.array(z.iso.date()).optional(),
  })
  .refine(
    ({ from, until }) =>
      (!from && !until) || (!!from && !!until && from !== until),
  );
export type Habit = z.infer<typeof habit>;
export type HabitGroup = z.infer<typeof habitGroup>;

export const schema = z
  .object({
    version: z.literal(1),
    quickApps: z
      .array(quickApp)
      .refine((apps) => new Set(apps.map(launchKey)).size === apps.length)
      .default([]),
    games: z.array(game).refine(unique),
    projects: z.array(projectSchema).refine(unique),
    tasks: z.array(taskSchema).refine(unique).default([]),
    playLog: z
      .array(
        z.object({
          game: id,
          name: id,
          session: id,
          day: z.iso.date(),
          seconds: z.number().nonnegative(),
          at: z.number(),
        }),
      )
      .optional(),
    listening: z.array(z.object({ track, at: z.number() })).optional(),
    habits: z.array(habit).optional(),
    habitGroups: z.array(habitGroup).refine(unique).optional(),
    journal: z.string().optional(),
    archive: z.array(taskSchema).optional(),
    templates: z.array(taskSchema).optional(),
    sessions: z
      .array(
        z.object({
          day: z.iso.date(),
          title: z.string(),
          task: z.string(),
          projectId: id.optional(),
          seconds: z.number().nonnegative(),
        }),
      )
      .optional(),
    inbox: z
      .array(
        z.object({
          id,
          at: z.number(),
          message: id,
          again: z.number().optional(),
          read: z.boolean().optional(),
        }),
      )
      .optional(),
    localTracks: z.array(track).optional(),
    listenSeconds: z.record(z.string(), z.number()).optional(),
    recentSearches: z.array(id).max(12).optional(),
    savedSearches: z.array(id).optional(),
    favoriteArtists: z.array(id).optional(),
    liked: z.array(track),
    playlists: z.array(playlist).refine(unique),
    queue: z.array(track),
    index: z.number().int().nonnegative(),
    prefs: z.object({
      name: z.string(),
      skin: z.enum(["Classic", "Vinyl", "Poster", "Cassette"]).optional(),
      equalizer: z
        .enum(["Flat", "Warm", "Voice", "Bright", "Deep", "Custom"])
        .optional(),
      bands: z.array(z.number().min(-9).max(9)).length(5).optional(),
      setupPending: z.boolean().optional(),
      checkUpdates: z.boolean().optional(),
      downloadUpdates: z.boolean().optional(),
      backupDays: z
        .union([z.literal(0), z.literal(1), z.literal(7)])
        .optional(),
      weeklyGoal: z.number().int().min(1).max(999).optional(),
      playLimit: z.number().int().min(0).max(1440).optional(),
      dynamicTheme: z.enum(["Time", "Music"]).optional(),
      dailyFocus: z.number().optional(),
      dailyPlay: z.number().optional(),
      dailyMusic: z.number().optional(),
      focusLength: z.number().int().min(1).max(180).optional(),
      focusList: id.optional(),
      quiet: z.boolean().optional(),
      autoGaming: z.boolean().optional(),
      hideBrief: z.boolean().optional(),
      compactNav: z.boolean().optional(),
      reduceMotion: z.boolean().optional(),
      keys: z.record(z.string(), z.string()).optional(),
      light: z.boolean(),
      theme: z.enum(themes).optional(),
      wallpaper: imageData.optional(),
      ambient: ambientSchema.optional(),
      slides: z.array(imageData).max(12).optional(),
      slideMinutes: z.number().min(1).max(60).optional(),
      video: z.boolean().optional(),
      autoColor: z.boolean().optional(),
      avatar: imageData.optional(),
      greeting: z.string().optional(),
      scale: z.number().min(80).max(120).optional(),
      glass: z.number().min(0).max(45).optional(),
      sidebar: z.array(z.enum(startPages)).optional(),
      layouts: z.record(z.string(), layout).optional(),
      mode: z.enum(modes).optional(),
      automatic: z.boolean().optional(),
      routines: z
        .array(
          z.object({
            mode: z.enum(modes),
            days: weekdays,
            from: clockTime.unwrap(),
            until: clockTime.unwrap(),
          }),
        )
        .optional(),
      location: z
        .object({
          name: id,
          lat: z.number().min(-90).max(90),
          lon: z.number().min(-180).max(180),
        })
        .optional(),
      alerts: z.boolean().optional(),
      hotkeys: z.boolean().optional(),
      intensity: z.number().int().min(5).max(55).default(30),
      blur: z.number().int().min(0).max(24).default(3),
      accent: z.enum(["Violet", "Sky", "Mint", "Rose", "Amber"]),
      tray: z.boolean(),
      startInTray: z.boolean().default(false),
      startPage: z.enum(startPages).default("Home"),
      gameTray: z.boolean(),
      listView: z.boolean(),
      volume: z.number().min(0).max(100),
      muted: z.boolean(),
      account: z.string(),
      shuffle: z.boolean(),
      repeat: z.enum(["off", "track", "queue"]),
    }),
  })
  .refine((d) => d.index < Math.max(1, d.queue.length));
export type Data = z.infer<typeof schema>;
export type Game = z.infer<typeof game>;
export type Project = z.infer<typeof projectSchema>;
export type Track = z.infer<typeof track>;
export type Playlist = z.infer<typeof playlist>;
export const defaults: Data = {
  version: 1,
  quickApps: [],
  games: [],
  projects: [],
  tasks: [],
  liked: [],
  playlists: [],
  queue: [],
  index: 0,
  prefs: {
    name: "",
    setupPending: true,
    skin: "Vinyl",
    light: false,
    intensity: 30,
    blur: 3,
    accent: "Violet",
    tray: false,
    startInTray: false,
    startPage: "Home",
    gameTray: false,
    listView: false,
    volume: 60,
    muted: false,
    account: "",
    shuffle: false,
    repeat: "off",
  },
};
export const detectedGame = game
  .pick({ name: true, kind: true, target: true, platform: true })
  .extend({ source: id, art: z.string(), icon: z.string().optional() });
export type DetectedGame = z.infer<typeof detectedGame>;

export function launchKey(item: { target: string; kind: string }) {
  const target = item.target.trim().replaceAll("\\", "/").toLowerCase();
  return (
    item.kind +
    ":" +
    target.replace(/^steam:\/\/run\//, "steam://rungameid/").replace(/\/$/, "")
  );
}

// Manual games can share a launch target with an installed game but have no discovery ID.
export function installedArtwork(found: DetectedGame[]) {
  const byGame = new Map<string, string>();
  for (const game of found) {
    byGame.set(game.source, game.art);
    if (game.art) byGame.set("target:" + launchKey(game), game.art);
    if (game.icon) {
      byGame.set("icon:" + game.source, game.icon);
      byGame.set("icon:target:" + launchKey(game), game.icon);
    }
  }
  return byGame;
}

export function gameArt(
  game: Game,
  installed: Map<string, string> | null,
  icon = false,
) {
  const key = game.source ?? "target:" + launchKey(game);
  return installed?.get(icon ? "icon:" + key : key) || "";
}

// Keep manual entries authoritative and retain history even if a drive is unplugged.
export function reconcileGames(saved: Game[], detected: DetectedGame[]) {
  const sources = new Map(detected.map((item) => [item.source, item]));
  const existing = new Set(saved.map((g) => g.source));
  const games = saved.map((g) => {
    const match = g.source && sources.get(g.source);
    return match && g.target !== match.target
      ? { ...g, target: match.target, kind: match.kind }
      : g;
  });
  const keys = new Set(games.map(launchKey));
  for (const item of detected) {
    if (existing.has(item.source) || keys.has(launchKey(item))) continue;
    games.push({
      id: crypto.randomUUID(),
      source: item.source,
      kind: item.kind,
      target: item.target,
      platform: item.platform,
      name: item.name,
      cover: "",
      args: "",
      favorite: false,
      pinned: false,
      lastPlayed: 0,
      playCount: 0,
    });
    keys.add(launchKey(item));
    existing.add(item.source);
  }
  return games;
}
export function visibleGames(
  saved: Game[],
  installed: Map<string, string> | null,
) {
  const manual = new Set(saved.filter((g) => !g.source).map(launchKey));
  return saved.filter(
    (g) =>
      !g.hidden &&
      (!g.source ||
        (!manual.has(launchKey(g)) && (!installed || installed.has(g.source)))),
  );
}

export function scanSummary(
  saved: Game[],
  found: DetectedGame[],
  previous: Map<string, string> | null,
) {
  const known = new Set(saved.map((g) => g.source));
  const targets = new Set(saved.map(launchKey));
  const detected = new Set(found.map((g) => g.source));
  const added = found.filter(
    (g) => !known.has(g.source) && !targets.has(launchKey(g)),
  ).length;
  const returned = previous
    ? found.filter((g) => known.has(g.source) && !previous.has(g.source)).length
    : 0;
  const missing = saved.filter(
    (g) => g.source && !g.hidden && !detected.has(g.source),
  ).length;
  return { count: detected.size, added, returned, missing };
}

export function parseYoutube(input: string) {
  const raw = input.trim();
  if (/^[\w-]{11}$/.test(raw)) return { video: raw };
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
  } catch {
    return null;
  }
  if (!/^(?:(?:www|m|music)\.)?youtube\.com$|^youtu\.be$/i.test(u.hostname))
    return null;
  const list = u.searchParams.get("list");
  if (list && /^[\w-]+$/.test(list)) return { list };
  const [, path, param] = u.pathname.split("/");
  const video =
    u.hostname === "youtu.be"
      ? path
      : ["embed", "shorts", "live"].includes(path)
        ? param
        : u.searchParams.get("v");
  return video && /^[\w-]{11}$/.test(video) ? { video } : null;
}
export function moveQueue(
  data: Pick<Data, "queue" | "index">,
  from: number,
  to: number,
) {
  const positions = data.queue.map((_, i) => i);
  const [item] = positions.splice(from, 1);
  positions.splice(to, 0, item);
  return {
    queue: positions.map((i) => data.queue[i]),
    index: positions.indexOf(data.index),
  };
}
export function mergeProjects(
  current: Project[],
  incoming: Pick<Project, "name" | "url" | "deployment" | "sourceId">[],
) {
  const projects = current.slice();
  for (const item of incoming) {
    if (!web(item.url)) continue;
    const i = projects.findIndex(
      (p) =>
        (p.sourceId && p.sourceId === item.sourceId) ||
        new URL(p.url).href === new URL(item.url).href,
    );
    if (i < 0)
      projects.push({
        ...item,
        id: crypto.randomUUID(),
        pinned: false,
        repo: "",
        category: "Production",
        description: "",
      });
    else
      projects[i] = {
        ...projects[i],
        deployment: item.deployment,
        sourceId: item.sourceId,
      };
  }
  return projects;
}
