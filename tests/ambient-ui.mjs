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
    viewport: { width: 1240, height: 820 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await page.clock.install();
  await page.route("https://**/*", (route) => {
    if (route.request().url().startsWith("https://api.open-meteo.com/"))
      return route.fulfill({
        json: { current: { temperature_2m: 24, weather_code: 0 } },
      });
    if (route.request().url().startsWith("https://i.ytimg.com/"))
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#eea474"/><circle cx="100" cy="94" r="56" fill="#302a49"/></svg>',
      });
    return route.abort();
  });
  await page.addInitScript(
    (lib) => {
      window.YT = {
        Player: class {
          constructor(_, { events }) {
            this.events = events;
            events.onReady({ target: this });
          }
          setVolume() {}
          mute() {}
          unMute() {}
          getCurrentTime() {
            return 0;
          }
          getDuration() {
            return 240;
          }
          getVideoData() {
            return {};
          }
          loadVideoById() {
            this.events.onStateChange({ data: 1, target: this });
          }
          pauseVideo() {
            this.events.onStateChange({ data: 2, target: this });
          }
        },
      };
      if (localStorage.getItem("makihub")) return;
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 100;
      const ctx = canvas.getContext("2d"),
        g = ctx.createLinearGradient(0, 0, 110, 100);
      g.addColorStop(0, "#102d43");
      g.addColorStop(0.5, "#766b99");
      g.addColorStop(1, "#df9777");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 160, 100);
      lib.prefs.wallpaper = canvas.toDataURL();
      localStorage.setItem("makihub", JSON.stringify(lib));
    },
    {
      ...defaults,
      prefs: {
        ...defaults.prefs,
        setupPending: false,
        scale: 80,
        location: { name: "Tagum City", lat: 7.45, lon: 125.81 },
      },
      tasks: [
        {
          id: "sample",
          title: "Sketch the next dashboard",
          start: localDay(),
          time: "15:00",
          completed: [],
        },
      ],
      queue: [
        { video: "abcdefghijk", title: "Indigo Nights", artist: "Test artist" },
      ],
    },
  );
  const screen = page.locator("dialog.ambient-screen[open]");
  const btn = (name) => page.getByRole("button", { name, exact: true }).first();
  const nav = (name) =>
    page.getByRole("navigation").getByText(name, { exact: true }).click();
  const settings = page.locator(".ambient-settings");
  const style = (name) =>
    settings.getByRole("button", { name, exact: true }).click();
  const toggle = (name) =>
    settings.getByRole("switch", { name, exact: true }).click();
  const prefs = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("makihub")).prefs);
  const tick = async (ms) => {
    await page.clock.fastForward(ms);
    await page.waitForTimeout(100);
  };
  const absent = async () => assert.equal(await screen.count(), 0);
  const enter = async () => {
    await screen.waitFor();
    const box = await screen.boundingBox();
    assert.ok(
      Math.abs(box.width - page.viewportSize().width) < 2 &&
        Math.abs(box.height - page.viewportSize().height) < 2,
      JSON.stringify(box),
    );
  };
  const shot = async (name) => {
    if (process.env.MAKIHUB_PREVIEW)
      await page.screenshot({ path: ".tools/ambient-" + name + ".png" });
  };
  await page.goto(server.resolvedUrls.local[0]);
  await nav("Settings");
  await settings.waitFor();
  await tick(122000);
  await absent();
  await settings.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await shot("settings");
  const home = await page
    .getByRole("navigation")
    .getByText("Home")
    .boundingBox();
  const scroll = () => page.locator("main").evaluate((e) => e.scrollTop);
  const pos = await scroll();
  await style("Preview");
  await enter();
  await screen.locator(".ambient-clock").waitFor();
  await shot("minimal");
  await page.mouse.move(200, 200);
  await page.mouse.move(500, 500);
  await enter();
  await page.mouse.click(home.x + 2, home.y + 2);
  await absent();
  assert.ok(await settings.isVisible());
  assert.ok(Math.abs((await scroll()) - pos) < 2);
  await toggle("Start automatically");
  await page.getByLabel("Ambient idle delay").selectOption("30");
  await style("Pure");
  await page.getByLabel("Ambient brightness").fill("75");
  await page.getByLabel("Ambient brightness").focus();
  await page.keyboard.press("Tab");
  assert.equal((await prefs()).ambient.brightness, 75);
  await tick(21000);
  await absent();
  await page.mouse.move(630, 230);
  await tick(19000);
  await absent();
  await tick(12000);
  await enter();
  assert.equal(await screen.innerText(), "");
  assert.equal(
    await page
      .locator(".app>.wallpaper")
      .evaluate((el) => getComputedStyle(el).filter),
    "blur(0px) brightness(0.75)",
  );
  await page.keyboard.press("Space");
  await absent();
  assert.equal(
    await page
      .locator(".dock")
      .getByRole("button", { name: "Play", exact: true })
      .count(),
    1,
  );
  await style("Music");
  await toggle("Weather");
  await toggle("Clock and date");
  await page.keyboard.press("Control+Shift+a");
  await enter();
  await screen.getByText("Indigo Nights").waitFor();
  await screen.getByText("Tagum City").waitFor();
  await shot("music");
  await page.keyboard.press("Escape");
  await style("Productivity");
  await page.keyboard.press("Control+i");
  await page.getByRole("dialog", { name: "Focus timer" }).waitFor();
  await tick(31000);
  await absent();
  await btn("Start").click();
  await page.locator(".timer-chip").waitFor();
  await tick(31000);
  await enter();
  await screen.getByText("Sketch the next dashboard").waitFor();
  const remaining = () => screen.locator(".ambient-timer strong").innerText();
  const start = await remaining();
  await tick(3000);
  assert.notEqual(await remaining(), start);
  await shot("work");
  await page.keyboard.press("Control+j");
  await absent();
  assert.equal(await page.locator("dialog[open]").count(), 0);
  await nav("Music");
  await page.getByLabel("Search music", { exact: true }).fill("unfinished");
  await tick(32000);
  await absent();
  await page
    .locator(".dock")
    .getByRole("button", { name: "Play", exact: true })
    .click();
  const pause = page
    .locator(".dock")
    .getByRole("button", { name: "Pause", exact: true });
  await pause.waitFor();
  await tick(31000);
  await absent();
  await nav("Settings");
  await style("Minimal");
  await tick(31000);
  await enter();
  await screen.getByText("Indigo Nights").waitFor();
  await page.keyboard.press("Space");
  await absent();
  await pause.waitFor();
  await style("Cinematic");
  await style("Preview");
  await enter();
  const animation = () =>
    page
      .locator(".app>.wallpaper")
      .evaluate((el) => getComputedStyle(el).animationName);
  assert.equal(await animation(), "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  assert.equal(await animation(), "ambient-pan");
  const settle = (locator) =>
    locator.evaluateAll(async (parts) => {
      await Promise.all(
        parts.flatMap((part) =>
          part.getAnimations().map((effect) => effect.finished),
        ),
      );
    });
  const surfaces = page.locator(".app > :is(.titlebar, .rail, main, .dock)");
  await settle(surfaces);
  // Observe the actual return transition instead of sampling a specific frame.
  await page.evaluate(() => {
    const shell = Array.from(
      document.querySelectorAll(".app > :is(.titlebar, .rail, main, .dock)"),
    );
    window.returnFades = [];
    for (const el of shell) {
      el.addEventListener("transitionend", (event) => {
        if (
          event.target === el &&
          event.propertyName === "opacity" &&
          getComputedStyle(el).opacity === "1"
        ) {
          window.returnFades.push(event.elapsedTime);
        }
      });
    }
  });
  await page.mouse.click(70, 74);
  await page.waitForFunction(() => window.returnFades.length === 4);
  assert.ok(
    await page.evaluate(() =>
      window.returnFades.every((seconds) => seconds > 0 && seconds < 1),
    ),
  );
  await settings.waitFor();
  const openAnimations = () =>
    settings.getByRole("button", { name: /^Return animation,/ }).click();
  const picker = page.getByRole("dialog", {
    name: "Return animation",
    exact: true,
  });
  const pick = (name) =>
    picker.getByRole("button", { name, exact: true }).click();
  const reduce = page.getByRole("switch", {
    name: "Reduce motion",
    exact: true,
  });
  await openAnimations();
  await pick("Zoom");
  const sample = picker.locator(".motion-sample > *");
  await settle(sample);
  await pick("Replay");
  assert.equal(
    await sample.evaluateAll(
      (parts) =>
        parts.filter((el) =>
          el
            .getAnimations()
            .some((a) =>
              a.effect.getKeyframes()[0].transform?.includes("scale"),
            ),
        ).length,
    ),
    4,
  );
  await pick("Cancel");
  assert.equal((await prefs()).ambient.returnAnimation, "Fade");
  // Record each effect at the point the Hub becomes visible, before short
  // transitions can finish on a busy runner.
  await page.evaluate(() => {
    const app = document.querySelector(".app");
    new MutationObserver(() => {
      if (app.hasAttribute("data-ambient")) return;
      const parts = app.querySelectorAll(
        ":scope > :is(.titlebar,.rail,main,.dock)",
      );
      window.wakeEffects = [...parts].flatMap((part) =>
        part.getAnimations().map((animation) => ({
          first: animation.effect.getKeyframes()[0],
          count: animation.effect.getKeyframes().length,
          delay: animation.effect.getTiming().delay,
        })),
      );
    }).observe(app, { attributes: true, attributeFilter: ["data-ambient"] });
  });
  const wakeEffects = () => page.evaluate(() => window.wakeEffects);
  for (const name of [
    "Slide up",
    "Zoom",
    "Edges",
    "Cascade",
    "Wipe",
    "None",
    "Bounce",
  ]) {
    await openAnimations();
    await pick(name);
    if (name === "Edges" && process.env.MAKIHUB_PREVIEW) {
      await settle(sample);
      await shot("picker");
    }
    await pick("Apply");
    assert.equal((await prefs()).ambient.returnAnimation, name);
    await style("Preview");
    await enter();
    // Exercise both an interrupted entry and a fully hidden Hub.
    if (name !== "Slide up") await settle(surfaces);
    if (name === "Cascade") await page.mouse.click(75, 75);
    else await page.keyboard.press("Escape");
    await absent();
    const effects = await wakeEffects();
    assert.equal(effects.length, name === "None" ? 0 : 4, name);
    if (name === "Slide up")
      assert.match(effects[0].first.transform, /translateY/);
    if (name === "Zoom") assert.match(effects[0].first.transform, /scale/);
    if (name === "Edges")
      assert.equal(new Set(effects.map((e) => e.first.translate)).size, 4);
    if (name === "Cascade")
      assert.deepEqual(
        effects.map((e) => e.delay),
        [0, 65, 130, 195],
      );
    if (name === "Wipe") assert.match(effects[0].first.clipPath, /inset/);
    if (name === "Bounce") assert.equal(effects[0].count, 4);
    await settle(surfaces);
    assert.ok(
      await surfaces.evaluateAll((parts) =>
        parts.every((part) => {
          const style = getComputedStyle(part);
          return (
            style.opacity === "1" &&
            style.visibility === "visible" &&
            style.transform === "none" &&
            style.clipPath === "none" &&
            style.translate === "none"
          );
        }),
      ),
      name,
    );
  }
  await reduce.click();
  await style("Preview");
  await enter();
  await page.keyboard.press("Escape");
  await absent();
  assert.deepEqual(await wakeEffects(), []);
  assert.equal(
    await page.locator("main").evaluate((el) => getComputedStyle(el).opacity),
    "1",
  );
  assert.equal(
    await page
      .locator("main")
      .evaluate((el) => getComputedStyle(el).transitionDuration),
    "0s",
  );
  await reduce.click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => {
    const lib = JSON.parse(localStorage.getItem("makihub"));
    const canvas = document.createElement("canvas");
    canvas.getContext("2d").fillRect(0, 0, 300, 150);
    Object.assign(lib.prefs, {
      slides: [lib.prefs.wallpaper, canvas.toDataURL()],
      slideMinutes: 1,
      dynamicTheme: "Time",
      scale: 120,
    });
    localStorage.setItem("makihub", JSON.stringify(lib));
  });
  await page.setViewportSize({ width: 920, height: 660 });
  await page.reload();
  await nav("Settings");
  await settings.waitFor();
  await settings.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await shot("small");
  assert.equal((await prefs()).ambient.style, "Cinematic");
  assert.equal((await prefs()).ambient.returnAnimation, "Bounce");
  await openAnimations();
  await picker.getByText(/Reduce motion is on/).waitFor();
  await shot("picker-small");
  assert.ok(await picker.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
  await pick("Cancel");
  await style("Preview");
  await enter();
  const photo = () => page.locator(".app>.wallpaper").getAttribute("src");
  const first = await photo();
  await tick(61000);
  assert.notEqual(await photo(), first);
  await page.keyboard.press("Enter");
  await toggle("Rotate slideshow photos");
  await style("Preview");
  await enter();
  const still = await photo();
  await tick(61000);
  assert.equal(await photo(), still);
  await page.keyboard.press("Escape");
  // Make a short, silent video locally. No media or accounts are needed.
  await page.getByLabel("Dynamic theme").selectOption("");
  await page.locator('input[accept*="video/webm"]').evaluate(async (input) => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = 320;
    canvas.height = 180;
    document.body.appendChild(canvas);
    const stream = canvas.captureStream(0);
    const rec = new MediaRecorder(stream, {
      mimeType: "video/webm;codecs=vp8",
    });
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const complete = new Promise((resolve) => (rec.onstop = resolve));
    rec.start();
    for (const color of ["#435", "#643", "#865", "#986"]) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 320, 180);
      stream.getVideoTracks()[0].requestFrame();
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    rec.stop();
    canvas.remove();
    await complete;
    stream.getTracks().forEach((t) => t.stop());
    const dt = new DataTransfer();
    dt.items.add(new File(chunks, "test.webm", { type: "video/webm" }));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const video = page.locator("video.wallpaper");
  await page.waitForFunction(
    () => document.querySelector("video.wallpaper")?.readyState >= 2,
  );
  const url = await video.getAttribute("src");
  await style("Preview");
  await enter();
  assert.equal(await video.getAttribute("src"), url);
  assert.ok(await video.evaluate((el) => el.muted && !el.paused));
  const hidden = async (value) =>
    page.evaluate((v) => {
      Object.defineProperty(document, "hidden", {
        value: v,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, value);
  await hidden(true);
  await page.waitForFunction(
    () => document.querySelector("video.wallpaper")?.paused,
  );
  await hidden(false);
  await page.waitForFunction(
    () => !document.querySelector("video.wallpaper")?.paused,
  );
  await page.mouse.click(300, 200);
  await hidden(true);
  await tick(31000);
  await absent();
  await hidden(false);
  await tick(15000);
  await absent();
  assert.deepEqual(errors, []);
  console.log(
    "Ambient styles, return animations, timers, wake isolation, focus, weather, music, slides and persistence passed.",
  );
} finally {
  await browser?.close();
  await server.close();
}
