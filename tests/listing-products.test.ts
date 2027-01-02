import test from "node:test";
import assert from "node:assert/strict";
import { listingProducts } from "../lib/listing-products.ts";
import { parseProductSettings, publicProducts } from "../lib/listing-schedule.ts";
import { rowToProduct, type ProductRow } from "../lib/product-db.ts";
import { publicProduct, recentlySold, type Product } from "../lib/products.ts";

const now = Date.parse("2026-12-20T12:00:00Z");
const day = (n: number) => new Date(now - n * 86400000).toISOString();
let seed = Number(process.env.SEED ?? 1);
const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const ids = (products: Product[]) => products.map((p) => p.id);

const row = (id: number, over: Partial<ProductRow> = {}): ProductRow => ({
  id: String(id), name: `Tee ${id}`, brand: "Nike", size: "M", gender: "Mens", price: 20, category: "Jackets", badge: "NEW", stock: 0,
  condition: "Good", era: "90s", fit: "Regular", listed_date: day(id).slice(0, 10), description: `Text ${id}`, editorial_story: null, image_urls: [],
  reserved_until: null, ...over,
});
const meta = (listingStatus: string) => `__SR_PRODUCT_META__${JSON.stringify({ listingStatus, sku: "S1", costPrice: 4, source: "x", displaySize: "M" })}`;

/** What home and shop were sent when they got the whole catalogue. */
const wholeCatalogue = (rows: ProductRow[], settings: string) => publicProducts(
  rows.filter((r) => !r.reserved_until || Date.parse(r.reserved_until) <= now).map(rowToProduct), parseProductSettings(settings), now).map(publicProduct);

test("random shops: same pieces as the whole catalogue, same order, nothing private", () => {
  for (let run = 0; run < Number(process.env.RUNS ?? 60); run++) {
    const some = (from: ProductRow[], n: number) => from.filter(() => !random(n)).map((r) => r.id);
    const rows = Array.from({ length: random(250) }, (_, i) => row(i, {
      stock: random(3) ? 0 : 1 + random(2), listed_date: day(random(run % 2 ? 300 : 6)).slice(0, 10),
      editorial_story: [null, meta("live"), meta("draft")][random(3)], reserved_until: random(6) ? null : day(random(2) ? 1 : -1),
    }));
    const hidden = some(rows, 2 + random(9)), deleted = some(rows, 15);
    const releases = Object.fromEntries(some(rows, 1 + random(4)).map((id) => [id, day(random(60) - 5)]));
    const settings = JSON.stringify({ hiddenProductIds: hidden, deletedProductIds: deleted, scheduledReleases: releases });
    const item = String(random(250));
    const full = wholeCatalogue(rows, settings), list = listingProducts(rows, settings, item, now);

    const expected = new Set([...full.filter((p) => p.stock > 0), ...recentlySold(full), ...full.filter((p) => p.id === item)]);
    // The same products field by field, apart from empty fields.
    assert.deepEqual(list, JSON.parse(JSON.stringify(full.filter((p) => expected.has(p)))));
    assert.deepEqual(ids(recentlySold(list)), ids(recentlySold(full)));
    // Checked from the raw rows, without the code under test.
    for (const { id } of list) {
      const r = rows[Number(id)];
      const isPrivate = hidden.includes(r.id) || deleted.includes(r.id) || Date.parse(releases[r.id]) > now || r.editorial_story?.includes("draft") || Date.parse(r.reserved_until ?? "") > now;
      assert.ok(!isPrivate, `run ${run} shows private piece ${id}`);
    }
    assert.doesNotMatch(JSON.stringify(list), /sku|costPrice|source|listingStatus|vinted/);
  }
});

test("damaged settings stop the list instead of making hidden pieces public", () => {
  const good = JSON.stringify({ hiddenProductIds: ["1"], scheduledReleases: { 2: day(-1) } });
  const rows = [row(0, { stock: 1 }), row(1, { stock: 1 }), row(2, { stock: 1 })];
  assert.deepEqual(ids(listingProducts(rows, good, undefined, now)), ["0"]);
  for (let cut = 0; cut < good.length; cut++) assert.throws(() => listingProducts(rows, good.slice(0, cut), undefined, now));
  for (const bad of ["null", "5", '"x"', '{"hiddenProductIds":"1"}', '{"deletedProductIds":null}', '{"scheduledReleases":{"2":"soon"}}', '{"scheduledReleases":"x"}']) {
    assert.throws(() => listingProducts(rows, bad, undefined, now), Error, bad);
  }
});
