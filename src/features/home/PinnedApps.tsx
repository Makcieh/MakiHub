import { useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pin } from "lucide-react";
import { Icon } from "../../components/ui";
import { launchApp } from "../../lib/desktop";
import { launchKey, type QuickApp } from "../../lib/model";
import { modal, notify, useHub } from "../../stores/hub";
import { AppIcon } from "../apps/AppIcon";
import "./pinnedApps.css";

export function PinnedApps() {
  const pins = useHub((s) => s.data.quickApps);
  return pins.length ? (
    <Shortcuts key={launchKey(pins[0])} pins={pins} />
  ) : null;
}

function Shortcuts({ pins }: { pins: QuickApp[] }) {
  const slots = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(1);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  useLayoutEffect(() => {
    const row = slots.current!;
    const measure = () => {
      const step = row.querySelector("button")!.offsetWidth;
      if (step) setCapacity(Math.max(1, Math.floor(row.clientWidth / step)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);
  // Reserve two icon widths for the arrows only when more than one page is needed.
  const perPage = pins.length > capacity ? Math.max(1, capacity - 2) : capacity;
  const pages = Math.ceil(pins.length / perPage);
  const current = Math.min(page, pages - 1);
  const start = current * perPage;
  async function open(app: QuickApp) {
    if (busy) return;
    setBusy(true);
    try {
      await launchApp(app);
    } catch (e) {
      notify("Could not open " + app.name + ". " + String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="home-pins" aria-label="Pinned apps">
      <button
        className="pin-label row"
        aria-label="Manage pinned apps"
        aria-haspopup="dialog"
        title="Manage pinned apps (Ctrl+7)"
        onClick={() => modal({ kind: "apps" })}
      >
        <Pin size={14} /> Pinned
      </button>
      <div className="pin-slots" ref={slots}>
        {pages > 1 && (
          <Icon
            label="Previous pinned apps"
            icon={ChevronLeft}
            onClick={() => setPage((current + pages - 1) % pages)}
          />
        )}
        {pins.slice(start, start + perPage).map((app) => (
          <button
            key={launchKey(app)}
            className="home-app"
            title={app.name}
            aria-label={"Open " + app.name}
            disabled={busy}
            onClick={() => open(app)}
          >
            <AppIcon app={app} />
          </button>
        ))}
        {pages > 1 && (
          <Icon
            label="Next pinned apps"
            icon={ChevronRight}
            onClick={() => setPage((current + 1) % pages)}
          />
        )}
      </div>
    </section>
  );
}
