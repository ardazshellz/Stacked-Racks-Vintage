import test from "node:test";
import assert from "node:assert/strict";
import { PRODUCT_SETTINGS_NAME, parseProductSettings } from "../lib/listing-schedule.ts";
import { readAllProducts } from "../lib/server/all-products.ts";

const description = JSON.stringify({ hiddenProductIds: ["p3"] });
// The settings row is the oldest, so a silent cut loses it first.
const table = (count: number) => [...Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `Item ${i}` })), { id: "settings", name: PRODUCT_SETTINGS_NAME, description }];
const database = (count: number, limit: number) => {
  let reads = 0;
  return {
    page: async (from: number, to: number) => { reads++; return { data: table(count).slice(from, Math.min(to + 1, from + limit)), error: null }; },
    reads: () => reads,
  };
};
const byName = async () => parseProductSettings(description);

test("small shop: one read, settings row kept apart from products", async () => {
  const db = database(365, 1000);
  const { rows, settings } = await readAllProducts(db.page, async () => assert.fail("not needed"));
  assert.equal(db.reads(), 1);
  assert.equal(rows.length, 365);
  assert.deepEqual(settings.hiddenProductIds, ["p3"]);
});

test("past the row limit: every product is read and hidden items stay hidden", async () => {
  for (const count of [999, 1000, 2400]) {
    const { rows, settings } = await readAllProducts(database(count, 1000).page, byName);
    assert.equal(rows.length, count);
    assert.deepEqual(settings.hiddenProductIds, ["p3"]);
  }
});

test("a lower limit on the project still keeps hidden items hidden, and failures throw", async () => {
  const { settings } = await readAllProducts(database(900, 500).page, byName);
  assert.deepEqual(settings.hiddenProductIds, ["p3"]);
  await assert.rejects(readAllProducts(database(900, 500).page, async () => { throw new Error("down"); }), /down/);
  await assert.rejects(readAllProducts(async () => ({ data: null, error: new Error("cut off") }), byName), /cut off/);
});
