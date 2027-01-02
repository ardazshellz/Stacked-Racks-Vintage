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

test("size, gender and type words work without being typed into the listing", () => {
  const medium = item("Dickies Parka – Men's M", "Dickies", { gender: "Mens" });
  for (const q of ["medium jacket", "mens medium jackets", "jacket size M", "men's coat", "medi"]) assert.equal(productMatchesSearch(medium, q), true, q);
  for (const q of ["large jacket", "womens jacket", "small"]) assert.equal(productMatchesSearch(medium, q), false, q);
  const xl = item("Nike Hoodie", "Nike", { size: "XL", category: "Hoodies", gender: "Mens" });
  for (const q of ["extra large hoodie", "xl hoodie", "x-large nike"]) assert.equal(productMatchesSearch(xl, q), true, q);
  assert.equal(productMatchesSearch(xl, "large hoodie"), false);
  assert.equal(productMatchesSearch(xl, "l hoodie"), false);
});

test("UK sizes and pieces for both genders use the right size", () => {
  const acg = item("Nike ACG Jacket", "Nike", { gender: "Womens", displaySize: "Women's M / 10-12" });
  for (const q of ["size 10", "uk 12 jacket", "ladies medium"]) assert.equal(productMatchesSearch(acg, q), true, q);
  const both = item("Kappa Jacket", "Kappa", { gender: "Mens", size: "S", secondaryGender: "Womens", secondarySize: "M", displaySize: "Men's S / Women's M" });
  assert.equal(productMatchesSearch(both, "womens medium jacket"), true);
  assert.equal(productMatchesSearch(both, "mens medium jacket"), false);
});

test("the label size, youth sizes, waists and bands are read the way a buyer means them", () => {
  const parka = item("Dickies Parka", "Dickies", { gender: "Mens", displaySize: "Men's M (tagged L)" });
  assert.equal(productMatchesSearch(parka, "l jacket"), false);
  assert.equal(productMatchesSearch(parka, "medium jacket"), true);
  const youth = item("Nike Puffer – Youths M", "Nike", { gender: "Kids", displaySize: "Youths M" });
  assert.equal(productMatchesSearch(youth, "medium jacket"), false);
  assert.equal(productMatchesSearch(youth, "youth medium jacket"), true);
  const fleece = item("Harley Fleece", "Harley-Davidson", { gender: "Womens", size: "L", displaySize: "Women's M/L" });
  for (const q of ["medium womens jacket", "large womens jacket"]) assert.equal(productMatchesSearch(fleece, q), true, q);
  const jeans = item("Levi's 501 Jeans", "Levi's", { category: "Trousers", size: "L", gender: "Mens", displaySize: "W34 L30" });
  for (const q of ["34", "w34", "34 waist", "w34 l30"]) assert.equal(productMatchesSearch(jeans, q), true, q);
  assert.equal(productMatchesSearch(jeans, "32"), false);
  assert.equal(productMatchesSearch(item("Nirvana Nevermind T-Shirt", "Nirvana"), "band tee"), true);
  assert.equal(productMatchesSearch(northFace, "band"), false);
});

test("prepared words are reused without mixing up genders or queries", () => {
  const both = item("Kappa Jacket", "Kappa", { gender: "Mens", size: "S", secondaryGender: "Womens", secondarySize: "M" });
  for (let round = 0; round < 2; round++) {
    for (const [q, found] of [["medium", true], ["mens medium", false], ["womens medium", true], ["mens small", true], ["womens small", false], ["small", true], ["large", false]] as const) {
      assert.equal(productMatchesSearch(both, q), found, q);
    }
  }
});
