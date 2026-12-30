import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer, preview } from "vite";
import { defaults } from "../src/lib/model.ts";
const mock = process.env.MOCK_YOUTUBE;
if (mock) assert.ok(["connected", "new"].includes(mock));
const server = mock
  ? await createServer({
      server: {
        port: 0,
        strictPort: false,
        open: false,
        watch: null,
      },
      plugins: [
        {
          name: "mock-youtube-ui",
          enforce: "pre",
          transform(code, id) {
            if (!/\/(YouTube.tsx|useYouTubeSearch.ts)$/.test(id)) return;
            return code.replace(
              /import \{ (desktop, )?native \} from "..\/..\/lib\/desktop";/,
              `
 const desktop=true;
 const native=async(cmd)=>{
 const tracks=JSON.parse(localStorage.getItem("makihub")).queue;
 if(cmd==="youtube_status")return "${mock}";
 if(cmd==="youtube_playlists")return {channel:"Sample",checked:101,skipped:1,playlists:tracks.map(t=>({id:t.video,name:t.title,count:1}))};
 if(cmd==="youtube_search")return {tracks,next:"more"};
 throw Error(cmd);
 };`,
            );
          },
        },
      ],
    })
  : await preview({ preview: { host: "127.0.0.1", port: 0, open: false } });
if (mock) await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1240, height: 820 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://**/*", (r) => r.abort());
  await page.route("https://i.ytimg.com/**", (r) =>
    r.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#aaa6cc"/></svg>',
    }),
  );
  const tracks = Array.from({ length: 101 }, (_, i) => ({
    title:
      "Song " +
      i +
      " · A long sample track name for checking the music player and actions",
    artist: "Artist " + i,
    album: "Album " + i,
    video: "v" + String(i).padStart(10, "0"),
  }));
  await page.addInitScript(
    (lib) => {
      localStorage.setItem("makihub", JSON.stringify(lib));
    },
    {
      ...defaults,
      queue: tracks,
      liked: tracks,
      prefs: {
        ...defaults.prefs,
        scale: Number(process.env.ZOOM || 100),
        skin: "Cassette",
        startPage: "Music",
        setupPending: false,
      },
      listening: tracks
        .slice(0, 24)
        .map((track, i) => ({ track, at: Date.now() - i * 100000 })),
      playlists: tracks.map((t, i) => ({
        id: "p" + i,
        name: t.title,
        tracks: [t],
      })),
      recentSearches: ["sample"],
    },
  );
  await page.goto(server.resolvedUrls.local[0], { timeout: 60000 });
  const panel = page.locator(".tracks");
  const click = (name) =>
    panel.getByRole("button", { name, exact: true }).first().click();
  const shot = async (name) => {
    if (process.env.MAKIHUB_PREVIEW)
      await page.screenshot({ path: ".tools/music-" + name + ".png" });
  };
  await panel.waitFor();
  await shot("initial");
  await page.locator(".deck-Cassette .tape").waitFor();
  await page.locator("#youtube").evaluate((el) => {
    const frame = document.createElement("iframe");
    frame.srcdoc =
      '<body style="background:linear-gradient(45deg,#587d91,#b195bd);color:white;text-align:center;font:16px sans-serif;padding-top:70px">Video</body>';
    el.append(frame);
  });
  for (const [width, height] of mock
    ? [[920, 660]]
    : [
        [1240, 820],
        [920, 660],
        [1024, 768],
        [1920, 1080],
      ]) {
    await page.setViewportSize({ width, height });
    for (const name of [
      "Discover",
      "Queue",
      "Library",
      "Artists",
      "Albums",
      "Playlists",
      "Liked",
      "Local",
      "History",
      "YouTube",
      "Search",
      "Matching playlists",
      ...(mock ? ["Search YouTube"] : []),
    ]) {
      if (name === "Search") await page.getByLabel("Search music").fill("Song");
      else if (name === "Matching playlists")
        await panel.locator(".library-nav button").last().click();
      else await click(name);
      if (mock && name === "YouTube")
        await panel
          .locator(mock === "new" ? ".yt-setup" : ".yt-list")
          .first()
          .waitFor();
      await page.waitForTimeout(160);
      if (width < 1300)
        await shot(name === "Discover" ? width : width + "-" + name);
      const problems = await page.evaluate(() => {
        const bad = [];
        for (const e of document.querySelectorAll(
          "main,.music-screen,.now,.media-space,.tracks,.music-pages,.page-list,.artist-grid,.page-list>*,.yt-library,.yt-choices,.youtube-results,.music-pager,.song-search,.library-nav,.dock",
        )) {
          if (!e.clientWidth) continue;
          if (
            e.scrollWidth > e.clientWidth + 2 ||
            e.scrollHeight > e.clientHeight + 2
          )
            bad.push(
              [
                e.className || e.tagName,
                e.scrollWidth - e.clientWidth,
                e.scrollHeight - e.clientHeight,
              ].join(" "),
            );
        }
        for (const e of document.querySelectorAll(
          ".tracks button,.now button,.dock button,#youtube,.skin-stage",
        )) {
          const b = e.getBoundingClientRect();
          if (!b.width) continue;
          const box = e.closest(".tracks,.now,.dock").getBoundingClientRect();
          if (
            b.left < box.left - 1 ||
            b.right > box.right + 1 ||
            b.bottom > box.bottom + 1 ||
            b.top < box.top - 1
          )
            bad.push(
              "outside " +
                (e.ariaLabel || e.className || e.textContent.slice(0, 10)),
            );
        }
        return [...new Set(bad)];
      });
      if (problems.length) errors.push([width, name, ...problems]);
      if (name === "Queue") {
        const range = panel.locator(".music-pager small");
        const before = await range.textContent();
        const first = panel.locator(".page-list b").first();
        const title = await first.textContent();
        await click("Next page");
        assert.notEqual(await first.textContent(), title);
        assert.notEqual(await range.textContent(), before);
        await click("Previous page");
        assert.equal(await range.textContent(), before);
      }
    }
    await page.getByLabel("Search music").fill("");
    console.log(
      width,
      height,
      JSON.stringify(errors.filter((e) => e[0] === width)).slice(0, 700),
    );
  }
  assert.deepEqual(errors, []);
  console.log("Music layout checks passed.");
} finally {
  await browser?.close();
  await server.close();
}
