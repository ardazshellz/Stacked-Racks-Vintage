import test from "node:test";
import assert from "node:assert/strict";
import { listingProducts, type ListingQueries, type ListingRow } from "../lib/listing-products.ts";
import { parseProductSettings, publicProducts } from "../lib/listing-schedule.ts";
import { rowToProduct } from "../lib/product-db.ts";

const now = Date.parse("2026-12-20T12:00:00Z");
const day = (n: number) => new Date(now - n * 86400000).toISOString();
let seed = 1;
const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;

const row = (id: number, over: Partial<ListingRow> = {}): ListingRow => ({
  id: String(id), name: `Tee ${id}`, brand: "Nike", size: "M", gender: "Mens", price: 20, category: "Jackets", badge: "NEW", stock: 0,
  condition: "Good", era: "90s", fit: "Regular", listed_date: day(0).slice(0, 10), description: "", editorial_story: null, image_urls: [],
  reserved_until: null, created_at: day(id), ...over,
});
const draft = `__SR_PRODUCT_META__${JSON.stringify({ listingStatus: "draft", sku: "S1", costPrice: 4 })}`;

/** A pretend database, newest created first, that hands out rows the way the real queries do. */
function database(rows: ListingRow[], settings: object) {
  const sold = rows.filter((r) => r.stock <= 0).sort((a, b) => b.listed_date.localeCompare(a.listed_date) || b.created_at.localeCompare(a.created_at));
  const queries: ListingQueries = {
    settings: async () => parseProductSettings(settings),
    inStock: async () => rows.filter((r) => r.stock > 0),
    sold: async (from, size) => sold.slice(from, from + size),
    byId: async (ids) => rows.filter((r) => ids.includes(r.id)),
  };
  // What home and shop showed when they were sent the whole catalogue.
  const full = publicProducts(rows.filter((r) => !r.reserved_until || Date.parse(r.reserved_until) <= now).map(rowToProduct), parseProductSettings(settings), now);
  return { queries, full };
}
const recentlySold = (products: { id: number | string; stock: number; listedDate: string }[]) => products.filter((p) => p.stock <= 0)
  .sort((a, b) => new Date(b.listedDate).getTime() - new Date(a.listedDate).getTime()).slice(0, 8).map((p) => p.id);

test("the small list shows the same pieces as the whole catalogue, in the same order", async () => {
  for (let run = 0; run < 40; run++) {
    const rows = Array.from({ length: 1 + random(400) }, (_, i) => row(i, {
      stock: random(3) ? 0 : 1,
      listed_date: day(random(run % 2 ? 300 : 6)).slice(0, 10),
      editorial_story: random(run % 5 ? 8 : 2) ? null : draft,
      reserved_until: random(8) ? null : day(random(2) ? 1 : -1),
    }));
    const pick = (n: number) => rows.filter(() => !random(n)).map((r) => r.id);
    const settings = { hiddenProductIds: pick(run % 7 ? 9 : 2), deletedProductIds: pick(15), scheduledReleases: Object.fromEntries(pick(run % 3 ? 3 : 1).map((id) => [id, day(random(60) - 5)])) };
    const { queries, full } = database(rows, settings);
    const list = await listingProducts(queries, undefined, now);
    assert.deepEqual(list.filter((p) => p.stock > 0).map((p) => p.id), full.filter((p) => p.stock > 0).map((p) => p.id));
    assert.deepEqual(recentlySold(list), recentlySold(full));
    assert.ok(list.filter((p) => p.stock <= 0).length <= 8);
  }
});

test("a link to an older sold piece includes it without changing Recently sold, unless it is private", async () => {
  const rows = Array.from({ length: 100 }, (_, i) => row(i, { listed_date: day(i).slice(0, 10) }));
  const { queries, full } = database(rows, { hiddenProductIds: ["91"] });
  const list = await listingProducts(queries, "90", now);
  assert.equal(list.at(-1)?.id, "90");
  assert.deepEqual(recentlySold(list), recentlySold(full));
  assert.equal((await listingProducts(queries, "91", now)).some((p) => p.id === "91"), false);
});

test("no settings, no list: hidden pieces never appear because a query failed", async () => {
  const { queries } = database([row(1, { stock: 1 })], {});
  await assert.rejects(listingProducts({ ...queries, settings: async () => { throw new Error("down"); } }, undefined, now), /down/);
});

test("owner-only and unused fields stay on the server", async () => {
  const live = draft.replace("draft", "live");
  const { queries } = database([row(1, { stock: 1, editorial_story: live })], {});
  const [product] = await listingProducts(queries, undefined, now);
  for (const field of ["sku", "costPrice", "listingStatus", "vintedDescription", "rareBadge"]) assert.equal(field in product, false, field);
});
