import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  detectedGame,
  installedArtwork,
  gameArt,
  reconcileGames,
  schema,
  visibleGames,
} from "../src/lib/model.ts";

const steam = {
  name: "Library game",
  platform: "Steam",
  target: "steam://rungameid/123",
  kind: "uri",
  source: "steam:123",
  art: "cached artwork",
};
const minecraft = {
  name: "Minecraft Launcher",
  platform: "Minecraft",
  target: "Example!Minecraft",
  kind: "app",
  source: "app:Example!Minecraft",
  art: "",
};
const installed = new Map([
  [steam.source, steam.art],
  [minecraft.source, ""],
]);

test("statistics icons are separate from full covers and saved games", () => {
  const found = detectedGame.parse({ ...steam, icon: "square Steam icon" });
  const [game] = reconcileGames([], [found]);
  const art = installedArtwork([found]);
  assert.equal(gameArt(game, art), steam.art);
  assert.equal(gameArt(game, art, true), found.icon);
  assert.equal(gameArt({ ...game, source: undefined }, art, true), found.icon);
  assert.equal(gameArt(game, installedArtwork([steam]), true), "");
  assert.equal("icon" in game, false);
});
test("rescan updates paths without overwriting pins, favorite, history or user covers", () => {
  const [g] = reconcileGames([], [steam]);
  const edited = {
    ...g,
    name: "Custom name",
    cover: "https://example.com/art.jpg",
    favorite: true,
    pinned: true,
    playCount: 2,
    lastPlayed: 100,
  };
  const scanned = reconcileGames([edited], [steam, steam, minecraft]);
  assert.equal(scanned.length, 2);
  assert.deepEqual(scanned[0], edited);
  assert.equal("art" in scanned[1], false);
  assert.deepEqual(
    schema.parse({ ...defaults, games: scanned }).games,
    scanned,
  );
  const changed = reconcileGames(scanned, [
    { ...steam, target: "steam://run/123" },
  ]);
  assert.equal(changed[0].target, "steam://run/123");
  assert.equal(changed[0].id, g.id);
});
test("the same target cannot replace or duplicate a manual entry", () => {
  const [g] = reconcileGames([], [steam]);
  const manual = {
    ...g,
    source: undefined,
    target: "steam://run/123/",
    name: "Steam favorite",
  };
  assert.deepEqual(reconcileGames([manual], [steam]), [manual]);
  assert.deepEqual(visibleGames([manual, g], installed), [manual]);
});
test("offline volumes, hidden games and reconnected libraries", () => {
  const games = reconcileGames([], [steam, minecraft]);
  const withHidden = [games[0], { ...games[1], hidden: true }];
  assert.deepEqual(visibleGames(withHidden, new Map()), []);
  assert.deepEqual(
    visibleGames(reconcileGames(withHidden, [steam, minecraft]), installed),
    [games[0]],
  );
  assert.deepEqual(visibleGames(games, installed), games);
});
test("automatic artwork also reaches matching manual entries, without replacing custom covers", () => {
  const entry = { ...minecraft, art: "data:image/png;base64,AA==" };
  const found = [steam, entry];
  const art = installedArtwork(found);
  const [game, windows] = reconcileGames([], found);
  const manual = {
    ...game,
    source: undefined,
    target: "steam://run/123/",
    cover: "https://example.com/custom.jpg",
  };
  assert.equal(gameArt(manual, art), steam.art);
  assert.equal(manual.cover, "https://example.com/custom.jpg");
  assert.equal(gameArt(windows, art), entry.art);
  assert.equal(gameArt({ ...windows, source: undefined }, art), entry.art);
  assert.equal(gameArt(game, null), "");
  assert.equal(gameArt(windows, installedArtwork([steam])), "");
});
test("scanner payload must match supported platforms and launch types", () => {
  assert.deepEqual(detectedGame.array().parse([steam, minecraft]), [
    steam,
    minecraft,
  ]);
  assert.equal(
    detectedGame.safeParse({ ...steam, kind: "script" }).success,
    false,
  );
  assert.equal(detectedGame.safeParse({ ...steam, target: "" }).success, false);
});
