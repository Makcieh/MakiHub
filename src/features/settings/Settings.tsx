import { useState, useEffect } from "react";
import {
  Download,
  Upload,
  Cloud,
  RefreshCw,
  HardDrive,
  PanelTop,
  Power,
} from "lucide-react";
import { Field, Switch, Heading } from "../../components/ui";
import {
  schema,
  mergeProjects,
  startPages,
  type Project,
} from "../../lib/model";
import { Studio, Automation } from "./Studio";
import { Appearance } from "./Appearance";
import { Preferences } from "./Preferences";
import { importGroups } from "../../lib/habits";
import { About } from "./Welcome";
import {
  flush,
  saveLibrary,
  scanGames,
  data,
  modal,
  notify,
  prefs,
  useHub,
  update,
  check,
} from "../../stores/hub";
import { desktop, native } from "../../lib/desktop";
import { stop } from "../../stores/player";
async function backup() {
  try {
    if (
      await native<boolean>("export_backup", {
        data: JSON.stringify(data(), null, 2),
      })
    )
      notify("Backup exported");
  } catch (e) {
    notify(e);
  }
}
async function restore(stamp?: number) {
  try {
    const text = stamp
      ? await native<string>("recovery", { stamp })
      : await native<string | null>("import_backup");
    if (text === null) return;
    const result = schema.safeParse(JSON.parse(text));
    if (!result.success)
      return notify("Invalid MakiHub backup. No changes made.");
    const d = result.data;
    d.habitGroups = importGroups(d.habits, d.habitGroups);
    modal({
      kind: "confirm",
      title: "Restore this backup?",
      text:
        "Replace your library and settings with " +
        d.games.length +
        " games, " +
        d.projects.length +
        " projects, " +
        d.tasks.length +
        " tasks and " +
        d.playlists.length +
        " playlists? Only import trusted backups. They contain launch commands and URLs that will be checked for availability.",
      label: "Restore",
      action: () => {
        stop();
        saveLibrary(d);
        check();
        void scanGames();
        notify("Backup restored");
      },
    });
  } catch (e) {
    notify(e);
  }
}
type Result = {
  projects: Pick<Project, "name" | "url" | "deployment" | "sourceId">[];
  warnings: string[];
};
function CloudSettings() {
  const account = useHub((s) => s.data.prefs.account);
  const [token, enter] = useState(""),
    [saved, mark] = useState(false),
    [busy, loading] = useState(false),
    [message, report] = useState("");
  useEffect(() => {
    if (desktop) native<boolean>("has_token").then(mark, notify);
  }, []);
  async function store(value: string) {
    await native("set_token", { token: value });
    mark(!!value);
    enter("");
  }
  async function sync() {
    loading(true);
    report("");
    try {
      if (token.trim()) await store(token.trim());
      const res = await native<Result>("fetch_cloudflare_projects", {
        account,
      });
      const merged = mergeProjects(data().projects, res.projects);
      update({ projects: merged });
      check();
      report(
        [res.projects.length + " projects synced.", ...res.warnings].join(" "),
      );
    } catch (e) {
      report(String(e));
    } finally {
      loading(false);
    }
  }
  return (
    <section className="card settings-card">
      <h2>
        <Cloud />
        Cloudflare sync
      </h2>
      <p>
        Optional. Use a token with read access to Pages and Workers Scripts.
      </p>
      <Field label="Account ID">
        <input
          value={account}
          onChange={(e) => prefs({ account: e.target.value.trim() })}
        />
      </Field>
      <Field label="API token">
        <input
          type="password"
          autoComplete="off"
          value={token}
          placeholder={saved ? "Saved on this PC" : "Read-only token"}
          onChange={(e) => enter(e.target.value)}
        />
      </Field>
      <div className="row">
        <button
          className="primary"
          onClick={sync}
          disabled={busy || !account || (!saved && !token.trim())}
        >
          <RefreshCw className={busy ? "spin" : ""} />
          {busy ? "Syncing…" : "Save & sync"}
        </button>
        {saved && (
          <button
            disabled={busy}
            className="secondary"
            onClick={() =>
              store("").then(() => report("Token removed"), notify)
            }
          >
            Forget token
          </button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
function StartupSettings() {
  const { startInTray, startPage } = useHub((s) => s.data.prefs);
  const [enabled, setEnabled] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  async function startup(value?: boolean) {
    setBusy(true);
    fail("");
    try {
      setEnabled(
        await native<boolean>("windows_startup", { enabled: value ?? null }),
      );
    } catch (e) {
      fail(String(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (desktop) void startup();
  }, []);
  return (
    <section className="card settings-card">
      <h2>
        <Power />
        Startup
      </h2>
      <Switch
        label="Launch when I sign in to Windows"
        value={enabled === true}
        disabled={busy || enabled === undefined}
        onChange={startup}
      />
      {!desktop && <p>Open the Windows app to change sign-in launch.</p>}
      {error && (
        <div className="row between">
          <p role="alert" className="error">
            {error}
          </p>
          <button className="secondary" onClick={() => startup()}>
            Retry
          </button>
        </div>
      )}
      <Switch
        label="Start minimized to the system tray"
        value={startInTray}
        onChange={(value) => prefs({ startInTray: value })}
      />
      {startInTray && (
        <p>Click the tray icon or open MakiHub again to show the window.</p>
      )}
      <Field label="Opening page">
        <select
          value={startPage}
          onChange={(e) =>
            prefs({ startPage: e.target.value as typeof startPage })
          }
        >
          {startPages.map((page) => (
            <option key={page}>{page}</option>
          ))}
        </select>
      </Field>
    </section>
  );
}
function Recovery() {
  const days = useHub((s) => s.data.prefs.backupDays ?? 0);
  const [dates, setDates] = useState<number[]>([]);
  useEffect(() => {
    let live = true;
    native<number[]>("backups", { days: 0 })
      .then((rows) => {
        if (live) setDates(rows);
      })
      .catch(notify);
    return () => {
      live = false;
    };
  }, [days]);
  return (
    <>
      <label className="row between">
        Automatic backups
        <select
          className="fit"
          value={days}
          onChange={async (e) => {
            const backupDays = Number(e.target.value) as 0 | 1 | 7;
            prefs({ backupDays });
            if (backupDays) {
              await flush();
              native<number[]>("backups", { days: backupDays })
                .then(setDates)
                .catch(notify);
            }
          }}
        >
          <option value={0}>Off</option>
          <option value={1}>Daily</option>
          <option value={7}>Weekly</option>
        </select>
      </label>
      <small>
        Keep the latest five library copies on this PC while MakiHub runs. Media
        files and credentials are excluded.
      </small>
      {dates.length > 0 && (
        <details>
          <summary>Recovery points · {dates.length}</summary>
          {dates.map((stamp) => (
            <button
              className="selection-link block mt-3"
              key={stamp}
              onClick={() => void restore(stamp)}
            >
              Restore · {new Date(stamp * 1000).toLocaleString()}
            </button>
          ))}
        </details>
      )}
    </>
  );
}
export function Settings() {
  const p = useHub((s) => s.data.prefs);
  return (
    <>
      <Heading title="Settings" />
      <div className="settings">
        <div className="stack">
          <Appearance />
          <Studio />
          <section className="card settings-card">
            <h2>
              <PanelTop />
              Window behavior
            </h2>
            <Switch
              label="Minimize to tray"
              value={p.tray}
              onChange={(tray) => prefs({ tray })}
            />
            <Switch
              label="Hide in tray when launching a game"
              value={p.gameTray}
              onChange={(gameTray) => prefs({ gameTray })}
            />
            <p>Click the tray icon to restore MakiHub. Right-click to quit.</p>
          </section>
        </div>
        <div className="stack">
          <StartupSettings />
          <Preferences />
          <About />
          <Automation />
          <CloudSettings />
          <section className="card settings-card">
            <h2>
              <HardDrive />
              Local backup
            </h2>
            {desktop && <Recovery />}
            <p>
              Includes tasks, wallpaper, library, covers, queue and preferences.
              Your encrypted token stays on this PC.
            </p>
            <div className="row flex-wrap">
              <button onClick={backup} className="secondary">
                <Download />
                Export backup
              </button>
              <button onClick={() => void restore()} className="secondary">
                <Upload />
                Import backup
              </button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
