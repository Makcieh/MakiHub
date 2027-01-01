import { useEffect, useState } from "react";
import { z } from "zod";
import { asDate } from "../../lib/plan";
import type { Place } from "../../lib/weather";

const values = z.array(z.number().nullable()).max(7);
const forecast = z.object({
  current: z.object({ temperature_2m: z.number(), weather_code: z.number() }),
  daily: z
    .object({
      time: z.array(z.iso.date()).max(7),
      precipitation_probability_max: values,
      temperature_2m_max: values,
      temperature_2m_min: values,
    })
    .optional(),
});
const cache = z.object({ key: z.string(), at: z.number(), report: forecast });
type Record = z.infer<typeof cache>;
function read(key: string) {
  try {
    const saved = cache.parse(
      JSON.parse(localStorage.getItem("weather-week") ?? "null"),
    );
    if (
      saved.key === key &&
      Date.now() - saved.at < 86400000 &&
      saved.at <= Date.now()
    )
      return saved;
  } catch {
    /* Cache is optional. */
  }
}
function condition(code: number) {
  return code === 0
    ? "Clear"
    : code < 4
      ? "Cloudy"
      : code < 50
        ? "Fog"
        : code >= 95
          ? "Thunderstorms"
          : (code >= 71 && code <= 77) || code === 85 || code === 86
            ? "Snow"
            : "Rain";
}
export function Forecast({
  place,
  compact = false,
}: {
  place: Place;
  compact?: boolean;
}) {
  const key = place.lat + "," + place.lon;
  const [saved, set] = useState<Record | undefined>(() => read(key)),
    [offline, fail] = useState(false);
  useEffect(() => {
    let live = true;
    async function refresh() {
      try {
        const params = new URLSearchParams({
          latitude: String(place.lat),
          longitude: String(place.lon),
          current: "temperature_2m,weather_code",
          daily:
            "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
          forecast_days: "7",
          timezone: "auto",
        });
        const response = await fetch(
          "https://api.open-meteo.com/v1/forecast?" + params,
          { signal: AbortSignal.timeout(12000) },
        );
        if (!response.ok) throw Error();
        const row = {
          key,
          at: Date.now(),
          report: forecast.parse(await response.json()),
        };
        if (!live) return;
        set(row);
        fail(false);
        try {
          localStorage.setItem("weather-week", JSON.stringify(row));
        } catch {
          /* Storage can be full. */
        }
      } catch {
        if (live) {
          fail(true);
          set(read(key));
        }
      }
    }
    const existing = read(key);
    if (!existing || Date.now() - existing.at > 300000) void refresh();
    else fail(!navigator.onLine);
    const timer = setInterval(refresh, 1800000);
    window.addEventListener("online", refresh);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("online", refresh);
    };
  }, [key, place.lat, place.lon]);
  if (!saved && compact) return null;
  if (!saved)
    return <span>{offline ? "Weather unavailable" : "Loading weather…"}</span>;
  const { current, daily } = saved.report;
  const temp = (n: number | null) => (n == null ? "–" : Math.round(n) + "°");
  if (compact)
    return (
      <div className="ambient-weather">
        <span>
          {temp(current.temperature_2m)}C · {condition(current.weather_code)}
        </span>
        <span>
          {place.name}
          {offline && " · Offline"}
        </span>
      </div>
    );
  return (
    <>
      <span>
        {temp(current.temperature_2m)}C · {condition(current.weather_code)}
      </span>
      <small>
        {offline ? "Offline · Saved " : "Updated "}
        {offline && new Date(saved.at).toLocaleDateString() + " "}
        {new Date(saved.at).toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        })}
      </small>
      {daily && (
        <details className="forecast">
          <summary>7-day forecast</summary>
          {daily.time.map((d, i) => (
            <div key={d} className="row between">
              <small>
                {asDate(d).toLocaleDateString(undefined, {
                  weekday: "short",
                  day: "numeric",
                })}
              </small>
              <span>
                {temp(daily.temperature_2m_min[i])} /{" "}
                {temp(daily.temperature_2m_max[i])}
              </span>
              <small>
                {daily.precipitation_probability_max[i] == null
                  ? "—"
                  : daily.precipitation_probability_max[i] + "% rain"}
              </small>
            </div>
          ))}
        </details>
      )}
    </>
  );
}
