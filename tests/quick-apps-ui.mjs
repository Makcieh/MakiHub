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
            case "scan_installed_games":
              return [];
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
  await homeButton("Manage pinned apps").click();
  await launcher.waitFor();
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
  await homeButton("Manage pinned apps").click();
  await button("Unpin Editor").click();
  await page.keyboard.press("Escape");
  await launcher.waitFor({ state: "hidden" });
  assert.equal(await homePins.count(), 0);
  assert.deepEqual((await library()).quickApps, []);
  assert.deepEqual(errors, []);
  console.log(
    "Quick Apps launch targets, Home pins, paging, search, cache, errors, shortcuts and compact layout passed.",
  );
} finally {
  await browser?.close();
  await server.close();
}
