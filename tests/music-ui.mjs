import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
const server = await preview({
  preview: { host: "127.0.0.1", port: 0, open: false },
});
let browser;
try {
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1240, height: 820 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await page.route("https://**/*", (route) => route.abort());
  await page.goto(server.resolvedUrls.local[0]);
  const btn = (name) => page.getByRole("button", { name, exact: true }).first();
  const nav = (name) => page.getByRole("navigation").getByText(name).click();
  const saved = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("makihub")));
  const skin = (name) =>
    page.locator(".skin-picker").first().getByText(name).click();
  const shot = async (name) => {
    if (process.env.MAKIHUB_PREVIEW)
      await page.screenshot({ path: ".tools/" + name + ".png" });
  };
  await btn("Use defaults").click();
  await nav("Music");
  await page.locator(".deck-Vinyl").waitFor();
  await shot("trial-start");
  const audio = Buffer.alloc(44 + 8000 * 40);
  audio.write("RIFF");
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write("WAVEfmt ", 8);
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(8000, 24);
  audio.writeUInt32LE(8000, 28);
  audio.writeUInt16LE(1, 32);
  audio.writeUInt16LE(8, 34);
  audio.write("data", 36);
  audio.writeUInt32LE(audio.length - 44, 40);
  audio.fill(128, 44);
  await page
    .locator('input[accept*=".wav"]')
    .first()
    .setInputFiles(
      ["Studio - Indigo - Silence", "Studio - Indigo - Second"].map((n) => ({
        name: n + ".wav",
        mimeType: "audio/wav",
        buffer: audio,
      })),
    );
  await btn("Library").click();
  await btn("Albums").click();
  await page.locator(".artist-grid").getByText("Indigo").click();
  await page
    .locator(".tracks")
    .getByRole("button", { name: "Play Silence", exact: true })
    .click();
  await page
    .locator(".dock")
    .getByRole("button", { name: "Pause", exact: true })
    .waitFor();
  await skin("Cassette");
  await shot("trial-tape");
  await btn("Local equalizer").click();
  await btn("Warm").click();
  assert.equal((await saved()).prefs.bands[0], 4);
  await page.getByLabel("80 Hz", { exact: true }).fill("2");
  assert.equal((await saved()).prefs.equalizer, "Custom");
  await page.keyboard.press("Escape");
  await btn("Synced lyrics").click();
  await page
    .getByLabel("Load LRC lyrics")
    .setInputFiles({
      name: "sample.lrc",
      mimeType: "text/plain",
      buffer: Buffer.from("[00:00]First marker\n[00:08]Second marker"),
    });
  await page.getByLabel("Lyric timing").fill("0.5");
  await btn("Second marker").click();
  await page
    .locator('.words button[aria-current="true"]')
    .filter({ hasText: "Second marker" })
    .waitFor();
  await page.keyboard.press("Escape");
  await skin("Classic");
  await page.locator(".local-stage").waitFor();
  await skin("Poster");
  await page.locator(".deck-Poster").waitFor();
  await btn("Artists").click();
  await page.locator(".artist-grid").getByText("Studio").click();
  await page.setViewportSize({ width: 920, height: 660 });
  await shot("trial-small");
  assert.ok(
    await page
      .locator("main")
      .evaluate((e) => e.scrollWidth - e.clientWidth < 3),
  );
  await nav("Home");
  await page.locator(".mix-cover .deck-Poster").waitFor();
  await page
    .locator(".mix-tools")
    .getByRole("button", { name: "Expand player" })
    .click();
  await page.getByRole("dialog").getByText("Cassette", { exact: true }).click();
  await page.locator(".immersive .deck-Cassette").waitFor();
  await page.keyboard.press("Escape");
  await page.reload();
  await page.locator(".deck-Cassette").waitFor();
  assert.equal((await saved()).prefs.bands[0], 2);
  assert.deepEqual(errors, []);
  console.log(
    "Music UI passed · local import, library, artists, albums, playback, four skins, EQ, lyrics, Home, expanded player and persistence",
  );
} finally {
  await browser?.close();
  await server.close();
}
