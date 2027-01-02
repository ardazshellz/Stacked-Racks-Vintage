import test from "node:test";
import assert from "node:assert/strict";
import { buildNavItems } from "../lib/nav-items.ts";
import type { Product } from "../lib/products.ts";

const item = (over: Partial<Product>): Product => ({
  id: "1", name: "Tee", brand: "Nike", size: "M", gender: "Mens", price: 20, category: "Jackets", badge: "NEW",
  stock: 1, condition: "Good", era: "90s", fit: "Regular", listedDate: "2026-01-01", description: "", ...over,
});
const labels = (products: Product[], menu: string, heading: string) =>
  buildNavItems(products).find((i) => i.label === menu)?.groups.find((g) => g.heading === heading)?.items.map((i) => i.label);

test("menu links only lead to something in stock", () => {
  const products = [item({}), item({ id: "2", brand: "Fila", size: "L", stock: 0 }), item({ id: "3", brand: "Reebok", gender: "Womens", size: "S" })];
  assert.deepEqual(labels(products, "Men's", "Brand"), ["Nike"]);
  assert.deepEqual(labels(products, "Men's", "Fits"), ["M"]);
  assert.deepEqual(labels(products, "Women's", "Fits"), ["S (UK 8)"]);
});

test("an empty catalogue still gives the plain section links", () => {
  assert.deepEqual(buildNavItems([]).map((i) => [i.label, i.href]), [
    ["New In", "/shop?new=true"], ["Men's", "/shop?gender=Mens"], ["Women's", "/shop?gender=Womens"], ["Marquee", "/shop?rare=true"],
  ]);
});

test("menu items hold only links, and survive being sent as JSON", () => {
  const items = buildNavItems([item({ costPrice: 987654, source: "secret supplier", sku: "SKU-PRIVATE" })]);
  assert.deepEqual(JSON.parse(JSON.stringify(items)), items);
  assert.doesNotMatch(JSON.stringify(items), /987654|secret|SKU-PRIVATE/);
});
