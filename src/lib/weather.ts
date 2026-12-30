import { z } from "zod";
import type { Data } from "./model.ts";

export type Place = NonNullable<Data["prefs"]["location"]>;

const city = z.object({
  name: z.string().trim().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  admin1: z.string().optional(),
  admin2: z.string().optional(),
  admin3: z.string().optional(),
  admin4: z.string().optional(),
  country: z.string().optional(),
  country_code: z.string().optional(),
});

function key(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/^(province|city|municipality) of /, "")
    .replace(/^(sta|sto)\.?\s/, (_, s) => (s === "sta" ? "santa " : "santo "))
    .replace(/\.$/, "");
}

export class CitySearchError extends Error {}

async function lookup(name: string, signal: AbortSignal) {
  const params = new URLSearchParams({ name, count: "100", language: "en" });
  const res = await fetch(
    "https://geocoding-api.open-meteo.com/v1/search?" + params,
    { signal },
  );
  if (res.status === 429)
    throw new CitySearchError("Too many city searches. Try again in a minute.");
  if (!res.ok)
    throw new CitySearchError("City search is unavailable. Try again later.");
  const body = z
    .object({ results: z.array(city).default([]) })
    .parse(await res.json());
  return body.results;
}

function choices(rows: z.infer<typeof city>[], areas: string[], query: string) {
  const matches = new Map<string, Place>();
  for (const row of rows) {
    const { name, admin1, admin2, admin3, admin4, country, country_code } = row;
    const regions = [admin1, admin2, admin3, admin4, country, country_code].map(
      (s) => key(s ?? ""),
    );
    if (!areas.every((area) => regions.includes(key(area)))) continue;
    const province = admin2?.replace(/^Province of /i, "");
    // Distinguish a Philippine city from villages with the same name.
    const title =
      country_code === "PH" &&
      admin3?.toLowerCase() === "city of " + name.toLowerCase() &&
      !/ city$/i.test(name)
        ? name + " City"
        : name;
    const parts = [title, province, admin1, country];
    const label = [...new Set(parts.filter(Boolean))].join(", ");
    const id = row.latitude + "," + row.longitude;
    if (!matches.has(id))
      matches.set(id, { name: label, lat: row.latitude, lon: row.longitude });
  }
  const results = [...matches.values()];
  if (/^city of | city$/i.test(query)) {
    const target = key(query).replace(/ city$/, "") + " city";
    const exact = results.filter(
      (place) => key(place.name.split(",")[0]) === target,
    );
    if (exact.length) return exact;
  }
  return results;
}

export async function searchCities(
  input: string,
  signal: AbortSignal,
): Promise<Place[]> {
  const [name, ...areas] = input
    .trim()
    .replace(/\s+/g, " ")
    .split(/\s*,\s*/)
    .filter(Boolean);
  if (!name || name.length < 2) return [];

  // Open-Meteo only understands country and first-level region qualifiers.
  // Retrieve the city alone so provinces and municipalities can match locally.
  const plain = name
    .replace(/^(city|municipality) of /i, "")
    .replace(/ city$/i, "")
    .replace(/^sta\.? /i, "Santa ")
    .replace(/^sto\.? /i, "Santo ");
  for (const term of new Set([name, plain])) {
    if (term.length < 2) continue;
    const results = choices(await lookup(term, signal), areas, name);
    if (results.length) return results;
  }
  // Keep provider-specific abbreviations like "Portland, OR" working.
  if (areas.length === 1)
    return choices(await lookup(name + ", " + areas[0], signal), [], name);
  if (!areas.length) {
    // Also handle a missing comma, e.g. "San Fernando Pampanga".
    const words = plain.split(" ");
    for (let n = 1; n <= 2 && n < words.length; n++) {
      const term = words
        .slice(0, -n)
        .join(" ")
        .replace(/ city$/i, "");
      if (term.length < 2) break;
      const results = choices(
        await lookup(term, signal),
        [words.slice(-n).join(" ")],
        term,
      );
      if (results.length) return results;
    }
  }
  return [];
}
