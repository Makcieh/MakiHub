import test from "node:test";
import assert from "node:assert/strict";
import { checkRelease, newerRelease } from "../src/lib/releases.ts";
import { schema, defaults } from "../src/lib/model.ts";
import { readFileSync } from "node:fs";

test("Fresh profiles start anonymously and existing profiles skip setup", () => {
  const fresh = schema.parse(defaults);
  assert.equal(fresh.prefs.name, "");
  assert.equal(fresh.prefs.setupPending, true);
  assert.ok(!fresh.prefs.checkUpdates);
  delete fresh.prefs.setupPending;
  fresh.prefs.name = "Alex";
  const saved = schema.parse(fresh);
  assert.equal(saved.prefs.name, "Alex");
  assert.equal(saved.prefs.setupPending, undefined);
  assert.deepEqual(saved.projects, []);
});
test("Release comparisons are numeric and only accept stable version tags", () => {
  assert.equal(newerRelease("1.9.0", "v1.10.0"), true);
  assert.equal(newerRelease("1.0.1", "1.0.1"), false);
  assert.equal(newerRelease("2.0.0", "v1.9.9"), false);
  for (const tag of ["v2.1.0-beta.1", "1.0", "https://invalid.test", ""])
    assert.throws(() => newerRelease("1.0.0", tag));
});
test("Update checks disclose no profile data and only use fixed URLs", async () => {
  const result = await checkRelease("1.0.0", async (url, options) => {
    assert.equal(
      url,
      "https://api.github.com/repos/Makcieh/MakiHub/releases/latest",
    );
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
    return Response.json({
      tag_name: "v1.1.1",
      html_url: "https://invalid.test",
    });
  });
  assert.equal(result, "MakiHub v1.1.1 is available.");
  assert.match(
    await checkRelease(
      "1.0.0",
      async () => new Response(null, { status: 404 }),
    ),
    /No public/,
  );
  await assert.rejects(
    checkRelease("1.0.0", async () => new Response(null, { status: 403 })),
  );
  await assert.rejects(
    checkRelease("1.0.0", async () =>
      Response.json({ tag_name: "v2.0.0", draft: true }),
    ),
  );
});
test("Release metadata matches across the app and installer", () => {
  const json = (file) => JSON.parse(readFileSync(file, "utf8"));
  const config = json("src-tauri/tauri.conf.json");
  assert.equal(config.version, json("package.json").version);
  assert.equal(
    config.version,
    readFileSync("src-tauri/Cargo.toml", "utf8").match(
      /^version\s*=\s*"([^"]+)"/m,
    )[1],
  );
  assert.equal(config.app.windows[0].shadow, false);
  assert.ok(config.bundle.active && config.bundle.targets.includes("nsis"));
});
