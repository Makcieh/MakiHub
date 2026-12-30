import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { defaults } from "../src/lib/model.ts";
import { localDay } from "../src/lib/plan.ts";

const server = await preview({
  preview: { host: "127.0.0.1", port: 0, open: false },
});
let browser;
try {
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({
    viewport: { width: 920, height: 660 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const day = localDay();
  const track = { title: "Demo", video: "abcdefghijk", artist: "Test artist" };
  const library = {
    ...defaults,
    prefs: {
      ...defaults.prefs,
      setupPending: false,
      location: { lat: 1, lon: 2, name: "Test city" },
    },
    games: [
      {
        id: "g",
        name: "Demo game",
        kind: "exe",
        target: "C:/demo.exe",
        platform: "Local",
        args: "",
        cover:
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        favorite: false,
        pinned: false,
        playCount: 0,
        lastPlayed: 0,
        schedule: { repeat: "once", date: day, time: "11:10" },
      },
    ],
    playLog: [
      {
        game: "g",
        name: "Earlier title",
        session: "one",
        day,
        seconds: 2400,
        at: Date.now(),
      },
      {
        game: "missing",
        name: "Removed game",
        session: "two",
        day,
        seconds: 540,
        at: Date.now() - 60000,
      },
    ],
    tasks: [
      {
        id: "t",
        title: "Demo event",
        start: day,
        time: "11:00",
        completed: [],
      },
    ],
    queue: [track, { ...track, video: "zyxwvutsrqp" }, track],
    index: 2,
    recentSearches: ["Test query"],
  };
  await page.addInitScript((lib) => {
    if (!localStorage.getItem("makihub"))
      localStorage.setItem("makihub", JSON.stringify(lib));
  }, library);
  let offline = false;
  await page.route("https://**/*", (route) => {
    if (
      offline ||
      !route.request().url().startsWith("https://api.open-meteo.com/")
    )
      return route.abort();
    return route.fulfill({
      json: {
        current: { temperature_2m: 21, weather_code: 0 },
        daily: {
          time: [day],
          temperature_2m_min: [19],
          temperature_2m_max: [25],
          precipitation_probability_max: [42],
        },
      },
    });
  });
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const nav = (name) => page.getByRole("navigation").getByText(name).click();
  const saved = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("makihub")));
  await page.goto(server.resolvedUrls.local[0]);
  const checkSummary = async (selector) => {
    const summary = page.locator(selector);
    await summary.waitFor();
    const { offsets, overflow } = await summary.evaluate((row) => {
      const box = row.getBoundingClientRect();
      const label = document.createRange();
      label.selectNodeContents(row.firstChild);
      const rects = [
        label.getBoundingClientRect(),
        ...Array.from(row.children, (el) => el.getBoundingClientRect()),
      ];
      return {
        offsets: rects.map((rect) =>
          Math.abs((rect.top + rect.bottom - box.top - box.bottom) / 2),
        ),
        overflow: row.scrollWidth - row.clientWidth,
      };
    });
    assert.ok(
      offsets.every((offset) => offset <= 1.5),
      selector + " vertical offsets " + offsets,
    );
    assert.ok(overflow <= 1, selector + " horizontal overflow " + overflow);
  };
  await page.locator(".forecast summary").waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await checkSummary(".week-brief summary");
  await checkSummary(".forecast summary");
  await page.locator(".week-brief summary").click();
  await page
    .locator(".week-brief")
    .getByText(/Overlap/)
    .waitFor();
  const goal = page.getByLabel("Weekly task goal");
  await goal.fill("8");
  await goal.press("Tab");
  await page.locator(".forecast summary").click();
  await page.getByText("42% rain").waitFor();
  await checkSummary(".week-brief summary");
  await checkSummary(".forecast summary");
  assert.equal((await saved()).prefs.weeklyGoal, 8);
  offline = true;
  await page.evaluate(() => {
    const v = JSON.parse(localStorage.getItem("weather-week"));
    v.at -= 600000;
    localStorage.setItem("weather-week", JSON.stringify(v));
  });
  await page.reload();
  await page.getByText(/Offline · Saved/).waitFor();
  await nav("Tasks");
  await page
    .locator(".clash")
    .getByText(/Demo event/)
    .waitFor();
  await nav("Games");
  await button("Statistics").click();
  const statRows = page.locator(".stats-panel .stat-line");
  assert.equal(await statRows.count(), 4);
  const images = statRows
    .filter({ hasText: "Earlier title" })
    .locator(".plan-thumb img");
  assert.equal(await images.count(), 2);
  await images.evaluateAll((items) =>
    Promise.all(items.map((img) => img.decode())),
  );
  assert.equal(
    await statRows
      .filter({ hasText: "Removed game" })
      .locator(".plan-thumb svg")
      .count(),
    2,
  );
  assert.ok(
    await statRows.evaluateAll((rows) =>
      rows.every((row) => row.scrollWidth <= row.clientWidth + 1),
    ),
  );
  await page.getByLabel("Daily play limit").selectOption("60");
  await nav("Music");
  await button("Queue").click();
  await button("Remove duplicates").click();
  assert.equal((await saved()).queue.length, 2);
  await button("Undo").click();
  assert.equal((await saved()).queue.length, 3);
  await button("Save queue as playlist").click();
  await page.getByLabel(/Save in Queues/).check();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save playlist" })
    .click();
  assert.equal((await saved()).playlists[0].resumeIndex, 2);
  await nav("Settings");
  await page.getByLabel("Dynamic theme").selectOption("Time");
  await page.reload();
  assert.equal((await saved()).prefs.dynamicTheme, "Time");
  assert.equal((await saved()).prefs.playLimit, 60);
  assert.deepEqual(errors, []);
  console.log(
    "Weekly plan, weather cache, conflicts, limits, queue undo, resume and theme persistence passed.",
  );
} finally {
  await browser?.close();
  await server.close();
}
