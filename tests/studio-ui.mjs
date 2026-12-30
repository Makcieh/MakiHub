import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
const server = await preview({
  preview: { host: "127.0.0.1", port: 0, open: false },
});
let browser, page;
try {
  browser = await chromium.launch({ channel: "msedge", headless: true });
  page = await browser.newPage({
    viewport: { width: 1240, height: 820 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await page.goto(server.resolvedUrls.local[0]);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const nav = (name) => page.getByRole("navigation").getByText(name).click();
  const shot = async (name) => {
    if (process.env.MAKIHUB_PREVIEW)
      await page.screenshot({ path: ".tools/" + name + ".png" });
  };
  await click("Use defaults");
  await nav("Tasks");
  const quick = page.getByLabel("Quick task");
  await quick.fill("Review dashboard at 10 AM");
  await quick.press("Enter");
  await quick.fill("Plan next sprint every Monday at 9 AM");
  await quick.press("Enter");
  await page.getByText("Review dashboard", { exact: true }).first().waitFor();
  await click("Week");
  await page.locator(".week-table").waitFor();
  await shot("week");
  await page
    .locator(".block-task")
    .filter({ hasText: "Review dashboard" })
    .dragTo(page.locator(".slot").nth(32));
  await page
    .locator(".slot")
    .nth(32)
    .getByText("Review dashboard", { exact: false })
    .waitFor();
  await click("Upcoming");
  await click("Board");
  await page.locator(".board").waitFor();
  await click("Agenda");
  await quick.fill("Test design");
  await quick.press("Enter");
  await click("Focus on Test design");
  await page.getByRole("dialog").getByText("45m").click();
  await page.getByRole("dialog").getByText("Start", { exact: true }).click();
  await page.locator('.app[data-mode="Focus"]').waitFor();
  await page.getByText("Pause", { exact: true }).first().click();
  await shot("focus");
  await click("Finish");
  await nav("Music");
  const audio = Buffer.alloc(44 + 8000 * 20);
  audio.write("RIFF");
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write("WAVEfmt ", 8);
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(8000, 24);
  audio.writeUInt32LE(16000, 28);
  audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34);
  audio.write("data", 36);
  audio.writeUInt32LE(audio.length - 44, 40);
  await page
    .locator('input[accept*=".wav"]')
    .first()
    .setInputFiles(
      ["Studio - Quiet room", "Test - Silence"].map((name) => ({
        name: name + ".wav",
        mimeType: "audio/wav",
        buffer: audio,
      })),
    );
  await click("Classic");
  await click("Queue");
  await page.getByTitle("Play Quiet room").click();
  await page.locator(".local-stage").waitFor();
  await page
    .locator(".dock")
    .getByRole("button", { name: "Pause", exact: true })
    .click();
  await page
    .locator(".tracks .track")
    .first()
    .dragTo(page.locator(".tracks .track").nth(1));
  assert.match(
    await page.locator(".tracks .track").first().innerText(),
    /Silence/,
  );
  await click("Synced lyrics");
  await page
    .getByLabel("Load LRC lyrics")
    .setInputFiles({
      name: "test.lrc",
      mimeType: "text/plain",
      buffer: Buffer.from("[00:00]Test marker"),
    });
  await page.getByText("Test marker", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await shot("music");
  await page.getByLabel("Search music").fill("quiet");
  assert.equal(await page.locator(".tracks .track").count(), 1);
  await page.getByLabel("Search music").fill("");
  await page.reload();
  await page.locator(".brief").waitFor();
  await click("Activity and recent items");
  await shot("home");
  await page.setViewportSize({ width: 920, height: 660 });
  for (const name of [
    "Home",
    "Music",
    "Games",
    "Tasks",
    "Projects",
    "Settings",
  ]) {
    await nav(name);
    const overflow = await page
      .locator("main")
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    assert.ok(overflow <= 2, name + " overflows by " + overflow);
    if (name === "Music") {
      await click("Library");
      await click("Local");
      await page.getByText("Quiet room", { exact: true }).first().waitFor();
      await shot("narrow");
    }
  }
  const city = page.getByLabel("Weather city", { exact: true });
  await page.route("https://geocoding-api.open-meteo.com/**", (route) => {
    const name = new URL(route.request().url()).searchParams.get("name");
    return route.fulfill({
      json:
        name === "Santa Rosa"
          ? {
              results: [
                {
                  name,
                  admin2: "Province of Laguna",
                  admin3: "City of Santa Rosa",
                  country: "Philippines",
                  country_code: "PH",
                  latitude: 14.31,
                  longitude: 121.11,
                },
                {
                  name,
                  admin2: "Province of Nueva Ecija",
                  country: "Philippines",
                  country_code: "PH",
                  latitude: 15.42,
                  longitude: 120.94,
                },
              ],
            }
          : {},
    });
  });
  await page.route("https://api.open-meteo.com/**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const correct =
      params.get("latitude") === "14.31" &&
      params.get("longitude") === "121.11";
    return route.fulfill({
      json: {
        current: { temperature_2m: correct ? 27.1 : 19, weather_code: 0 },
      },
    });
  });
  await city.fill("Santa Rosa City, Philippines");
  await city.press("Enter");
  const result = page.locator(".city-results button");
  await result.first().waitFor();
  assert.equal(await result.count(), 1);
  assert.equal(
    await result.innerText(),
    "Santa Rosa City, Laguna, Philippines",
  );
  await city.fill("Santa Rosa, Laguna");
  assert.equal(await result.count(), 0);
  await click("Search");
  await result.click();
  await page.reload();
  const clock = page.locator(".clock-widget");
  await clock.getByText("Santa Rosa City, Laguna, Philippines").waitFor();
  await clock.getByText("27°C · Clear").waitFor();
  await nav("Settings");
  await click("Clear city");
  await city.fill("Test city");
  await click("Enter coordinates instead");
  await page.getByLabel("Latitude", { exact: true }).fill("91");
  await page.getByLabel("Longitude", { exact: true }).fill("121.11");
  await click("Save city");
  assert.equal(
    await page
      .getByLabel("Latitude", { exact: true })
      .evaluate((el) => el.validity.rangeOverflow),
    true,
  );
  await page.getByLabel("Latitude", { exact: true }).fill("14.31");
  await click("Save city");
  await nav("Home");
  await clock.getByText("Test city").waitFor();
  await clock.getByText("27°C · Clear").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Quick tasks, week drag, board, focus, silent local audio, LRC, queue reorder, search, persistence, narrow layouts, city lookup, manual coordinates and weather passed.",
  );
} catch (e) {
  if (page && process.env.MAKIHUB_PREVIEW)
    await page.screenshot({ path: ".tools/failure.png" });
  throw e;
} finally {
  await browser?.close();
  await server.close();
}
