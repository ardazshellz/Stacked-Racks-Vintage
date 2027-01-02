import { test } from "node:test";
import assert from "node:assert/strict";
import { keptPhoto } from "../lib/kept-photo.ts";

/** Like the real cache: a thrown error is never stored. */
function memory() {
  let stored: string | undefined;
  return async <T>(make: () => Promise<T>): Promise<T> => JSON.parse(stored ??= JSON.stringify(await make()));
}
const bytes = new Uint8Array([0, 255, 128, 10]);
const photo = () => new Response(bytes, { headers: { "content-type": "image/webp", "cache-control": "public, immutable" } });

test("a finished photo is made once and comes back byte for byte with its headers", async () => {
  const keep = memory();
  let made = 0;
  for (let i = 0; i < 3; i++) {
    const response = await keptPhoto(async () => { made++; return photo(); }, keep);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/webp");
    assert.equal(response.headers.get("cache-control"), "public, immutable");
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
  }
  assert.equal(made, 1);
});

test("a failed photo is passed on unchanged, never kept, and tried again", async () => {
  const keep = memory();
  let made = 0;
  const first = await keptPhoto(async () => { made++; return new Response(null, { status: 302, headers: { location: "/img/a.jpg", "cache-control": "no-store" } }); }, keep);
  assert.deepEqual([first.status, first.headers.get("location"), first.headers.get("cache-control"), made], [302, "/img/a.jpg", "no-store", 1]);
  assert.equal((await keptPhoto(async () => photo(), keep)).status, 200);
});

test("a broken cache still gives the photo", async () => {
  const response = await keptPhoto(async () => photo(), async () => { throw new Error("cache paused"); });
  assert.equal(response.status, 200);
});
