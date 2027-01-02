import {
  Home,
  Music2,
  Gamepad2,
  PanelsTopLeft,
  CalendarCheck2,
  LayoutGrid,
  Settings,
  Minus,
  Square,
  X,
  PanelBottomClose,
} from "lucide-react";
import {
  data,
  go,
  modal,
  useHub,
  flush,
  type Page,
  notify,
} from "../stores/hub";
import { desktop, setHubVisible, win } from "../lib/desktop";
import { Icon } from "./ui";
import { BellButton } from "../features/home/Brief";
import { TimerStatus } from "../features/tasks/Tools";
import { PlayingStatus } from "../features/games/Playing";
const nav = [
  ["Home", Home, 1],
  ["Games", Gamepad2, 2],
  ["Music", Music2, 3],
  ["Projects", PanelsTopLeft, 4],
  ["Tasks", CalendarCheck2, 6],
] as const;
export function Sidebar({ page }: { page: Page }) {
  const order = useHub((s) => s.data.prefs.sidebar);
  const appsOpen = useHub((s) => s.modal?.kind === "apps");
  const items = order
    ? [...nav].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    : nav;
  return (
    <nav className="card rail">
      {items.map(([name, Glyph, shortcut]) => (
        <button
          key={name}
          aria-label={name}
          title={name + " (Ctrl+" + shortcut + ")"}
          className={page === name ? "active" : ""}
          aria-current={page === name ? "page" : undefined}
          onClick={() => go(name)}
        >
          <Glyph size={21} />
          {name}
        </button>
      ))}
      <button
        className={"rail-apps" + (appsOpen ? " active" : "")}
        title="Quick Apps (Ctrl+7)"
        aria-label="Quick Apps"
        aria-haspopup="dialog"
        aria-expanded={appsOpen}
        aria-keyshortcuts="Control+7"
        onClick={() => modal({ kind: "apps" })}
      >
        <LayoutGrid size={21} />
        Apps
      </button>
      <button
        aria-label="Settings"
        title="Settings (Ctrl+5)"
        className={page === "Settings" ? "active" : ""}
        aria-current={page === "Settings" ? "page" : undefined}
        onClick={() => go("Settings")}
      >
        <Settings size={21} />
        Settings
      </button>
    </nav>
  );
}
export function Titlebar() {
  return (
    <header className="titlebar row" data-tauri-drag-region>
      <span className="row brand" data-tauri-drag-region>
        <svg viewBox="0 0 32 32" width="25" height="25">
          <rect width="32" height="32" rx="9" fill="var(--accent)" />
          <path
            d="M7 22V10L16 19 25 10V22"
            stroke="#161225"
            strokeWidth="4"
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
        MakiHub
      </span>
      <TimerStatus />
      <BellButton />
      <PlayingStatus />
      {desktop && (
        <div className="row window-controls">
          <Icon
            label="Hide in tray"
            icon={PanelBottomClose}
            onClick={() => setHubVisible(false).catch(notify)}
          />
          <Icon
            label="Minimize"
            icon={Minus}
            onClick={() =>
              data().prefs.tray
                ? setHubVisible(false).catch(notify)
                : win().minimize()
            }
          />
          <Icon
            label="Maximize or restore"
            size={13}
            icon={Square}
            onClick={() => win().toggleMaximize()}
          />
          <Icon
            label="Close"
            icon={X}
            onClick={async () => {
              await flush();
              if (useHub.getState().error)
                return notify("Check the save error before exiting.");
              await win().close();
            }}
          />
        </div>
      )}
    </header>
  );
}
