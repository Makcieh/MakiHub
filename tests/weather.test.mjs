import test from "node:test";
import assert from "node:assert/strict";
import { searchCities } from "../src/lib/weather.ts";

const city = {
  name: "Santa Rosa",
  admin1: "Calabarzon",
  admin2: "Province of Laguna",
  country: "Philippines",
  country_code: "PH",
  latitude: 14.31,
  longitude: 121.11,
};
const place = {
  name: "Santa Rosa, Laguna, Calabarzon, Philippines",
  lat: 14.31,
  lon: 121.11,
};
function search(query) {
  return searchCities(query, new AbortController().signal);
}
function service(t, rows) {
  const queries = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const params = new URL(url).searchParams;
    const name = params.get("name");
    queries.push(name);
    return Response.json({
      results: rows[name]?.slice(0, Number(params.get("count"))),
    });
  });
  return queries;
}
test("province and country find a matching city beyond the first five results", async (t) => {
  const others = Array.from({ length: 8 }, (_, i) => ({
    ...city,
    latitude: i,
    admin2: "Nueva Ecija",
  }));
  const queries = service(t, { "Santa Rosa": [...others, city, city] });
  assert.deepEqual(await search("  Santa  Rosa ,  laguna, PH "), [place]);
  assert.deepEqual(queries, ["Santa Rosa"]);
  assert.deepEqual(await search("Santa Rosa, Cavite"), []);
});
test("handles local abbreviations, city titles and omitted commas", async (t) => {
  service(t, { "Santa Rosa": [city] });
  for (const input of [
    "Sta. Rosa, Laguna",
    "City of Santa Rosa",
    "Santa Rosa City",
    "Santa Rosa Laguna",
  ]) {
    assert.deepEqual(await search(input), [place], input);
  }
});
test("preserves proper city names and native region abbreviations", async (t) => {
  const queries = service(t, {
    "Quezon City": [{ ...city, name: "Quezon City" }],
    "Portland, OR": [
      { name: "Portland", admin1: "Oregon", latitude: 45.5, longitude: -122.7 },
    ],
  });
  assert.match((await search("Quezon City"))[0].name, /^Quezon City,/);
  assert.equal((await search("Portland, OR"))[0].name, "Portland, Oregon");
  assert.deepEqual(queries, ["Quezon City", "Portland", "Portland, OR"]);
});
test("distinguishes throttling from no matches and stops retrying", async (t) => {
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 429 }),
  );
  await assert.rejects(search("Santa Rosa City, Laguna"), /Too many/);
  assert.equal(mock.mock.callCount(), 1);
});
test("out-of-range coordinates cannot be saved from search", async (t) => {
  service(t, { "Santa Rosa": [{ ...city, latitude: 91 }] });
  await assert.rejects(search("Santa Rosa"), { name: "ZodError" });
});
