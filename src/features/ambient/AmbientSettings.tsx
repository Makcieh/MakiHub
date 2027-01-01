import { useState } from "react";
import {
  Frame,
  Clock3,
  ListChecks,
  Disc3,
  Clapperboard,
  Scan,
  Play,
} from "lucide-react";
import { Switch } from "../../components/ui";
import { prefs, useHub } from "../../stores/hub";
import {
  ambientDefaults,
  ambientStyles,
  ambientDelays,
  type AmbientPreferences,
} from "../../lib/model";
import { ambientInfo, previewAmbient } from "./useAmbient";
import { AnimationPicker } from "./AnimationPicker";

const styles = {
  Pure: [Frame, "Just the wallpaper, with no text or controls."],
  Minimal: [
    Clock3,
    "Time and date in the center, with a small song title during playback.",
  ],
  Music: [Disc3, "Album art, track title and artist for the current song."],
  Productivity: [
    ListChecks,
    "Your next task and the countdown for an active focus session or break.",
  ],
  Cinematic: [
    Clapperboard,
    "A slow zoom across your wallpaper. Reduced motion keeps it still.",
  ],
} as const;

export function AmbientSettings() {
  const p = useHub((s) => s.data.prefs);
  const a = p.ambient ?? ambientDefaults;
  const info = ambientInfo(a);
  const [level, setLevel] = useState<number | null>(null);
  const brightness = level ?? a.brightness;
  function save(patch: Partial<AmbientPreferences>) {
    prefs({ ambient: { ...a, ...patch } });
  }
  function finish() {
    if (level === null) return;
    save({ brightness: level });
    setLevel(null);
  }
  const slides = !p.video && (p.slides?.length ?? 0) > 1;
  return (
    <section className="ambient-settings" aria-label="Ambient Mode settings">
      <div className="row between">
        <h2>
          <Scan />
          Ambient Mode
        </h2>
        <button type="button" className="secondary" onClick={previewAmbient}>
          <Play />
          Preview
        </button>
      </div>
      <small>
        Press <kbd>Ctrl + Shift + A</kbd> to show your wallpaper. Click anywhere
        or press a key to return.
      </small>
      <Switch
        label="Start automatically"
        value={a.enabled}
        onChange={(enabled) => save({ enabled })}
      />
      <label className="row between">
        Start after
        <select
          aria-label="Ambient idle delay"
          className="fit"
          value={a.seconds}
          onChange={(e) =>
            save({
              seconds: Number(e.target.value) as AmbientPreferences["seconds"],
            })
          }
        >
          {ambientDelays.map((n) => (
            <option key={n} value={n}>
              {n < 60
                ? n + " seconds"
                : n === 60
                  ? "1 minute"
                  : n / 60 + " minutes"}
            </option>
          ))}
        </select>
      </label>
      <div>
        <div className="ambient-styles" role="group" aria-label="Ambient style">
          {ambientStyles.map((name) => {
            const [Icon] = styles[name];
            return (
              <button
                key={name}
                type="button"
                aria-pressed={a.style === name}
                onClick={() => {
                  if (a.style !== name)
                    save({
                      style: name,
                      clock: undefined,
                      music: undefined,
                      weather: undefined,
                    });
                }}
              >
                <Icon size={19} />
                {name}
              </button>
            );
          })}
        </div>
        <small>{styles[a.style][1]}</small>
      </div>
      <AnimationPicker
        value={a.returnAnimation}
        wallpaper={p.slides?.[0] ?? p.wallpaper}
        save={(returnAnimation) => save({ returnAnimation })}
      />
      <label className="row wallpaper-slider">
        Brightness
        <input
          aria-label="Ambient brightness"
          type="range"
          min={20}
          max={100}
          step={5}
          value={brightness}
          style={{
            background: `linear-gradient(to right, var(--accent) ${(brightness - 20) * 1.25}%, var(--track) 0)`,
          }}
          onChange={(e) => setLevel(e.currentTarget.valueAsNumber)}
          onPointerUp={finish}
          onBlur={finish}
          onKeyUp={finish}
          onPointerCancel={finish}
        />
        <small>{brightness}%</small>
      </label>
      {a.style !== "Pure" && (
        <div className="ambient-options">
          <Switch
            label="Clock and date"
            value={info.clock}
            onChange={(clock) => save({ clock })}
          />
          <Switch
            label="Music details"
            value={info.music}
            onChange={(music) => save({ music })}
          />
          <Switch
            label="Weather"
            value={info.weather}
            onChange={(weather) => save({ weather })}
          />
          {info.weather && !p.location && (
            <small>
              Choose a city under Personalization to display local weather.
            </small>
          )}
        </div>
      )}
      {slides ? (
        <>
          <Switch
            label="Rotate slideshow photos"
            value={a.rotate}
            onChange={(rotate) => save({ rotate })}
          />
          {a.rotate && (
            <small>
              Uses your slideshow interval of {p.slideMinutes ?? 5} min.
            </small>
          )}
        </>
      ) : (
        <button
          className="selection-link"
          type="button"
          onClick={() =>
            document
              .getElementById("moving-backgrounds")
              ?.scrollIntoView({ block: "center" })
          }
        >
          Set up a slideshow or video
        </button>
      )}
    </section>
  );
}
