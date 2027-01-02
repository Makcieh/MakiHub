import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { defaults, schema } from "../src/lib/model.ts";
import { shiftDay } from "../src/lib/plan.ts";

const server = await preview({
  preview: { host: "127.0.0.1", port: 0, open: false },
});
let browser;
try {
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1240, height: 820 },
    reducedMotion: "reduce",
    timezoneId: "Asia/Manila",
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.setDefaultTimeout(7000);
  const day = "2027-01-02";
  const dates = (n, done) =>
    Array.from({ length: n }, (_, i) => shiftDay(day, -i - (done ? 0 : 1)));
  const sample = {
    ...defaults,
    prefs: { ...defaults.prefs, setupPending: false, startPage: "Tasks" },
    habits: [],
  };
  const routines = {
    ...sample,
    habitGroups: [
      {
        id: "first",
        name: "Before work",
        from: "04:00",
        until: "06:00",
        dates: dates(12, true),
      },
      { id: "second", name: "Move & recharge", dates: dates(4, false) },
      {
        id: "last",
        name: "Wind down",
        from: "20:00",
        until: "22:00",
        dates: dates(8, false),
      },
    ],
    habits: [
      ["Drink water", "first"],
      ["Stretch for 10 minutes", "first"],
      ["Plan the day", "first"],
      ["Go for a walk", "second"],
      ["Take a screen break", "second"],
      ["Practice guitar", "last"],
      ["Write in my journal", "last"],
      ["Prepare for tomorrow", "last"],
    ].map(([name, groupId], i) => ({ id: "h" + i, name, groupId, dates: [] })),
  };
  const open = async () =>
    page.getByRole("button", { name: "Habits", exact: true }).click();
  const load = async (lib) => {
    await page.evaluate(
      (data) => localStorage.setItem("makihub", JSON.stringify(data)),
      lib,
    );
    await page.reload();
    await open();
  };
  const click = async (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const read = async () =>
    schema.parse(
      await page.evaluate(() => JSON.parse(localStorage.getItem("makihub"))),
    );
  const shot = async (name) => {
    if (process.env.MAKIHUB_PREVIEW) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: ".tools/habit-" + name + ".png",
        animations: "disabled",
      });
    }
  };
  const fits = async () =>
    assert.deepEqual(
      await page.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            "main,.habit-group,.habit-item,.habit-overview,.habit-groups",
          ),
        )
          .filter((x) => x.scrollWidth > x.clientWidth + 1)
          .map((x) => x.className),
      ),
      [],
    );
  await page.clock.setFixedTime(new Date(day + "T08:30:00+08:00"));
  await page.route("https://**/*", (route) => route.abort());
  await page.goto(server.resolvedUrls.local[0]);
  await page.getByRole("button", { name: "Use defaults" }).waitFor();
  await load(sample);
  await page.getByText("Create your first habit group").waitFor();
  assert.equal(await page.locator(".habit-group").count(), 0);
  await shot("empty");
  const toggleTime = () =>
    page.getByRole("switch", { name: "Set a time window" }).click();
  const names = () => page.getByLabel("Habits · one per line (optional)");
  const card = (name) => page.getByRole("region", { name, exact: true });
  await click("New group");
  await page.getByLabel("Group name").fill("Before work");
  await names().fill("Drink water\nStretch\nPlan the day");
  await toggleTime();
  await page.getByLabel("Starts").fill("04:00");
  await page.getByLabel("Ends").fill("04:00");
  await page.getByRole("alert").waitFor();
  assert.ok(
    await page.getByRole("button", { name: "Create group" }).isDisabled(),
  );
  await page.getByLabel("Ends").fill("06:00");
  await shot("dialog");
  await click("Create group");
  await card("Before work").waitFor();
  assert.equal(await page.locator(".habit-item").count(), 3);
  assert.equal(await page.locator(".habit-group [aria-pressed]").count(), 1);
  await shot("one");
  await click("Check in Before work");
  await page.getByText("1 of 1 done").waitFor();
  const saved = await read();
  const early = saved.habitGroups[0];
  assert.deepEqual(early.dates, [day]);
  assert.ok(
    saved.habits.every((h) => h.groupId === early.id && h.dates.length === 0),
  );
  await page.reload();
  await open();
  await click("Undo check-in for Before work");
  assert.deepEqual((await read()).habitGroups[0].dates, []);
  await click("New group");
  await page.getByLabel("Group name").fill("Free time");
  await click("Create group");
  await card("Free time").waitFor();
  assert.equal((await read()).habitGroups[1].from, undefined);
  const quick = page.getByLabel("New habit in Free time");
  await quick.fill("Read");
  await quick.press("Enter");
  await click("Check in Free time");
  await card("Before work")
    .getByText("Stretch", { exact: true })
    .dragTo(card("Free time"));
  await card("Free time").getByText("Stretch", { exact: true }).waitFor();
  assert.deepEqual(
    (await read()).habitGroups.map((g) => g.dates),
    [[], [day]],
  );
  await click("Edit habit Drink water");
  await page
    .getByRole("combobox", { name: "Group", exact: true })
    .selectOption({ index: 2 });
  await click("Save changes");
  await card("Free time").getByText("Drink water", { exact: true }).waitFor();
  await click("Edit group Free time");
  await page.getByLabel("Group name").fill("Recharge");
  await click("Save changes");
  await page
    .getByRole("button", { name: "Undo check-in for Recharge" })
    .waitFor();
  await click("Edit group Recharge");
  await click("Remove group Recharge");
  await click("Remove group");
  await card("Ungrouped habits").getByText("Read", { exact: true }).waitFor();
  assert.equal((await read()).habits.length, 4);
  await click("New habit");
  await page.getByLabel("Habit name").fill("Tea");
  await click("Add habit");
  await click("Edit habit Tea");
  await click("Remove Tea");
  await click("Remove");
  assert.ok(!(await read()).habits.some((h) => h.name === "Tea"));
  await page.clock.setFixedTime(new Date(day + "T05:00:00+08:00"));
  await load(routines);
  await page.getByText("1 of 3 done").waitFor();
  assert.equal(
    await page.locator(".habit-group[data-current]").getAttribute("aria-label"),
    "Before work",
  );
  await fits();
  await shot("day");
  await page.setViewportSize({ width: 920, height: 660 });
  await load({
    ...routines,
    prefs: { ...sample.prefs, light: true, scale: 120, mode: "Work" },
  });
  await fits();
  await shot("small");
  await page.getByRole("navigation").getByText("Home", { exact: true }).click();
  const widget = page.locator(".widget-Habits");
  await widget.scrollIntoViewIfNeeded();
  assert.equal(await widget.locator(".habit-item").count(), 0);
  await widget
    .getByRole("button", { name: "Check in Move & recharge" })
    .click();
  assert.ok((await read()).habitGroups[1].dates.includes(day));
  await fits();
  await shot("home");
  await page.setViewportSize({ width: 1240, height: 820 });
  await load({
    ...sample,
    habits: [{ id: "legacy", name: "Journal", dates: dates(5, false) }],
  });
  await click("New group");
  await page.getByLabel("Group name").fill("Quiet time");
  await click("Create group");
  await card("Quiet time").getByText("Journal").waitFor();
  await click("Check in Quiet time");
  assert.equal((await read()).habitGroups[0].dates.length, 6);
  // A direct launch opens Habits once, preserving the saved startup page.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("makihub"));
    saved.prefs.startPage = "Home";
    localStorage.setItem("makihub", JSON.stringify(saved));
  });
  await page.goto(server.resolvedUrls.local[0] + "index.html#habits");
  await page.getByText("Top streak", { exact: true }).waitFor();
  assert.equal((await read()).prefs.startPage, "Home");
  await page.reload();
  await page.locator(".welcome").waitFor();
  await page
    .getByRole("navigation")
    .getByText("Tasks", { exact: true })
    .click();
  await page.getByLabel("Quick task").waitFor();
  // Exercise sharing on two simulated desktops without reading personal files.
  await page.addInitScript(() => {
    window.isTauri = true;
    window.__TAURI_INTERNALS__ = {
      metadata: {
        currentWindow: { label: "main" },
        currentWebview: { label: "main" },
      },
      transformCallback: () => 1,
      invoke: async (cmd, args) => {
        if (cmd === "backups") return [];
        if (cmd === "windows_startup" || cmd === "has_token") return false;
        if (cmd === "load_data") return localStorage.getItem("makihub");
        if (cmd === "save_data") localStorage.setItem("makihub", args.data);
        if (cmd === "running_games" || cmd === "scan_installed_games")
          return [];
        if (cmd === "export_backup" && args.shared) {
          sessionStorage.setItem("copy", args.data);
          return true;
        }
        if (cmd === "import_backup") return sessionStorage.getItem("copy");
      },
    };
  });
  const settings = async (lib) => {
    await page.evaluate(
      (d) => localStorage.setItem("makihub", JSON.stringify(d)),
      lib,
    );
    await page.reload();
    await page
      .getByRole("navigation")
      .getByText("Settings", { exact: true })
      .click();
  };
  await settings(saved);
  await click("Save shared copy");
  await page.getByText("Shared copy saved", { exact: true }).waitFor();
  await settings({ ...sample, habits: [] });
  await click("Merge shared copy");
  await click("Merge");
  await page.getByText("Shared copy merged", { exact: true }).waitFor();
  const merged = await read();
  assert.deepEqual(
    merged.habitGroups.find((g) => g.id === early.id),
    early,
  );
  assert.deepEqual(merged.habits[0], saved.habits[0]);
  assert.deepEqual(errors, []);
  console.log(
    "Custom groups, group check-ins and undo, edit, drag, legacy history, Home, direct launch and shared copies passed.",
  );
} finally {
  await browser?.close();
  await server.close();
}
