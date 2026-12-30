import { useState } from "react";
import {
  FolderOpen,
  ScanLine,
  ImagePlus,
  Gamepad2,
  RotateCcw,
  ChevronDown,
  Trash2,
  Box,
} from "lucide-react";
import { useGameArtwork } from "./useGameArtwork";
import {
  Actions,
  Dialog,
  Field,
  Icon,
  Switch,
  SearchBox,
} from "../../components/ui";
import { native } from "../../lib/desktop";
import { backlog, type Game, platforms, web } from "../../lib/model";
import { data, modal, notify, remove, update } from "../../stores/hub";
export const blankGame = (): Game => ({
  id: crypto.randomUUID(),
  name: "",
  target: "",
  args: "",
  cover: "",
  kind: "exe",
  favorite: false,
  pinned: true,
  platform: "Local",
  playCount: 0,
  lastPlayed: 0,
});
type App = { Name: string; AppID: string };
const types = {
  exe: "Executable (.exe)",
  lnk: "Shortcut (.lnk)",
  uri: "Game URI",
  app: "Windows / Xbox app",
};
const hints = {
  exe: "C:\\Games\\game.exe",
  lnk: "C:\\Games\\shortcut.lnk",
  uri: "steam://rungameid/…",
  app: "PackageFamilyName!App",
};
export function GameDialog({ item }: { item?: Game }) {
  const [g, set] = useState(item ?? blankGame);
  const preview = useGameArtwork(
    {
      ...g,
      cover: web(g.cover) || g.cover.startsWith("data:image/") ? g.cover : "",
      source: g.target === item?.target ? g.source : undefined,
    },
    "preview",
  );
  const patch = (part: Partial<Game>) => set((old) => ({ ...old, ...part }));
  const [apps, setApps] = useState<App[]>();
  const [busy, loading] = useState(false);
  const [query, search] = useState("");
  const [error, fail] = useState("");
  async function scan(q = "") {
    loading(true);
    fail("");
    search(q);
    try {
      setApps(await native<App[]>("scan_windows_apps"));
    } catch (e) {
      fail(String(e));
    } finally {
      loading(false);
    }
  }
  async function browse() {
    try {
      const path = await native<string | null>("pick_launch_file");
      if (path)
        patch({
          target: path,
          kind: path.toLowerCase().endsWith(".lnk") ? "lnk" : "exe",
          name: g.name || path.split("\\").pop()!.slice(0, -4),
        });
    } catch (e) {
      fail(String(e));
    }
  }
  function save(game: Game) {
    if (!game.target.trim() || !game.name.trim())
      return fail("Enter a name and launch target.");
    if (game.cover && !web(game.cover) && !game.cover.startsWith("data:image/"))
      return fail("Choose a local image or enter an HTTP or HTTPS cover URL.");
    const next = {
      ...game,
      source:
        game.target.trim() === item?.target && game.kind === item.kind
          ? game.source
          : undefined,
      collection: game.collection?.trim() || undefined,
      name: game.name.trim(),
      target: game.target.trim(),
      args: game.kind === "exe" ? game.args : "",
    };
    update({
      games: item
        ? data().games.map((old) => (old.id === item.id ? next : old))
        : [next, ...data().games],
    });
    modal(null);
    notify(item ? "Game updated" : next.name + " added");
  }
  if (apps)
    return (
      <Dialog title="Installed Windows / Xbox apps">
        <SearchBox
          value={query}
          set={search}
          placeholder="Search installed apps"
        />
        <div className="picker">
          {apps
            .filter((a) => a.Name.toLowerCase().includes(query.toLowerCase()))
            .map((a) => (
              <button
                key={a.AppID}
                onClick={() =>
                  save({
                    ...g,
                    name: a.Name,
                    target: a.AppID,
                    kind: /^[A-Z]:.*\.exe$/i.test(a.AppID)
                      ? "exe"
                      : a.AppID.includes("://")
                        ? "uri"
                        : "app",
                    platform: /minecraft/i.test(a.Name)
                      ? "Minecraft"
                      : a.AppID.startsWith("googleplaygames:")
                        ? "Google Play"
                        : a.AppID.includes("!")
                          ? "Xbox"
                          : "Local",
                  })
                }
              >
                <b>{a.Name}</b>
                <small>{a.AppID}</small>
              </button>
            ))}
          <p className="only:block hidden">No matching apps found.</p>
        </div>
        <button className="secondary" onClick={() => setApps(undefined)}>
          Back
        </button>
      </Dialog>
    );
  return (
    <Dialog title={item ? "Edit game" : "Add game"} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(g);
        }}
      >
        <button
          className="secondary"
          type="button"
          disabled={busy}
          onClick={() => scan()}
        >
          <ScanLine />
          {busy ? "Scanning…" : "Scan Installed Windows / Xbox Apps"}
        </button>
        <details>
          <summary className="row">
            <Box size={16} /> Minecraft presets <ChevronDown size={16} />
          </summary>
          <div className="picker">
            <button type="button" onClick={() => scan("Minecraft")}>
              Minecraft Launcher (Official Microsoft Account)
            </button>
            <button
              type="button"
              onClick={() =>
                patch({
                  name: "Minecraft Bedrock",
                  kind: "uri",
                  target: "minecraft://",
                  platform: "Minecraft",
                })
              }
            >
              Minecraft Bedrock · minecraft://
            </button>
            <button
              type="button"
              onClick={() =>
                patch({
                  name: "Minecraft Java",
                  kind: "exe",
                  target: "",
                  args: '--launch "InstanceName"',
                  platform: "Minecraft",
                })
              }
            >
              Minecraft Java Direct · Prism / Modrinth
            </button>
          </div>
        </details>
        <div className="grid grid-cols-[1.5fr_1fr] gap-3">
          <Field label="Game name">
            <input
              autoFocus
              required
              value={g.name}
              onChange={(e) => patch({ name: e.target.value })}
              placeholder="Game title"
            />
          </Field>
          <Field label="Platform">
            <select
              value={g.platform}
              onChange={(e) =>
                patch({ platform: e.target.value as Game["platform"] })
              }
            >
              {platforms.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Launch type">
          <select
            value={g.kind}
            onChange={(e) =>
              patch({ kind: e.target.value as Game["kind"], target: "" })
            }
          >
            {Object.entries(types).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label={g.kind === "app" ? "AppUserModelId" : "Launch target"}>
          <span className="row">
            <input
              required
              value={g.target}
              onChange={(e) => {
                const target = e.target.value.replace(/^"(.+)"$/, "$1");
                const suffix = /\.(exe|lnk)$/i.exec(target)?.[1].toLowerCase();
                patch({
                  target,
                  ...((g.kind === "exe" || g.kind === "lnk") &&
                  (suffix === "exe" || suffix === "lnk")
                    ? { kind: suffix }
                    : {}),
                });
              }}
              placeholder={hints[g.kind]}
            />
            {["exe", "lnk"].includes(g.kind) && (
              <Icon
                className="secondary"
                icon={FolderOpen}
                label="Browse"
                onClick={browse}
              />
            )}
          </span>
        </Field>
        {g.kind === "exe" && (
          <Field label="Launch arguments (optional)">
            <input
              value={g.args}
              placeholder={'--launch "InstanceName"'}
              onChange={(e) => patch({ args: e.target.value })}
            />
          </Field>
        )}
        <div className="row cover-editor">
          <span
            className={preview.icon ? "plan-thumb file-icon" : "plan-thumb"}
            title={
              preview.loading
                ? "Loading icon…"
                : g.cover
                  ? "Cover preview"
                  : "Automatic artwork"
            }
          >
            {preview.src ? (
              <img
                alt="Game artwork preview"
                src={preview.src}
                onError={preview.onError}
              />
            ) : (
              <Gamepad2 size={23} />
            )}
          </span>
          <Field label="Cover art (optional)">
            <span className="row">
              <input
                value={
                  g.cover.startsWith("data:") ? "Local image selected" : g.cover
                }
                onFocus={(e) => e.target.select()}
                onChange={(e) => patch({ cover: e.target.value })}
                placeholder={
                  g.kind === "uri"
                    ? "Automatic artwork or image URL"
                    : "Windows icon or image URL"
                }
              />
              <Icon
                className="secondary"
                label="Choose image"
                icon={ImagePlus}
                onClick={async () => {
                  try {
                    const cover = await native<string | null>("pick_cover");
                    if (cover) patch({ cover });
                  } catch (e) {
                    fail(String(e));
                  }
                }}
              />
              {g.cover && (
                <Icon
                  className="secondary"
                  label="Use automatic artwork"
                  icon={RotateCcw}
                  onClick={() => patch({ cover: "" })}
                />
              )}
            </span>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-6">
          <Switch
            label="Pin to Home"
            value={g.pinned}
            onChange={(pinned) => patch({ pinned })}
          />
          <Switch
            label="Favorite"
            value={g.favorite}
            onChange={(favorite) => patch({ favorite })}
          />
        </div>
        {error && <p className="error">{error}</p>}
        <div className="task-fields">
          <Field label="Collection">
            <input
              list="game-collections"
              value={g.collection ?? ""}
              placeholder="e.g. Co-op"
              onChange={(e) => patch({ collection: e.target.value })}
            />
            <datalist id="game-collections">
              {[
                ...new Set(
                  data()
                    .games.map((v) => v.collection)
                    .filter(Boolean),
                ),
              ].map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Backlog">
            <select
              value={g.status ?? ""}
              onChange={(e) =>
                patch({
                  status: (e.target.value || undefined) as Game["status"],
                })
              }
            >
              <option value="">No stage</option>
              {backlog.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </Field>
        </div>
        <Actions label={item ? "Save changes" : "Add game"}>
          {item && (
            <Icon
              className="danger mr-auto"
              label={item.source ? "Hide game" : "Remove game"}
              icon={Trash2}
              onClick={() => remove("games", item)}
            />
          )}
        </Actions>
      </form>
    </Dialog>
  );
}
