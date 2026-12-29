import test from "node:test";
import assert from "node:assert/strict";
import {
  parseYoutube,
  defaults,
  web,
  schema,
  moveQueue,
  mergeProjects,
  accents,
} from "../src/lib/model.ts";
test("startup preferences preserve older libraries and reject unknown pages", () => {
  const old = structuredClone(defaults);
  delete old.prefs.startPage;
  delete old.prefs.startInTray;
  const migrated = schema.parse(old);
  assert.equal(migrated.prefs.startInTray, false);
  assert.equal(migrated.prefs.startPage, "Home");
  for (const startPage of ["Home", "Games", "Music", "Projects", "Tasks"]) {
    const prefs = { ...defaults.prefs, startPage, startInTray: true };
    assert.deepEqual(schema.parse({ ...defaults, prefs }).prefs, prefs);
  }
  assert.equal(
    schema.safeParse({
      ...defaults,
      prefs: { ...defaults.prefs, startPage: "Unknown" },
    }).success,
    false,
  );
});
test("video links, IDs, and playlists", () => {
  const id = "abc12345678";
  for (const link of [
    id,
    "https://www.youtube.com/watch?v=" + id,
    "youtu.be/" + id + "?t=12",
    "music.youtube.com/watch?v=" + id,
    "youtube.com/shorts/" + id,
  ])
    assert.deepEqual(parseYoutube(link), { video: id });
  assert.deepEqual(
    parseYoutube("https://www.youtube.com/playlist?list=PL_A-52"),
    { list: "PL_A-52" },
  );
  for (const bad of [
    "https://notyoutube.com/watch?v=" + id,
    "https://youtube.com.evil/watch?v=" + id,
    "file:///id",
    "",
    "youtu.be/abcd",
  ])
    assert.equal(parseYoutube(bad), null);
});
test("round trip preferences, media, games and projects", () => {
  const track = { title: "Example", artist: "Test", video: "abc12345678" };
  const data = {
    ...defaults,
    queue: [track],
    liked: [track],
    playlists: [{ name: "List", id: "a", tracks: [track] }],
    games: [
      {
        id: "g",
        name: "Minecraft",
        platform: "Minecraft",
        target: "minecraft://",
        kind: "uri",
        cover: "data:image/png;base64,AA==",
        args: "",
        playCount: 1,
        lastPlayed: 1,
        pinned: true,
        favorite: false,
      },
    ],
    projects: [
      {
        id: "p",
        name: "test",
        url: "https://app.pages.dev",
        category: "Tool",
        repo: "",
        description: "Example",
        pinned: true,
      },
    ],
  };
  for (const accent of Object.keys(accents)) {
    const lib = { ...data, prefs: { ...defaults.prefs, accent } };
    assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(lib))), lib);
  }
  assert.equal(schema.safeParse({ ...data, index: 1 }).success, false);
  assert.equal(
    schema.safeParse({ ...data, games: [...data.games, ...data.games] })
      .success,
    false,
  );
  assert.equal(schema.safeParse({ ...data, version: 2 }).success, false);
  assert.equal("token" in schema.parse({ ...data, token: "ignored" }), false);
});
test("URLs are limited to HTTP(S) without credentials", () => {
  for (const bad of [
    "javascript:alert(1)",
    "file:///C:/",
    "https://u:p@host.test",
    "//site.test",
  ])
    assert.equal(web(bad), false);
  assert.equal(web("https://example.com"), true);
});
test("queue moves preserve the playing occurrence even with duplicates", () => {
  const a = { video: "a" },
    b = { video: "b" };
  const queue = [a, b, a];
  assert.deepEqual(moveQueue({ queue, index: 2 }, 0, 2), {
    queue: [b, a, a],
    index: 1,
  });
  assert.deepEqual(moveQueue({ queue, index: 0 }, 0, 2), {
    queue: [b, a, a],
    index: 2,
  });
});
test("Cloudflare refresh merges metadata, preserving user edits", () => {
  const source = {
    name: "Auto",
    sourceId: "account/pages/site",
    url: "https://app.pages.dev",
    deployment: "Pages 1",
  };
  const first = mergeProjects([], [source]);
  const custom = {
    ...first[0],
    name: "Dashboard",
    pinned: true,
    url: "https://custom.example",
  };
  const synced = mergeProjects(
    [custom],
    [{ ...source, deployment: "Pages 2" }],
  );
  assert.deepEqual(synced, [{ ...custom, deployment: "Pages 2" }]);
  assert.equal(
    mergeProjects(first, [{ ...source, url: source.url + "/" }]).length,
    1,
  );
});
