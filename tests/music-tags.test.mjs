import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTags, localTags } from "../src/features/music/metadata.ts";
test("bounded MP3 tags and filename fallback", async () => {
  const tag = new Uint8Array(25);
  tag.set([
    73, 68, 51, 3, 0, 0, 0, 0, 0, 15, 84, 65, 76, 66, 0, 0, 0, 5, 0, 0, 3, 84,
    101, 115, 116,
  ]);
  assert.equal(parseTags(tag.buffer).album, "Test");
  assert.deepEqual(parseTags(tag.slice(0, 21).buffer), {});
  assert.deepEqual(
    await localTags(new File([], "Performer - Album - Title.wav")),
    { artist: "Performer", album: "Album", title: "Title" },
  );
});
test("FLAC comment tags", () => {
  const field = new TextEncoder().encode("ALBUM=Glass");
  const file = new Uint8Array(20 + field.length);
  file.set([
    102,
    76,
    97,
    67,
    132,
    0,
    0,
    12 + field.length,
    0,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    field.length,
    0,
    0,
    0,
  ]);
  file.set(field, 20);
  assert.equal(parseTags(file.buffer).album, "Glass");
});
