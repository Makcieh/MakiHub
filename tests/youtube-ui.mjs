import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";

// Substitute only the desktop command used by the search hook. No account or media required.
const server = await createServer({
  server: {
    host: "127.0.0.1",
    port: 0,
    strictPort: false,
    open: false,
    hmr: false,
  },
  plugins: [
    {
      name: "test-youtube-command",
      enforce: "pre",
      resolveId(id, importer) {
        if (
          importer?.endsWith("/useYouTubeSearch.ts") &&
          id.endsWith("/lib/desktop")
        )
          return "\0mock-youtube";
      },
      load(id) {
        if (id === "\0mock-youtube")
          return "export const native = window.mockSearch;";
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({
    viewport: { width: 920, height: 660 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(12000);
  const errors = [],
    calls = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://**/*", (route) => route.abort());
  const first = {
    title: "Morning test",
    artist: "Test artist",
    video: "example0001",
  };
  const second = { ...first, title: "Evening test", video: "example0002" };
  await page.exposeFunction("mockSearch", async (command, args) => {
    calls.push({ command, ...args });
    if (args.query === "error") throw Error("Sign in with Google first.");
    if (args.query === "empty") return { tracks: [], next: "" };
    if (args.query === "slow")
      await new Promise((resolve) => setTimeout(resolve, 350));
    return args.cursor
      ? { tracks: [first, second], next: "" }
      : { tracks: [first], next: "more" };
  });
  await page.addInitScript(() => {
    window.YT = {
      Player: class {
        constructor(_, opts) {
          opts.events.onReady({ target: this });
        }
        setVolume() {}
        unMute() {}
        mute() {}
        getCurrentTime() {
          return 0;
        }
        getDuration() {
          return 0;
        }
        loadVideoById(id) {
          window.testVideo = id;
        }
      },
    };
  });
  await page.goto(server.resolvedUrls.local[0], { timeout: 60000 });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Use defaults").click();
  await page.getByRole("navigation").getByText("Music").click();
  const field = page.getByLabel("Search music", { exact: true });
  await field.fill("演奏 & test");
  assert.equal(calls.length, 0);
  await field.press("Enter");
  await button("Play Morning test").waitFor();
  assert.deepEqual(calls, [
    { command: "youtube_search", query: "演奏 & test", cursor: "" },
  ]);
  await button("Show more results").click();
  await button("Play Evening test").waitFor();
  assert.equal(calls[1].cursor, "more");
  const rows = page.locator(".youtube-results .track");
  assert.equal(await rows.count(), 2);
  const overflow = await page
    .locator(".tracks")
    .evaluate((el) => el.scrollWidth - el.clientWidth);
  assert.ok(overflow <= 2, "Tracks overflow by " + overflow);
  if (process.env.MAKIHUB_PREVIEW)
    await page
      .locator(".tracks")
      .screenshot({ path: ".tools/youtube-results.png" });
  await rows.first().getByRole("button", { name: "Like", exact: true }).click();
  await rows.first().getByRole("button", { name: "Add to queue" }).click();
  await button("Save search").click();
  await rows
    .first()
    .getByRole("button", { name: /Favorite artist/ })
    .click();
  await button("Play Evening test").click();
  await page.waitForFunction(() => window.testVideo === "example0002");
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("makihub")),
  );
  assert.deepEqual(saved.queue, [first, second]);
  assert.equal(saved.index, 1);
  assert.deepEqual(saved.liked, [first]);
  assert.deepEqual(saved.recentSearches, ["演奏 & test"]);
  assert.deepEqual(saved.savedSearches, ["演奏 & test"]);
  assert.deepEqual(saved.favoriteArtists, ["Test artist"]);
  await button("Library results").click();
  await field.fill("empty");
  await button("Search YouTube").click();
  await page.getByText(/No playable results/).waitFor();
  await field.fill("error");
  await field.press("Enter");
  await page
    .getByRole("alert")
    .filter({ hasText: "Sign in with Google first." })
    .waitFor();
  await field.fill("slow");
  await field.press("Enter");
  await page.getByText("Searching YouTube…").waitFor();
  await field.fill("new query");
  await page.waitForFunction(
    () => !document.querySelector(".youtube-submit").disabled,
  );
  assert.equal(await rows.count(), 0);
  await field.fill("");
  await page
    .locator(".tracks .segmented")
    .getByText("Queue", { exact: true })
    .click();
  await button("Save queue as playlist").click();
  await page.getByLabel(/Save in Queues/).check();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save playlist" })
    .click();
  await page
    .locator(".tracks")
    .getByRole("button", { name: "Play Morning test" })
    .click();
  await page.waitForFunction(() => window.testVideo === "example0001");
  await button("Library").click();
  await button("Playlists").click();
  await page
    .locator(".tracks")
    .getByText(/Resume #2/)
    .click();
  await page.waitForFunction(() => window.testVideo === "example0002");
  await button("Search history & favorites").click();
  await button("Clear history").click();
  assert.deepEqual(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("makihub")).recentSearches,
    ),
    [],
  );
  assert.deepEqual(errors, []);
  console.log(
    "YouTube submission, pagination, narrow layout, queue, likes, empty, error and stale results passed.",
  );
} finally {
  await browser?.close();
  await server.close();
}
