import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { EARLY_PRODUCTS_SCRIPT, loadMenu, loadProducts } from "../lib/live-catalogue.ts";

// A real local server, so a dropped connection is a real dropped connection.
let reply: { status?: number; body: string; cut?: boolean };
const realFetch = globalThis.fetch;
const server = createServer((_, res) => {
  res.writeHead(reply.status ?? 200, { "content-type": "application/json", "content-length": Buffer.byteLength(reply.body) });
  if (!reply.cut) return res.end(reply.body);
  res.write(reply.body.slice(0, reply.body.length / 2), () => setTimeout(() => res.destroy(), 20));
});
before(async () => {
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  globalThis.fetch = (url, init) => realFetch(base + String(url), init);
});
after(() => { globalThis.fetch = realFetch; server.close(); });

test("a good reply is used, including a shop with nothing left", async () => {
  reply = { body: JSON.stringify({ products: [{ id: "1" }] }) };
  assert.deepEqual(await loadProducts(), [{ id: "1" }]);
  reply = { body: JSON.stringify({ products: [] }) };
  assert.deepEqual(await loadProducts(), []);
  reply = { body: JSON.stringify([{ label: "New In", href: "/shop?new=true", groups: [] }]) };
  assert.equal((await loadMenu())?.length, 1);
});

test("a download that breaks off halfway changes nothing", async () => {
  reply = { body: JSON.stringify({ products: [{ id: "1" }, { id: "2" }] }), cut: true };
  assert.equal(await loadProducts(), null);
  assert.equal(await loadMenu(), null);
});

test("a database failure is not read as an empty shop or menu", async () => {
  reply = { body: JSON.stringify({ products: [], databaseReady: false }) };
  assert.equal(await loadProducts(), null);
  reply = { status: 503, body: JSON.stringify({ error: "Menu unavailable" }) };
  assert.equal(await loadMenu(), null);
});

test("the home page's early download is used once, and a failed one is not fatal", async () => {
  reply = { body: JSON.stringify({ products: [{ id: "early" }] }) };
  (0, eval)(EARLY_PRODUCTS_SCRIPT);
  await globalThis.srEarlyProducts;
  reply = { body: JSON.stringify({ products: [{ id: "later" }] }) };
  assert.deepEqual(await loadProducts(), [{ id: "early" }]);
  assert.deepEqual(await loadProducts(), [{ id: "later" }]);
  globalThis.srEarlyProducts = Promise.reject(new Error("offline"));
  assert.equal(await loadProducts(), null);
  assert.deepEqual(await loadProducts(), [{ id: "later" }]);
});
