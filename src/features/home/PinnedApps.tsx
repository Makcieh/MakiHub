import { useState } from "react";
import { launchApp } from "../../lib/desktop";
import { launchKey, type QuickApp } from "../../lib/model";
import { modal, notify, useHub } from "../../stores/hub";
import { AppIcon } from "../apps/AppIcon";
import { PinRow } from "./PinRow";

export function PinnedApps() {
  const pins = useHub((s) => s.data.quickApps);
  const [busy, setBusy] = useState(false);
  if (!pins.length) return null;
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
    <PinRow kind="apps" key={launchKey(pins[0])} pins={pins}>
      {(app) => (
        <button
          key={launchKey(app)}
          className="home-app"
          title={app.name}
          aria-label={"Open " + app.name}
          aria-description="Right-click to manage pinned apps"
          disabled={busy}
          onClick={() => open(app)}
          onContextMenu={(event) => {
            event.preventDefault();
            modal({ kind: "apps" });
          }}
        >
          <AppIcon app={app} />
        </button>
      )}
    </PinRow>
  );
}
