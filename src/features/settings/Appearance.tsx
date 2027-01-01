import { useRef, useState } from "react";
import { Check, ImagePlus, Palette, RotateCcw, Trash2 } from "lucide-react";
import { Field, Icon } from "../../components/ui";
import { accents, defaults, themes } from "../../lib/model";
import { prefs, useHub } from "../../stores/hub";
import { AmbientSettings } from "../ambient/AmbientSettings";
import "./appearance.css";

const colors = {
  Classic: "Violet",
  Lagoon: "Mint",
  Dusk: "Rose",
  Daylight: "Sky",
} as const;
export async function readWallpaper(
  file: File,
  maxWidth = 1920,
  maxHeight = 1200,
) {
  if (
    file.size > 25 * 1024 * 1024 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error("Choose a JPG, PNG or WebP image up to 25 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(
      1,
      maxWidth / bitmap.width,
      maxHeight / bitmap.height,
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Unable to prepare this image.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const image = canvas.toDataURL("image/webp", 0.85);
    if (image.length > 7000000 || !image.startsWith("data:image/"))
      throw Error("Choose a smaller image.");
    return image;
  } finally {
    bitmap.close();
  }
}

function WallpaperSlider({
  label,
  field,
  max,
}: {
  label: string;
  field: "intensity" | "blur";
  max: number;
}) {
  const value = useHub((s) => s.data.prefs[field]);
  const [preview, set] = useState<number | null>(null);
  const brightness = field === "intensity";
  const current = preview ?? value;
  // Preview during a drag without writing the wallpaper back to disk on each pixel.
  function finish() {
    if (preview === null) return;
    prefs({ [field]: preview });
    set(null);
  }
  return (
    <label className="row wallpaper-slider">
      {label}
      <input
        type="range"
        aria-label={label}
        min={brightness ? 5 : 0}
        max={max}
        value={current}
        style={{
          background:
            "linear-gradient(to right,var(--accent) " +
            (current / max) * 100 +
            "%,var(--track) 0)",
        }}
        onChange={(e) => {
          const n = e.currentTarget.valueAsNumber;
          set(n);
          const img = document.querySelector<HTMLElement>(".app > .wallpaper");
          if (img) {
            if (brightness) img.style.opacity = String(n / 100);
            else img.style.filter = "blur(" + n + "px)";
          }
        }}
        onPointerUp={finish}
        onBlur={finish}
        onKeyUp={finish}
        onPointerCancel={finish}
      />
      <small>
        {current}
        {brightness ? "%" : "px"}
      </small>
    </label>
  );
}
export function Appearance() {
  const p = useHub((s) => s.data.prefs);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const current = p.theme ?? (p.light ? "Daylight" : "Classic");
  async function choose(file: File) {
    fail("");
    setBusy(true);
    try {
      prefs({
        wallpaper: await readWallpaper(file),
        video: false,
        slides: undefined,
      });
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not open this image.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card settings-card appearance">
      <div className="row between">
        <h2>
          <Palette />
          Appearance
        </h2>
        <Icon
          label="Reset theme and accent"
          icon={RotateCcw}
          onClick={() =>
            prefs({
              theme: "Classic",
              light: false,
              accent: defaults.prefs.accent,
            })
          }
        />
      </div>
      <Field label="Display name">
        <input
          value={p.name}
          maxLength={32}
          onChange={(e) => prefs({ name: e.target.value })}
        />
      </Field>
      <div>
        <h3>Theme</h3>
        <ThemeChoices current={current} choose={prefs} />
      </div>
      <div className="row between">
        Accent color
        <div className="row">
          {(Object.keys(accents) as (keyof typeof accents)[]).map((accent) => (
            <button
              key={accent}
              className="swatch"
              title={accent}
              aria-label={accent}
              aria-pressed={accent === p.accent}
              style={{ background: accents[accent] }}
              onClick={() => prefs({ accent })}
            >
              {accent === p.accent && <Check size={17} />}
            </button>
          ))}
        </div>
      </div>
      <div className="wallpaper-settings">
        <div className="row between">
          <div>
            <h3>Background image</h3>
            <small>JPG, PNG or WebP · up to 25 MB</small>
          </div>
          <input
            ref={input}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void choose(file);
            }}
          />
          <div className="row">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              <ImagePlus />
              {busy ? "Loading…" : p.wallpaper ? "Change" : "Choose"}
            </button>
            {p.wallpaper && !p.video && !p.slides?.length && (
              <Icon
                label="Remove background image"
                disabled={busy}
                icon={Trash2}
                onClick={() => {
                  prefs({ wallpaper: undefined, slides: undefined });
                  fail("");
                }}
              />
            )}
          </div>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {(p.wallpaper || p.slides?.length || p.video) && (
          <>
            {p.wallpaper && !p.video && !p.slides?.length && (
              <img
                className="wallpaper-preview"
                src={p.wallpaper}
                alt="Selected background"
              />
            )}
            <WallpaperSlider label="Visibility" field="intensity" max={55} />
            <WallpaperSlider label="Blur" field="blur" max={24} />
          </>
        )}
      </div>
      <AmbientSettings />
    </section>
  );
}

export function ThemeChoices({
  current,
  choose,
}: {
  current: (typeof themes)[number];
  choose: (
    value: Pick<typeof defaults.prefs, "light" | "theme" | "accent">,
  ) => void;
}) {
  return (
    <div className="theme-choices">
      {themes.map((theme) => (
        <button
          type="button"
          key={theme}
          aria-pressed={current === theme}
          onClick={() =>
            choose({
              theme,
              light: theme === "Daylight",
              accent: colors[theme],
            })
          }
        >
          <span
            className="theme-preview"
            data-theme={theme}
            style={
              { "--sample": accents[colors[theme]] } as React.CSSProperties
            }
          >
            <i />
            <i />
            <i />
            {current === theme && <Check size={14} />}
          </span>
          {theme}
        </button>
      ))}
    </div>
  );
}
