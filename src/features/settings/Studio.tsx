import { thumbnail } from "../../stores/player";
import { useEffect, useState, useRef } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Monitor,
  MapPin,
  Video,
  PanelsTopLeft,
  UserRound,
  Trash2,
} from "lucide-react";
import { Field, Icon, Switch } from "../../components/ui";
import { prefs, notify, useHub, modal, visit } from "../../stores/hub";
import { startPages } from "../../lib/model";
import { CitySearchError, searchCities, type Place } from "../../lib/weather";
import { readWallpaper } from "./Appearance";

function videoFile(input?: File | null) {
  return new Promise<Blob | undefined>((resolve, reject) => {
    const db = indexedDB.open("MakiHubMedia", 1);
    db.onupgradeneeded = () => db.result.createObjectStore("files");
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const handle = db.result;
      const tx = handle.transaction(
        "files",
        input === undefined ? "readonly" : "readwrite",
      );
      const files = tx.objectStore("files");
      const request =
        input === undefined
          ? files.get("wallpaper")
          : input === null
            ? files.delete("wallpaper")
            : files.put(input, "wallpaper");
      tx.oncomplete = () => {
        handle.close();
        resolve(input === undefined ? request.result : undefined);
      };
      tx.onabort = () => {
        handle.close();
        reject(tx.error);
      };
    };
  });
}
function tint(img: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 24;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(img, 0, 0, 24, 24);
  const colors = ctx.getImageData(0, 0, 24, 24).data;
  let r = 0,
    g = 0,
    b = 0,
    w = 0;
  for (let i = 0; i < colors.length; i += 4) {
    const a = colors[i],
      y = colors[i + 1],
      z = colors[i + 2],
      weight = Math.max(a, y, z) - Math.min(a, y, z);
    r += a * weight;
    g += y * weight;
    b += z * weight;
    w += weight;
  }
  if (!w) return;
  const lo = Math.min(r, g, b),
    diff = Math.max(r, g, b) - lo;
  if (diff < w * 4) return;
  return (
    "rgb(" +
    [r, g, b].map((c) => Math.round(140 + ((c - lo) * 110) / diff)).join(",") +
    ")"
  );
}
export function Backdrop({
  tone,
  ambient,
  hidden,
}: {
  tone?: number;
  ambient: boolean;
  hidden: boolean;
}) {
  const song = useHub((s) => s.data.queue[s.data.index]);
  const p = useHub((s) => s.data.prefs);
  const [index, advance] = useState(0),
    [url, setUrl] = useState("");
  const art = useRef<HTMLImageElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (hidden) el.pause();
    else void el.play().catch(() => {});
  }, [hidden, url]);
  const [revision, reload] = useState(0);
  useEffect(() => {
    const refresh = () => reload((n) => n + 1);
    window.addEventListener("wallpaper-video", refresh);
    return () => window.removeEventListener("wallpaper-video", refresh);
  }, []);
  useEffect(() => {
    if (!p.video || tone !== undefined) return;
    let live = true,
      path = "";
    videoFile()
      .then((blob) => {
        if (!live) return;
        if (!blob) throw Error("Choose the video again on this PC.");
        path = URL.createObjectURL(blob);
        setUrl(path);
      })
      .catch((e) => {
        if (live) {
          notify(e);
          prefs({ video: false });
        }
      });
    return () => {
      live = false;
      if (path) URL.revokeObjectURL(path);
      setUrl("");
    };
  }, [p.video, revision, tone]);
  const rotate = ambient ? p.ambient?.rotate !== false : !p.dynamicTheme;
  useEffect(() => {
    if (!p.slides?.length || p.video || !rotate || hidden) return;
    const id = setInterval(
      () => advance((i) => i + 1),
      (p.slideMinutes ?? 5) * 60000,
    );
    return () => clearInterval(id);
  }, [p.slides, p.slideMinutes, p.video, rotate, hidden]);
  const src =
    tone !== undefined && p.dynamicTheme === "Music" && song
      ? thumbnail(song)
      : p.slides?.length
        ? p.slides[(tone ?? index) % p.slides.length]
        : tone !== undefined
          ? undefined
          : p.wallpaper;
  useEffect(() => {
    const img = art.current,
      app = img?.parentElement;
    if (!img || !app || !p.autoColor || tone !== undefined) return;
    const change = () => {
      const c = tint(img);
      if (c) app.style.setProperty("--art-accent", c);
    };
    if (img.complete && img.naturalWidth) change();
    img.addEventListener("load", change);
    return () => {
      img.removeEventListener("load", change);
      app.style.removeProperty("--art-accent");
    };
  }, [src, p.autoColor, p.video, url, tone]);
  const style = {
    opacity: p.intensity / 100,
    filter: "blur(" + p.blur + "px)",
  };
  if (p.video && url)
    return (
      <video
        ref={video}
        className="wallpaper"
        style={style}
        loop
        playsInline
        muted
        src={url}
        onError={() => {
          notify("This video could not play. Try an MP4 or WebM file.");
          prefs({ video: false });
        }}
      />
    );
  return src ? (
    <img ref={art} className="wallpaper" style={style} src={src} alt="" />
  ) : null;
}
function Upload({
  label,
  accept = "image/png,image/jpeg,image/webp",
  multiple = false,
  save,
}: {
  label: string;
  accept?: string;
  multiple?: boolean;
  save: (f: File[]) => Promise<void>;
}) {
  const ref = useRef<HTMLInputElement>(null),
    [busy, wait] = useState(false);
  return (
    <>
      <input
        ref={ref}
        hidden
        multiple={multiple}
        type="file"
        accept={accept}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (!files.length) return;
          wait(true);
          save(files)
            .catch(notify)
            .finally(() => wait(false));
        }}
      />
      <button
        className="secondary"
        disabled={busy}
        onClick={() => ref.current?.click()}
      >
        {accept.startsWith("video") ? <Video /> : <ImagePlus />}
        {busy ? "Loading…" : label}
      </button>
    </>
  );
}
function Location() {
  const place = useHub((s) => s.data.prefs.location);
  const [query, set] = useState(""),
    [found, show] = useState<Place[]>([]),
    [manual, setManual] = useState(false),
    [msg, say] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function resetSearch() {
    request.current?.abort();
    request.current = null;
    show([]);
    say("");
  }
  function choose(location: Place) {
    prefs({ location });
    resetSearch();
    set("");
    setManual(false);
  }
  async function search() {
    if (query.trim().length < 2) return;
    resetSearch();
    const current = new AbortController();
    request.current = current;
    say("Searching…");
    try {
      const places = await searchCities(
        query,
        AbortSignal.any([current.signal, AbortSignal.timeout(15000)]),
      );
      if (current.signal.aborted) return;
      show(places);
      say(
        places.length
          ? ""
          : "No matches. Try the city alone or add a comma before the province.",
      );
    } catch (error) {
      if (current.signal.aborted) return;
      say(
        error instanceof CitySearchError
          ? error.message
          : "Couldn’t reach city search. Check your connection and retry.",
      );
    } finally {
      if (request.current === current) request.current = null;
    }
  }
  return (
    <div className="studio-group">
      <h3>Local weather</h3>
      {place && (
        <div className="row between">
          <small>{place.name}</small>
          <Icon
            icon={Trash2}
            label="Clear city"
            onClick={() => {
              prefs({ location: undefined });
              localStorage.removeItem("weather-week");
            }}
          />
        </div>
      )}
      <form
        className={manual ? undefined : "row inline-form"}
        onSubmit={(e) => {
          e.preventDefault();
          if (!manual) return void search();
          const fields = new FormData(e.currentTarget);
          choose({
            name: query.trim(),
            lat: Number(fields.get("lat")),
            lon: Number(fields.get("lon")),
          });
        }}
      >
        <input
          value={query}
          placeholder={manual ? "City label" : "City or city, province"}
          aria-label="Weather city"
          maxLength={120}
          onChange={(e) => {
            resetSearch();
            set(e.target.value);
          }}
        />
        {manual && (
          <>
            <small>
              Use your city center’s coordinates in decimal degrees.
            </small>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Latitude">
                <input
                  type="number"
                  name="lat"
                  required
                  step="any"
                  min="-90"
                  max="90"
                  placeholder="14.60"
                />
              </Field>
              <Field label="Longitude">
                <input
                  type="number"
                  name="lon"
                  required
                  step="any"
                  min="-180"
                  max="180"
                  placeholder="120.98"
                />
              </Field>
            </div>
          </>
        )}
        <button
          className="secondary"
          disabled={
            query.trim().length < (manual ? 1 : 2) || msg === "Searching…"
          }
        >
          <MapPin />
          {manual ? "Save city" : "Search"}
        </button>
      </form>
      {(msg || !!found.length) && (
        <small role="status">{msg || "Choose a location to save"}</small>
      )}
      {!!found.length && (
        <div className="city-results">
          {found.map((v) => (
            <button
              key={v.lat + "," + v.lon}
              className="selection-link text-left"
              onClick={() => choose(v)}
            >
              {v.name}
            </button>
          ))}
        </div>
      )}
      <button
        className="selection-link self-start"
        onClick={() => {
          resetSearch();
          setManual(!manual);
        }}
      >
        {manual ? "Search by city" : "Enter coordinates instead"}
      </button>
      <small>
        Searches and the chosen city's coordinates go to{" "}
        <button className="on" onClick={() => visit("https://open-meteo.com/")}>
          Open-Meteo
        </button>
        .
      </small>
    </div>
  );
}
export function Studio() {
  const p = useHub((s) => s.data.prefs);
  const order = [...new Set([...(p.sidebar ?? []), ...startPages])];
  function swap(a: number, b: number) {
    [order[a], order[b]] = [order[b], order[a]];
    prefs({ sidebar: order });
  }
  return (
    <>
      <section className="card settings-card">
        <h2>
          <UserRound />
          Personalization
        </h2>
        <div className="row">
          {p.avatar && <img className="avatar" alt="" src={p.avatar} />}
          <Upload
            label="Profile picture"
            save={async ([f]) =>
              prefs({ avatar: await readWallpaper(f, 220, 220) })
            }
          />
          {p.avatar && (
            <Icon
              label="Remove photo"
              icon={Trash2}
              onClick={() => prefs({ avatar: undefined })}
            />
          )}
        </div>
        <Field label="Custom greeting">
          <input
            value={p.greeting ?? ""}
            placeholder="Automatic by time of day"
            maxLength={48}
            onChange={(e) => prefs({ greeting: e.target.value })}
          />
        </Field>
        <div className="row between">
          Interface size
          <select
            className="fit"
            aria-label="Interface size"
            value={p.scale ?? 100}
            onChange={(e) => prefs({ scale: +e.target.value })}
          >
            {[80, 90, 100, 110, 120].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
        </div>
        <div className="row between">
          Glass transparency
          <select
            className="fit"
            aria-label="Glass transparency"
            value={p.glass ?? 8}
            onChange={(e) => prefs({ glass: +e.target.value })}
          >
            {[0, 8, 15, 25, 35, 45].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
        </div>
        <Switch
          label="Match accent to wallpaper photos"
          value={!!p.autoColor}
          onChange={(autoColor) => prefs({ autoColor })}
        />
        <label className="row between">
          Dynamic theme
          <select
            className="fit"
            value={p.dynamicTheme ?? ""}
            onChange={(e) =>
              prefs({
                dynamicTheme: (e.target.value ||
                  undefined) as typeof p.dynamicTheme,
              })
            }
          >
            <option value="">Off</option>
            <option value="Time">Time of day</option>
            <option value="Music">Now playing</option>
          </select>
        </label>
        {p.dynamicTheme && (
          <small>
            {p.dynamicTheme === "Music"
              ? "Use the current cover and a track-specific palette during playback."
              : "Change palette at 6 AM, noon, 6 PM and 9 PM. Add slideshow photos in night, morning, afternoon and evening order."}
          </small>
        )}
        <div className="studio-group" id="moving-backgrounds">
          <h3>Moving backgrounds</h3>
          <div className="row flex-wrap">
            <Upload
              label="Slideshow"
              multiple
              save={async (files) => {
                if (files.length < 2 || files.length > 12)
                  throw Error("Select 2 to 12 photos.");
                const slides = [];
                for (const f of files)
                  slides.push(await readWallpaper(f, 1600, 1000));
                prefs({ slides, video: false });
              }}
            />
            <Upload
              label="Video"
              accept="video/mp4,video/webm"
              save={async ([file]) => {
                if (
                  !["video/mp4", "video/webm"].includes(file.type) ||
                  file.size > 200 * 1024 * 1024
                )
                  throw Error("Choose an MP4 or WebM up to 200 MB.");
                await videoFile(file);
                if (p.video) window.dispatchEvent(new Event("wallpaper-video"));
                prefs({ video: true });
              }}
            />
          </div>
          {p.slides?.length && !p.video ? (
            <label className="row between">
              {p.slides.length} photos
              <select
                className="fit"
                value={p.slideMinutes ?? 5}
                onChange={(e) => prefs({ slideMinutes: +e.target.value })}
              >
                {[1, 5, 10, 30, 60].map((n) => (
                  <option key={n} value={n}>
                    {n} min
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <small>
            Choose 2–12 photos or a muted MP4 or WebM. Video stays on this PC.
          </small>
          {(p.video || p.slides?.length) && (
            <button
              className="secondary"
              onClick={() => {
                prefs({ slides: undefined, video: false });
                videoFile(null).catch(notify);
              }}
            >
              Remove moving background
            </button>
          )}
        </div>
        <Location />
      </section>
      <section className="card settings-card">
        <h2>
          <PanelsTopLeft />
          Sidebar order
        </h2>
        <div>
          {order.map((name, i) => (
            <div key={name} className="row">
              <span className="flex-1">{name}</span>
              <Icon
                icon={ArrowUp}
                label={"Move " + name + " up"}
                disabled={!i}
                onClick={() => swap(i, i - 1)}
              />
              <Icon
                icon={ArrowDown}
                label={"Move " + name + " down"}
                disabled={i === order.length - 1}
                onClick={() => swap(i, i + 1)}
              />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
export function Automation() {
  const p = useHub((s) => s.data.prefs);
  return (
    <section className="card settings-card">
      <h2>
        <Monitor />
        Desktop controls
      </h2>
      <Switch
        label="Windows reminders"
        value={!!p.alerts}
        onChange={(alerts) => prefs({ alerts })}
      />
      <p>
        Tasks, game schedules and the focus timer can notify you while MakiHub
        runs.
      </p>
      <Switch
        label="Global music keys"
        value={!!p.hotkeys}
        onChange={(hotkeys) => prefs({ hotkeys })}
      />
      <p>
        Ctrl + Alt + Space plays or pauses. Use Ctrl + Alt + Left or Right for
        the previous or next song.
      </p>
      <button className="secondary" onClick={() => modal({ kind: "modes" })}>
        Schedule smart modes
      </button>
    </section>
  );
}
