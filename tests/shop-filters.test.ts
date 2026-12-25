import test from "node:test";
import assert from "node:assert/strict";
import { facetOptions, filterProducts, NO_FILTERS, productColours, shopTabs } from "../lib/shop-filters.ts";
import type { Product } from "../lib/products.ts";

const item = (over: Partial<Product>): Product => ({
  id: "1", name: "Tee", brand: "Nike", size: "M", gender: "Mens", price: 20, category: "Jackets", badge: "NEW",
  stock: 1, condition: "Good", era: "90s", fit: "Regular", listedDate: "2026-01-01", description: "", ...over,
});
const colour = (text: string) => productColours(item({ garmentDetails: { colour: text } }));

test("colours use the main colour, not the trim", () => {
  assert.deepEqual(colour("Purple with grey lining"), ["Purple"]);
  assert.deepEqual(colour("Black / Yellow"), ["Black", "Yellow"]);
  assert.deepEqual(colour("Faded black with red and white graphics"), ["Black"]);
  assert.deepEqual(colour("Burgundy, gold and navy"), ["Blue", "Yellow", "Red", "Multi-colour"]);
  assert.deepEqual(colour("Multi / Patchwork"), ["Multi-colour"]);
  assert.deepEqual(productColours(item({})), []);
});

test("every price falls in exactly one band", () => {
  const bands = facetOptions([0.5, 20, 40, 60].map((price) => item({ price })), "price");
  assert.equal(bands.length, 4);
  for (const price of [5, 19.99, 20, 39.5, 40, 59.99, 60, 110]) {
    assert.equal(bands.filter((b) => filterProducts([item({ price })], { ...NO_FILTERS, price: [b] }).length).length, 1, String(price));
  }
});

test("choices in one group widen, different groups narrow, sold items never show", () => {
  const stock = [item({ id: "a", size: "S" }), item({ id: "b", size: "M", gender: "Womens" }), item({ id: "c", size: "L" }), item({ id: "d", size: "S", stock: 0 })];
  const ids = (f: object) => filterProducts(stock, { ...NO_FILTERS, ...f }).map((p) => p.id);
  assert.deepEqual(ids({ size: ["S", "M"] }), ["a", "b"]);
  assert.deepEqual(ids({ size: ["S", "M"], gender: ["Womens"] }), ["b"]);
  assert.deepEqual(ids({}), ["a", "b", "c"]);
});

test("a piece for both genders uses the size of the gender picked", () => {
  const both = [item({ size: "S", secondaryGender: "Womens", secondarySize: "M" })];
  assert.equal(filterProducts(both, { ...NO_FILTERS, gender: ["Womens"], size: ["S"] }).length, 0);
  assert.equal(filterProducts(both, { ...NO_FILTERS, gender: ["Womens"], size: ["M"] }).length, 1);
});

test("two spellings of a brand are one choice", () => {
  const stock = [item({ brand: "Harley Davidson" }), item({ brand: "Harley-Davidson" })];
  const [brand, ...rest] = facetOptions(stock, "brand");
  assert.equal(rest.length, 0);
  assert.equal(filterProducts(stock, { ...NO_FILTERS, brand: [brand] }).length, 2);
});

test("tabs only show sections with stock", () => {
  assert.deepEqual(shopTabs([item({}), item({ category: "Shorts", stock: 0 })]).map((t) => t.value), ["all", "Jackets"]);
});
