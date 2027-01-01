import { useEffect, useRef, useState } from "react";
import { FolderPlus, Pin, PinOff, RefreshCw, Search, X } from "lucide-react";
import { Dialog, Icon } from "../../components/ui";
import { launchApp, native } from "../../lib/desktop";
import { AppIcon } from "./AppIcon";
import { appKind, launchKey, quickApp, type QuickApp } from "../../lib/model";
import { data, modal, update, useHub } from "../../stores/hub";
import "./apps.css";

type StartApp = { Name: string; AppID: string };
let cached: QuickApp[] | undefined;
let pending: Promise<QuickApp[]> | undefined;

function installedApps() {
  return (pending ??= native<StartApp[]>("scan_windows_apps")
    .then((items) => {
      const found = new Map<string, QuickApp>();
      for (const { Name, AppID } of items) {
        const item = quickApp.safeParse({
          name: Name,
          target: AppID,
          kind: appKind(AppID.trim()),
        });
        if (item.success) found.set(launchKey(item.data), item.data);
      }
      return (cached = Array.from(found.values()));
    })
    .finally(() => {
      pending = undefined;
    }));
}

export default function QuickApps() {
  const pinned = useHub((s) => s.data.quickApps);
  const [apps, list] = useState(cached);
  const [loading, load] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [query, search] = useState("");
  const [selected, select] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  async function refresh() {
    load(true);
    fail("");
    try {
      list(await installedApps());
    } catch (e) {
      fail(String(e));
    } finally {
      load(false);
    }
  }
  useEffect(() => {
    input.current?.focus();
    if (!cached) void refresh();
  }, []);

  const text = query.toLowerCase().trim();
  const matches = (a: QuickApp) => a.name.toLowerCase().includes(text);
  const keys = new Set(pinned.map(launchKey));
  const pins = pinned.filter(matches);
  const others = (apps ?? []).filter(
    (a) => !keys.has(launchKey(a)) && matches(a),
  );
  const matchesInOrder = [...pins, ...others];
  const current = text && (matchesInOrder[selected] ?? matchesInOrder[0]);
  useEffect(() => {
    if (current)
      document
        .querySelector(".quick-apps [data-first]")
        ?.scrollIntoView({ block: "nearest" });
  }, [current]);
  function change(value: string) {
    search(value);
    select(0);
    results.current?.scrollTo(0, 0);
    grid.current?.scrollTo(0, 0);
  }
  function pin(app: QuickApp) {
    const current = data().quickApps;
    if (current.some((a) => launchKey(a) === launchKey(app))) {
      fail(app.name + " is already pinned.");
      return;
    }
    fail("");
    select(0);
    update({ quickApps: [app, ...current] });
    grid.current?.scrollTo(0, 0);
  }
  function unpin(app: QuickApp) {
    fail("");
    select(0);
    update({
      quickApps: data().quickApps.filter(
        (a) => launchKey(a) !== launchKey(app),
      ),
    });
  }
  async function browse() {
    setBusy(true);
    fail("");
    try {
      const target = await native<string | null>("pick_launch_file");
      if (!target) return;
      const kind = appKind(target);
      const name = target.split(/[\\/]/).pop()!.slice(0, -4).trim();
      if (!name || (kind !== "lnk" && kind !== "exe"))
        return fail("Choose a local .exe or .lnk file.");
      change("");
      pin({ target, kind, name });
    } catch (e) {
      fail(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function open(app: QuickApp) {
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      await launchApp(app);
      if (useHub.getState().modal?.kind === "apps") modal(null);
    } catch (e) {
      fail("Could not open " + app.name + ". " + String(e));
    } finally {
      setBusy(false);
    }
  }

  function tile(app: QuickApp, pinMode: boolean) {
    const action = pinMode ? "Unpin " : "Pin ";
    return (
      <div className="app-entry" key={launchKey(app)}>
        <button
          className="app-launch"
          title={app.name + "\n" + app.target}
          aria-label={"Open " + app.name}
          data-first={app === current || undefined}
          disabled={busy}
          onClick={() => open(app)}
        >
          <AppIcon app={app} />
          <span className="truncate">{app.name}</span>
        </button>
        <Icon
          className="app-pin"
          label={action + app.name}
          size={15}
          icon={pinMode ? PinOff : Pin}
          onClick={() => (pinMode ? unpin(app) : pin(app))}
        />
      </div>
    );
  }
  return (
    <Dialog title="Quick Apps" className="quick-apps">
      <div className="row app-tools">
        <div className="search-box row">
          <Search size={16} />
          <input
            ref={input}
            value={query}
            placeholder="Search apps"
            aria-label="Search apps"
            onChange={(e) => change(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (!current || e.nativeEvent.isComposing) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const count = matchesInOrder.length;
                select(
                  (selected + (e.key === "ArrowDown" ? 1 : -1) + count) % count,
                );
              }
              if (e.key === "Enter" && !e.repeat) {
                e.preventDefault();
                void open(current);
              }
            }}
          />
          {query && (
            <Icon
              label="Clear search"
              icon={X}
              size={14}
              onClick={() => {
                change("");
                input.current?.focus();
              }}
            />
          )}
        </div>
        <button
          className="secondary"
          onClick={browse}
          disabled={busy}
          title="Pin an executable (.exe) or shortcut (.lnk)"
        >
          <FolderPlus size={16} />
          Browse
        </button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {pins.length > 0 && (
        <section aria-label="Pinned apps">
          <div className="app-group">
            <Pin size={14} />
            Pinned
          </div>
          <div className="app-pins" ref={grid}>
            {pins.map((app) => tile(app, true))}
          </div>
        </section>
      )}
      <section className="app-catalog" aria-label="Installed apps">
        <div className="app-group">
          {text ? "Results" : "Installed apps"}
          {apps && <small>{others.length}</small>}
          <Icon
            icon={RefreshCw}
            label="Refresh apps"
            size={15}
            disabled={loading}
            onClick={refresh}
          />
        </div>
        <div className="app-results" ref={results}>
          {others.map((app) => tile(app, false))}
          {!others.length && (
            <p role="status">
              {loading
                ? "Reading the Windows Start menu…"
                : text
                  ? pins.length
                    ? "All matches are pinned."
                    : "No matching apps."
                  : apps?.length
                    ? "All apps are pinned."
                    : "Browse for an .exe or .lnk file to pin an app."}
            </p>
          )}
        </div>
      </section>
    </Dialog>
  );
}
