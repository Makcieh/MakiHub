import { useEffect, useState } from "react";
import { create } from "zustand";
import {
  ArrowRight,
  Gamepad2,
  Headphones,
  LayoutGrid,
  PanelsTopLeft,
  Info,
  Target,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { Dialog, Field, Switch } from "../../components/ui";
import { defaults, type Mode } from "../../lib/model";
import { desktop, native } from "../../lib/desktop";
import {
  prefs,
  useHub,
  visit,
  notify,
  flush,
  data,
  modal,
} from "../../stores/hub";
import { checkRelease, releases, repository } from "../../lib/releases";
import { version } from "../../../package.json";
import { ThemeChoices } from "./Appearance";
import "./welcome.css";

const interests = [
  ["Default", "All", LayoutGrid],
  ["Work", "Projects", PanelsTopLeft],
  ["Gaming", "Games", Gamepad2],
  ["Chill", "Music", Headphones],
  ["Focus", "Tasks", Target],
] as const;

export function Welcome() {
  const [name, setName] = useState("");
  const [style, setStyle] = useState<
    Pick<typeof defaults.prefs, "theme" | "light" | "accent">
  >({ theme: "Classic", light: false, accent: "Violet" });
  const [mode, setMode] = useState<Mode>("Default");
  const [updates, setUpdates] = useState(false);
  const skip = () => prefs({ setupPending: false });
  return (
    <Dialog title="Welcome to MakiHub" wide onDismiss={skip}>
      <form
        className="welcome-form"
        onSubmit={(e) => {
          e.preventDefault();
          prefs({
            setupPending: false,
            name: name.trim(),
            ...style,
            mode,
            checkUpdates: updates,
          });
        }}
      >
        <p>
          Make Home yours. You can change everything later in Settings or on
          Home.
        </p>
        <Field label="Display name (optional)">
          <input
            value={name}
            maxLength={32}
            placeholder="What should we call you?"
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <div>
          <h3>Choose your theme</h3>
          <ThemeChoices current={style.theme ?? "Classic"} choose={setStyle} />
        </div>
        <fieldset>
          <legend>What do you want to see first?</legend>
          <div className="welcome-modes">
            {interests.map(([id, title, Icon]) => (
              <button
                type="button"
                key={id}
                aria-pressed={mode === id}
                onClick={() => setMode(id)}
              >
                <Icon size={19} />
                {title}
              </button>
            ))}
          </div>
        </fieldset>
        {desktop && (
          <Switch
            label="Check GitHub for updates at launch"
            value={updates}
            onChange={setUpdates}
          />
        )}
        <div className="row between">
          <button type="button" className="secondary" onClick={skip}>
            Use defaults
          </button>
          <button type="submit" className="primary">
            Open dashboard <ArrowRight size={16} />
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const useRelease = create(() => ({
  busy: false,
  message: "",
  target: "",
  ready: false,
}));
async function installer(target: string, install = false) {
  useRelease.setState({
    busy: true,
    message: install ? "Verifying installer…" : "Downloading and verifying…",
  });
  try {
    if (install) {
      await flush();
      if (useHub.getState().error) throw Error("Save changes before updating.");
    }
    await native("update_installer", { target, install });
    useRelease.setState({
      ready: true,
      message: "MakiHub v" + target + " is ready to install.",
    });
  } catch (e) {
    useRelease.setState({ ready: false, message: String(e) });
  } finally {
    useRelease.setState({ busy: false });
  }
}
async function check(automatic = false) {
  if (useRelease.getState().busy) return;
  useRelease.setState({ busy: true, message: "Checking GitHub…" });
  try {
    const message = await checkRelease(version);
    const target = /^MakiHub v([\d.]+) is available/.exec(message)?.[1] ?? "";
    const ready =
      !!target &&
      useRelease.getState().target === target &&
      useRelease.getState().ready;
    useRelease.setState({ message, target, ready });
    if (automatic && target) {
      if (!ready && data().prefs.downloadUpdates) await installer(target);
      notify(message + " Open Settings to update.");
    }
  } catch {
    useRelease.setState({
      message: "Couldn’t check GitHub. Try again later or open Releases.",
    });
  } finally {
    useRelease.setState({ busy: false });
  }
}
export function UpdateCheck() {
  const enabled = useHub((s) => s.data.prefs.checkUpdates);
  useEffect(() => {
    if (!desktop || !enabled) return;
    void check(true);
    const timer = window.setInterval(() => void check(true), 86400000);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return null;
}

export function About() {
  const enabled = useHub((s) => s.data.prefs.checkUpdates);
  const { busy, message, target, ready } = useRelease();
  const automatic = useHub((s) => s.data.prefs.downloadUpdates);
  return (
    <section className="card settings-card">
      <h2>
        <Info /> About MakiHub <small>v{version}</small>
      </h2>
      <p>
        Get stable releases from GitHub. Windows Setup opens only when you
        choose Install. Portable users can get the ZIP from Releases.
      </p>
      {desktop && (
        <Switch
          label="Check GitHub at launch and daily"
          value={!!enabled}
          onChange={(checkUpdates) => prefs({ checkUpdates })}
        />
      )}
      <div className="row flex-wrap">
        <button
          className="secondary"
          disabled={busy}
          onClick={() => void check()}
        >
          <RefreshCw size={15} />
          Check for updates
        </button>
        <button className="secondary" onClick={() => visit(releases)}>
          Releases <ExternalLink size={14} />
        </button>
      </div>
      {desktop && enabled && (
        <Switch
          label="Download verified updates automatically"
          value={!!automatic}
          onChange={(downloadUpdates) => prefs({ downloadUpdates })}
        />
      )}
      {message && <p role="status">{message}</p>}
      {desktop && target && (
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            ready
              ? modal({
                  kind: "confirm",
                  title: "Install MakiHub v" + target + "?",
                  text: "MakiHub will close and open Windows Setup. This installs the desktop app separately from any portable copy.",
                  label: "Install",
                  action: () => void installer(target, true),
                })
              : void installer(target)
          }
        >
          {ready ? "Install" : "Download"} v{target}
        </button>
      )}
      <div className="row flex-wrap support-links">
        <button onClick={() => visit(repository + "/blob/main/CHANGELOG.md")}>
          What’s new
        </button>
        <button
          onClick={() => visit(repository + "/issues/new?template=bug.yml")}
        >
          Report a bug
        </button>
        <button
          onClick={() => visit(repository + "/issues/new?template=idea.yml")}
        >
          Suggest a feature
        </button>
      </div>
    </section>
  );
}
