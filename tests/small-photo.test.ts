import { test } from "node:test";
import assert from "node:assert/strict";
import { SMALL_PHOTO_MAX_BYTES, SMALL_PHOTO_MAX_OUTPUT_BYTES, smallPhotoPath, smallPhotoResponse, smallPhotoWidth } from "../lib/small-photo.ts";

const path = "2026-12-06/abc.jpg";
const okFetch = (body: Uint8Array = new Uint8Array([1, 2, 3]), headers = {}) =>
  (async () => new Response(new Uint8Array(body).buffer, { headers: { "content-type": "image/jpeg", ...headers } })) as typeof fetch;
const resize = async () => Buffer.from([82, 73, 70, 70]);

test("small route accepts fixed widths and canonical segments only", () => {
  assert.equal(smallPhotoPath(["2026-12-06", "abc.jpg"], "400"), path);
  assert.equal(smallPhotoPath(["2026-12-06", "abc.jpg"], "800"), path);
  for (const width of [null, "401", "0800", "-1", "400.0"]) assert.equal(smallPhotoPath(["abc.jpg"], width), null);
  for (const parts of [["x".repeat(129) + ".jpg"], ["a".repeat(500), "b".repeat(20) + ".jpg"], ["..", "x.jpg"], [".", "x.jpg"], ["a%2fb.jpg"], ["a?x=1"], ["a\\b.jpg"], ["", "x.jpg"], ["a", "../x.jpg"]]) {
    assert.equal(smallPhotoPath(parts, "400"), null, parts.join("/"));
  }
});

test("success returns resized WebP with immutable cache", async () => {
  let widthSeen = 0;
  const result = await smallPhotoResponse(path, 400, okFetch(), async (input, width) => {
    assert.equal(input.length, 3);
    widthSeen = width;
    return resize();
  });
  assert.equal(widthSeen, 400);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("content-type"), "image/webp");
  assert.match(result.headers.get("cache-control") ?? "", /immutable/);
  assert.equal((await result.arrayBuffer()).byteLength, 4);
});

test("oversize headers and streams fall back without resizing", async () => {
  let calls = 0;
  const processor = async () => { calls++; return Buffer.from([1]); };
  const cases = [
    okFetch(new Uint8Array([1]), { "content-length": String(SMALL_PHOTO_MAX_BYTES + 1) }),
    okFetch(new Uint8Array(SMALL_PHOTO_MAX_BYTES + 1)),
  ];
  for (const fetcher of cases) {
    const response = await smallPhotoResponse(path, 800, fetcher, processor);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/img/" + path);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  assert.equal(calls, 0);
});

test("upstream, resize, and invalid path errors never redirect to another host", async () => {
  const failingFetch = (async () => { throw new Error("timeout"); }) as typeof fetch;
  const failingResize = async () => { throw new Error("bad pixels"); };
  for (const [target, fetcher, processor] of [
    [path, failingFetch, resize],
    [path, okFetch(), failingResize],
    [path, okFetch(new Uint8Array([1]), { "content-type": "text/html" }), resize],
  ] as const) {
    const response = await smallPhotoResponse(target, 400, fetcher, processor);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/img/" + path);
  }
  const invalid = await smallPhotoResponse("../bad.jpg", 400, okFetch(), resize);
  assert.equal(invalid.status, 404);
});

test("fetch rejects redirects, and output cannot exceed its bound", async () => {
  const rejectingFetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    assert.match(String(url), /product-images/);
    assert.equal(init?.redirect, "error");
    throw new Error("redirect rejected");
  }) as typeof fetch;
  const redirected = await smallPhotoResponse(path, 400, rejectingFetch, resize);
  assert.equal(redirected.status, 302);
  assert.equal(redirected.headers.get("location"), "/img/" + path);

  const tooLarge = await smallPhotoResponse(path, 400, okFetch(), async () => Buffer.alloc(SMALL_PHOTO_MAX_OUTPUT_BYTES + 1));
  assert.equal(tooLarge.status, 302);
  assert.equal(tooLarge.headers.get("cache-control"), "no-store");
});

test("only the two exact size queries are accepted", () => {
  assert.equal(smallPhotoWidth("?w=400"), "400");
  assert.equal(smallPhotoWidth("?w=800"), "800");
  for (const search of ["", "?w=401", "?w=400&x=1", "?x=1&w=400", "?w=400&w=800", "?w=%3400"]) assert.equal(smallPhotoWidth(search), null, search);
});

test("a missing photo is cached briefly, an outage is not", async () => {
  for (const [status, cache] of [[400, /s-maxage=300/], [404, /s-maxage=300/], [500, /^no-store$/]] as const) {
    const response = await smallPhotoResponse(path, 400, (async () => new Response("x", { status })) as typeof fetch, resize);
    assert.equal(response.status, 302);
    assert.match(response.headers.get("cache-control") ?? "", cache);
  }
});

test("the email card query gives a JPEG, and only in that exact form", async () => {
  assert.equal(smallPhotoWidth("?w=600&f=jpg"), "600");
  assert.equal(smallPhotoPath(["2026-12-06", "abc.jpg"], "600"), path);
  for (const search of ["?w=600", "?f=jpg&w=600", "?w=600&f=webp", "?w=600&f=jpg&x=1", "?w=400&f=jpg", "?w=800&f=jpg"]) assert.equal(smallPhotoWidth(search), null, search);
  let widthSeen = 0;
  const result = await smallPhotoResponse(path, 600, okFetch(), async (_input, width) => { widthSeen = width; return resize(); });
  assert.equal(widthSeen, 600);
  assert.equal(result.headers.get("content-type"), "image/jpeg");
  assert.match(result.headers.get("cache-control") ?? "", /immutable/);
});
