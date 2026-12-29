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
    viewport: { width: 920, height: 660 },
    reducedMotion: "reduce",
  });
  const errors = [];
  let requests = 0;
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("https://api.github.com/**", (route) => {
    requests++;
    return route.fulfill({ json: { tag_name: "v4.1.0" } });
  });
  await page.goto(server.resolvedUrls.local[0]);
  const welcome = page.getByRole("dialog", { name: "Welcome to MakiHub" });
  await welcome.waitFor();
  const button = (name) => welcome.getByRole("button", { name, exact: true });
  await button("Lagoon").click();
  await button("Projects").click();
  await welcome.getByRole("textbox").fill("Alex");
  await button("Open dashboard").click();
  await page.locator('.app[data-theme="Lagoon"][data-mode="Work"]').waitFor();
  await page.reload();
  await page.getByRole("heading", { name: /Alex/ }).waitFor();
  assert.equal(await welcome.count(), 0);
  await page.getByRole("navigation").getByText("Settings").click();
  assert.equal(requests, 0);
  await page.getByRole("button", { name: "Check for updates" }).click();
  await page.getByText("MakiHub v4.1.0 is available.").waitFor();
  assert.equal(requests, 1);
  const fresh = await browser.newPage();
  await fresh.goto(server.resolvedUrls.local[0]);
  await fresh.getByRole("button", { name: "Use defaults" }).click();
  await fresh.reload();
  await fresh.locator(".welcome h1").waitFor();
  assert.equal(await fresh.getByRole("dialog").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "First run, preferences, skip, reload and a simulated GitHub update passed.",
  );
} finally {
  await browser?.close();
  await server.close();
}
