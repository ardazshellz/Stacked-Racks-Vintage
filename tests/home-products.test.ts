import test from "node:test";
import assert from "node:assert/strict";
import { homeProducts } from "../lib/home-products.ts";
import { isNew, type Product } from "../lib/products.ts";

const daysAgo = (days: number) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
const product = (listedDate: string) => ({ id: "1", stock: 1, listedDate }) as Product;
const down = async () => { throw new Error("database down"); };

test("a failed remake throws, so the last good home page stays; only a build starts empty", async () => {
  await assert.rejects(homeProducts(down, false), /database down/);
  assert.deepEqual(await homeProducts(down, true), []);
});

test("the NEW badge in a cached page does not change as the page ages", async (t) => {
  const [fresh, old] = await homeProducts(async () => [product(daysAgo(2)), product(daysAgo(30))], false);
  assert.deepEqual([fresh.isNew, old.isNew], [true, false]);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 20 * 864e5 });
  assert.equal(isNew(fresh), true);
  assert.equal(isNew(product(fresh.listedDate)), false);
});
