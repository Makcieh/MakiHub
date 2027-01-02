import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { defaults } from "../src/lib/model.ts";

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
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.stack);
  });
  page.setDefaultTimeout(12000);
  await page.route("https://**/*", (route) => route.abort());
  // Exercise the Tauri command boundary without launching software or touching the real library.
  await page.addInitScript(
    (lib) => {
      window.isTauri = true;
      window.stats = { scans: 0, icons: 0, launches: [] };
      window.file = "C:\\Shortcuts\\Editor.lnk";
      const menu = [
        { Name: "Calculator", AppID: "Demo.Calculator!App" },
        { Name: "Calendar", AppID: "Demo.Calendar!App" },
        { Name: "Design Studio", AppID: "C:\\Apps\\Studio.exe" },
        { Name: "Files", AppID: "Demo.Files" },
        { Name: "Notes", AppID: "Demo.Notes" },
        { Name: "Photos", AppID: "Demo.Photos" },
        { Name: "Terminal", AppID: "Demo.Terminal" },
        { Name: "Unsupported", AppID: "file:///demo.bat" },
        { Name: "Design Studio", AppID: "c:\\Apps\\Studio.exe" },
        ...Array.from({ length: 145 }, (_, i) => ({
          Name: "Utility " + (i + 1),
          AppID: "Example." + i,
        })),
      ];
      window.__TAURI_INTERNALS__ = {
        metadata: {
          currentWindow: { label: "main" },
          currentWebview: { label: "main" },
        },
        transformCallback: () => 1,
        invoke: async (cmd, args) => {
          switch (cmd) {
            case "load_data":
              return localStorage.getItem("makihub") ?? JSON.stringify(lib);
            case "save_data":
              localStorage.setItem("makihub", args.data);
              return;
            case "running_games":
              return JSON.parse(sessionStorage.getItem("gameSessions") ?? "[]");
            case "scan_installed_games":
              return JSON.parse(sessionStorage.getItem("detected") ?? "[]");
            case "scan_windows_apps":
              window.stats.scans++;
              if (window.scanFail) throw Error("Start menu unavailable");
              return menu;
            case "pick_launch_file":
              return window.file;
            case "game_icon": {
              window.stats.icons++;
              if (args.target.startsWith("Example.")) return null;
              const canvas = document.createElement("canvas");
              canvas.width = canvas.height = 72;
              const ctx = canvas.getContext("2d");
              ctx.fillStyle = [
                "#319683",
                "#477bd3",
                "#764dc9",
                "#207ca3",
                "#c8773a",
                "#ad5194",
              ][args.target.length % 6];
              ctx.beginPath();
              ctx.roundRect(0, 0, 72, 72, 18);
              ctx.fill();
              ctx.fillStyle = "white";
              ctx.font = "bold 36px sans-serif";
              ctx.textAlign = "center";
              ctx.fillText(
                menu.find((a) => a.AppID === args.target)?.Name[0] ?? "E",
                36,
                49,
              );
              return canvas.toDataURL();
            }
            case "launch_game":
              window.stats.launches.push(args);
              if (window.openFail) throw Error("Missing file");
              return;
          }
        },
      };
    },
    { ...defaults, prefs: { ...defaults.prefs, setupPending: false } },
  );
  const nav = page.getByRole("navigation");
  const homePins = page
    .locator(".welcome")
    .getByRole("region", { name: "Pinned apps" });
  const homeButton = (name) =>
    homePins.getByRole("button", { name, exact: true });
  async function checkHomeIcons(size) {
    const layout = await homePins.evaluate((row) => {
      const icon = row.querySelector(".home-app img");
      return {
        size: [icon.offsetWidth, icon.offsetHeight],
        buttons: row.querySelectorAll("button:not(.home-app)").length,
        unframed: [row, ...row.querySelectorAll(".home-app")].every((el) => {
          const style = getComputedStyle(el);
          return (
            style.borderWidth === "0px" &&
            style.backgroundColor === "rgba(0, 0, 0, 0)"
          );
        }),
      };
    });
    assert.deepEqual(layout, {
      size: [size, size],
      buttons: 0,
      unframed: true,
    });
  }
  const apps = nav.getByRole("button", { name: "Quick Apps" });
  const launcher = page.getByRole("dialog", { name: "Quick Apps" });
  const button = (name) => launcher.getByRole("button", { name, exact: true });
  const search = launcher.getByRole("textbox", { name: "Search apps" });
  const stats = () => page.evaluate(() => window.stats);
  const library = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("makihub")));
  const shortcut = async () => {
    await page.keyboard.press("Control+7");
    await launcher.waitFor();
  };
  const shot = async (suffix) => {
    if (process.env.MAKIHUB_PREVIEW)
      await page.screenshot({ path: ".tools/apps-" + suffix + ".png" });
  };
  await page.goto(server.resolvedUrls.local[0]);
  await apps.waitFor();
  assert.equal((await stats()).scans, 0);
  assert.equal(await homePins.count(), 0);
  await apps.click();
  await button("Open Calculator").locator("img").waitFor();
  assert.equal((await stats()).scans, 1);
  assert.ok((await stats()).icons < 25);
  assert.equal(await button("Open Unsupported").count(), 0);
  assert.equal(await button("Open Design Studio").count(), 1);
  assert.ok(await search.evaluate((e) => e === document.activeElement));
  await shot("first");
  for (const name of ["Photos", "Notes", "Design Studio", "Calculator"])
    await button("Pin " + name).click();
  await button("Browse").click();
  await button("Open Editor").locator("img").waitFor();
  assert.equal((await library()).quickApps.length, 5);
  await shot("pinned");
  await button("Browse").click();
  await launcher.getByText(/already pinned/).waitFor();
  await button("Open Editor").click();
  await launcher.waitFor({ state: "hidden" });
  assert.deepEqual((await stats()).launches[0], {
    kind: "lnk",
    target: "C:\\Shortcuts\\Editor.lnk",
    args: "",
  });
  assert.deepEqual((await library()).games, []);
  await homeButton("Open Editor").locator("img").waitFor();
  await checkHomeIcons(40);
  await shot("home");
  assert.deepEqual(
    await homePins
      .locator(".home-app")
      .evaluateAll((items) => items.map((el) => el.title)),
    ["Editor", "Calculator", "Design Studio", "Notes", "Photos"],
  );
  await homeButton("Open Design Studio").click();
  assert.equal((await stats()).launches.at(-1).kind, "exe");
  assert.equal(await launcher.count(), 0);
  assert.equal((await stats()).scans, 1);
  await homeButton("Open Editor").click({ button: "right" });
  await launcher.waitFor();
  assert.equal((await stats()).launches.length, 2);
  await page.keyboard.press("Escape");
  await launcher.waitFor({ state: "hidden" });
  await nav.getByText("Tasks").click();
  await shortcut();
  assert.equal((await stats()).scans, 1);
  await search.fill("cal");
  await search.press("ArrowDown");
  assert.equal(
    await launcher.locator("[data-first]").getAttribute("aria-label"),
    "Open Calendar",
  );
  await search.fill("STuDIo");
  await search.press("Enter");
  await launcher.waitFor({ state: "hidden" });
  assert.equal((await stats()).launches.at(-1).kind, "exe");
  assert.equal(
    await nav.getByText("Tasks").getAttribute("aria-current"),
    "page",
  );
  await shortcut();
  await button("Refresh apps").click();
  await button("Unpin Notes").click();
  await button("Pin Notes").waitFor();
  assert.equal((await stats()).scans, 2);
  await page.evaluate(() => (window.openFail = true));
  await button("Open Files").click();
  await launcher.getByText(/Missing file/).waitFor();
  await page.keyboard.press("Escape");
  await launcher.waitFor({ state: "hidden" });
  await page.evaluate(() => {
    const lib = JSON.parse(localStorage.getItem("makihub"));
    Object.assign(lib.prefs, { scale: 120, light: true, compactNav: true });
    localStorage.setItem("makihub", JSON.stringify(lib));
  });
  await page.setViewportSize({ width: 920, height: 660 });
  await page.reload();
  await homeButton("Open Editor").locator("img").waitFor();
  await checkHomeIcons(36);
  assert.equal(await homeButton("Open Notes").count(), 0);
  assert.equal((await stats()).scans, 0);
  await shot("home-small");
  await apps.click();
  await button("Pin Notes").waitFor();
  await button("Open Editor").locator("img").waitFor();
  assert.equal((await library()).quickApps.length, 4);
  await shot("compact");
  for (const el of [nav, launcher]) {
    const box = await el.boundingBox();
    assert.ok(
      box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= 921 &&
        box.y + box.height <= 661,
      JSON.stringify(box),
    );
    assert.ok(
      await el.evaluate(
        (el) =>
          el.scrollHeight <= el.clientHeight + 1 &&
          el.scrollWidth <= el.clientWidth + 1,
      ),
    );
  }
  await page.evaluate(() => (window.scanFail = true));
  await button("Refresh apps").click();
  await launcher.getByText(/Start menu unavailable/).waitFor();
  await button("Open Calculator").click();
  await launcher.waitFor({ state: "hidden" });
  assert.equal((await stats()).launches.at(-1).kind, "app");
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.getByRole("textbox").fill("Editor");
  await palette.getByRole("textbox").press("Enter");
  await palette.waitFor({ state: "hidden" });
  assert.equal((await stats()).launches.at(-1).kind, "lnk");
  await page.evaluate(() => {
    const lib = JSON.parse(localStorage.getItem("makihub"));
    lib.prefs.hideBrief = true;
    lib.quickApps.push(
      ...Array.from({ length: 20 }, (_, i) => ({
        name: "Utility " + (i + 1),
        target: "Example." + i,
        kind: "app",
      })),
    );
    localStorage.setItem("makihub", JSON.stringify(lib));
  });
  await page.reload();
  await homeButton("Previous pinned apps").click();
  await homeButton("Open Utility 20").waitFor();
  await shot("home-many");
  await homeButton("Open Utility 20").click();
  assert.equal((await stats()).launches.at(-1).target, "Example.19");
  await homeButton("Next pinned apps").click();
  await homeButton("Open Editor").waitFor();
  for (const size of [
    { width: 920, height: 660 },
    { width: 1600, height: 950 },
  ]) {
    await page.setViewportSize(size);
    await homePins.evaluate(
      (el) =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    assert.ok(
      await homePins.evaluate((el) => {
        const bounds = el.getBoundingClientRect();
        return (
          bounds.top >= 0 &&
          bounds.bottom < window.innerHeight &&
          bounds.right <= window.innerWidth &&
          [...el.querySelectorAll("button")].every(
            (b) =>
              b.getBoundingClientRect().left >= bounds.left &&
              b.getBoundingClientRect().right <= bounds.right,
          )
        );
      }),
    );
  }
  await page.evaluate(() => (window.openFail = true));
  await homeButton("Open Editor").click();
  await page.getByRole("status").filter({ hasText: "Missing file" }).waitFor();
  assert.equal((await stats()).scans, 0);
  await page.evaluate(() => {
    const lib = JSON.parse(localStorage.getItem("makihub"));
    lib.quickApps = lib.quickApps.slice(0, 1);
    localStorage.setItem("makihub", JSON.stringify(lib));
  });
  await page.reload();
  await homeButton("Open Editor").click({ button: "right" });
  await button("Unpin Editor").click();
  await page.keyboard.press("Escape");
  await launcher.waitFor({ state: "hidden" });
  assert.equal(await homePins.count(), 0);
  assert.deepEqual((await library()).quickApps, []);
  const gamePins = page.getByRole("region", { name: "Pinned games" });
  const gameButton = (name) =>
    gamePins.getByRole("button", { name, exact: true });
  assert.equal(await gamePins.count(), 0);
  await page.evaluate(() => {
    const lib = JSON.parse(localStorage.getItem("makihub"));
    Object.assign(lib.prefs, { mode: "Default", scale: 100 });
    lib.games = Array.from({ length: 7 }, (_, i) => ({
      name: "Game " + i,
      id: "test-" + i,
      kind: "app",
      platform: "Local",
      target: "Demo.Game" + i,
      cover: "",
      args: "",
      pinned: i !== 5,
      favorite: true,
      playCount: 1,
      lastPlayed: 100 - i,
      hidden: i === 6,
    }));
    lib.quickApps = [{ name: "Photos", kind: "app", target: "Demo.Photos" }];
    const square = document.createElement("canvas");
    square.width = square.height = 16;
    const png = square.toDataURL();
    lib.games[0].source = "test:detected";
    lib.games[2].cover = png;
    sessionStorage.setItem(
      "detected",
      JSON.stringify([{ ...lib.games[0], art: "", icon: png }]),
    );
    sessionStorage.setItem("smallIcon", png);
    sessionStorage.setItem(
      "gameSessions",
      JSON.stringify([
        {
          target: "Demo.Game1",
          session: "session1",
          exe: "Game1.exe",
          multiple: false,
          startedAt: Date.now() - 10000,
        },
      ]),
    );
    localStorage.setItem("makihub", JSON.stringify(lib));
  });
  await page.reload();
  await gameButton("Launch Game 4").locator("img").waitFor();
  const smallIcon = await page.evaluate(() =>
    sessionStorage.getItem("smallIcon"),
  );
  assert.equal(
    await gameButton("Launch Game 0").locator("img").getAttribute("src"),
    smallIcon,
  );
  assert.notEqual(
    await gameButton("Launch Game 2").locator("img").getAttribute("src"),
    smallIcon,
  );
  await homeButton("Open Photos").waitFor();
  assert.equal(await gamePins.locator(".home-game-pin").count(), 5);
  assert.equal(await gamePins.innerText(), "");
  const cards = page.locator(".widget-Games .home-game");
  assert.equal(await cards.count(), 1);
  await cards.getByRole("button", { name: "Launch Game 5" }).waitFor();
  await gameButton("Launch Game 4").click();
  assert.deepEqual((await stats()).launches, [
    { kind: "app", target: "Demo.Game4", args: "" },
  ]);
  assert.equal((await library()).games[4].playCount, 2);
  await gameButton("Launch Game 4").click({ button: "right" });
  await page.getByRole("dialog", { name: "Game 4" }).waitFor();
  await page.keyboard.press("Escape");
  const active = gameButton("Stop Game 1");
  assert.equal(await active.getAttribute("data-playing"), "true");
  await active.click();
  await page.getByRole("dialog", { name: "Stop Game 1?" }).waitFor();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal((await stats()).launches.length, 1);
  const mode = page.getByLabel("Smart mode");
  await mode.selectOption("Gaming");
  assert.equal(await cards.count(), 1);
  await mode.selectOption("Work");
  await gameButton("Launch Game 4").waitFor();
  await mode.selectOption("Default");
  const togglePin = async () => {
    await nav.getByText("Games", { exact: true }).click();
    const tile = page
      .locator("article.game")
      .filter({
        has: page.getByRole("button", { name: "Launch Game 5", exact: true }),
      })
      .first();
    await tile.hover();
    await tile.getByRole("button", { name: "Pin to Home" }).click();
    await nav.getByText("Home", { exact: true }).click();
  };
  await togglePin();
  await gameButton("Launch Game 5").waitFor();
  assert.equal(await page.locator(".widget-Games").count(), 0);
  await togglePin();
  await cards.getByRole("button", { name: "Launch Game 5" }).waitFor();
  assert.equal(await gameButton("Launch Game 5").count(), 0);
  await page.evaluate(() => {
    const lib = JSON.parse(localStorage.getItem("makihub"));
    lib.prefs.scale = 120;
    lib.games = Array.from({ length: 24 }, (_, i) => ({
      ...lib.games[3],
      id: "game-" + i,
      name: "Test " + i,
      target: "Example.Game" + i,
    }));
    lib.quickApps = Array.from({ length: 24 }, (_, i) => ({
      name: "Tool " + i,
      kind: "app",
      target: "Example.Tool" + i,
    }));
    localStorage.setItem("makihub", JSON.stringify(lib));
  });
  await page.setViewportSize({ width: 920, height: 660 });
  await page.reload();
  await gameButton("Previous pinned games").click();
  await gameButton("Launch Test 23").waitFor();
  await homeButton("Open Tool 0").waitFor();
  await homeButton("Previous pinned apps").click();
  await homeButton("Open Tool 23").waitFor();
  await gameButton("Launch Test 23").waitFor();
  const left = await gamePins.boundingBox(),
    right = await homePins.boundingBox();
  assert.ok(
    left.x + left.width <= right.x &&
      right.x + right.width <= 920 &&
      Math.abs(left.y - right.y) < 2,
  );
  await gameButton("Next pinned games").click();
  await gameButton("Launch Test 0").waitFor();

  // Scans return local image references. Home and the top of a long grid
  // should not fetch the entire library just to show a few games.
  const jpeg = await page.evaluate(() => {
    const lib = JSON.parse(localStorage.getItem("makihub"));
    lib.games = [];
    lib.quickApps = [];
    lib.prefs.scale = 100;
    localStorage.setItem("makihub", JSON.stringify(lib));
    sessionStorage.removeItem("gameSessions");
    sessionStorage.setItem(
      "detected",
      JSON.stringify(
        Array.from({ length: 60 }, (_, i) => ({
          source: "steam:" + i,
          name: "Sample " + i,
          kind: "uri",
          platform: "Steam",
          target: "steam://rungameid/" + (1000 + i),
          art: "https://gameart.localhost/1/" + i + ".jpeg",
        })),
      ),
    );
    return document
      .createElement("canvas")
      .toDataURL("image/jpeg")
      .split(",")[1];
  });
  const images = new Set();
  await page.route("https://gameart.localhost/**", async (route) => {
    images.add(route.request().url());
    await route.fulfill({
      contentType: "image/jpeg",
      body: Buffer.from(jpeg, "base64"),
    });
  });
  await page.reload();
  await cards.locator(".game-image").first().waitFor();
  await page.waitForFunction(
    () => document.querySelector(".home-game .game-image")?.naturalWidth,
  );
  assert.ok(images.size <= 3);
  await nav.getByText("Games", { exact: true }).click();
  const covers = page.locator(".game-grid .game-image");
  await covers.first().waitFor();
  assert.equal(await covers.count(), 60);
  assert.equal(await page.locator(".game-grid .game-icon").count(), 0);
  const last = covers.last();
  const distant = await last.getAttribute("src");
  assert.ok(!images.has(distant));
  await last.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () =>
      Array.from(document.querySelectorAll(".game-grid .game-image")).at(-1)
        ?.naturalWidth,
  );
  assert.ok(images.has(distant));
  await page.evaluate(() => {
    const games = JSON.parse(sessionStorage.getItem("detected"));
    for (const game of games) game.art = game.art.replace("/1/", "/2/");
    sessionStorage.setItem("detected", JSON.stringify(games));
  });
  await page.getByRole("button", { name: "Rescan games" }).click();
  await page
    .locator('.game-grid img[src^="https://gameart.localhost/2/"]')
    .first()
    .waitFor();
  assert.ok(!(await library()).games.some((g) => g.cover || g.art));
  assert.deepEqual(errors, []);
  console.log(
    "Quick Apps, Home game and app pins, play status, paging, search, cache, errors, shortcuts and compact layout passed.",
  );
} finally {
  await browser?.close();
  await server.close();
}
