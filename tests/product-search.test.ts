import test from "node:test";
import assert from "node:assert/strict";
import { productMatchesSearch } from "../lib/product-search.ts";
import type { Product } from "../lib/products.ts";

const item = (name: string, brand: string, extra: Partial<Product> = {}) => ({
  name, brand, size: "M", category: "Jackets", era: "90s", fit: "Regular", ...extra,
}) as Product;

const northFace = item("The North Face Nuptse Puffer", "The North Face");
const levis = item("Levi's 501 Jeans", "Levi's", { category: "Trousers", size: "W32 L30" });

test("common brand searches find stock despite punctuation and aliases", () => {
  assert.equal(productMatchesSearch(levis, "levis"), true);
  assert.equal(productMatchesSearch(levis, "LEVI’S"), true);
  assert.equal(productMatchesSearch(northFace, "tnf"), true);
  assert.equal(productMatchesSearch(northFace, "northface"), true);
  assert.equal(productMatchesSearch(northFace, "north face jacket"), true);
});

test("all words can match across fields in any order", () => {
  assert.equal(productMatchesSearch(northFace, "JACKET tnf 90s M"), true);
  assert.equal(productMatchesSearch(northFace, "tnf trousers"), false);
  assert.equal(productMatchesSearch(levis, "levis jacket"), false);
});

test("search ignores accents, case, repeated whitespace and punctuation", () => {
  const coat = item("Café Racer Coat", "Résumé", { category: "Coats" });
  assert.equal(productMatchesSearch(coat, "  CAFE!!!  resume  "), true);
  assert.equal(productMatchesSearch(coat, ""), true);
  assert.equal(productMatchesSearch(coat, "--!!!"), true);
});

test("short aliases are whole words and include stocked brands", () => {
  const ralph = item("Polo Shirt", "Ralph Lauren");
  const stoney = item("Compass Jacket", "Stone Island");
  assert.equal(productMatchesSearch(ralph, "rl polo"), true);
  assert.equal(productMatchesSearch(stoney, "stoney jacket"), true);
  assert.equal(productMatchesSearch(ralph, "grl polo"), false);
});

test("tee, t-shirt and tshirt find the same items", () => {
  const harley = item("Harley Davidson Eagle T-Shirt", "Harley Davidson");
  for (const query of ["harley tee", "harley tshirt", "harley t-shirts"]) assert.equal(productMatchesSearch(harley, query), true, query);
  assert.equal(productMatchesSearch(item("Nike Spellout Tee", "Nike"), "nike t-shirt"), true);
});
