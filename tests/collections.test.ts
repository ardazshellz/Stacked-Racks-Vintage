import test from "node:test";
import assert from "node:assert/strict";
import { collectionProducts, collections, getCollection } from "../lib/collections.ts";
import type { Product } from "../lib/products.ts";

const item = (brand: string, category: string, era: Product["era"], stock = 1) => ({ brand, category, era, stock }) as Product;

test("configured collection slugs are unique and unknown slugs fail lookup", () => {
  assert.equal(new Set(collections.map((collection) => collection.slug)).size, collections.length);
  assert.equal(getCollection("not-a-collection"), undefined);
});

test("brand and garment matching requires both fields and available stock", () => {
  const nike = getCollection("vintage-nike-jackets")!;
  const products = [item("Nike", "Jackets", "00s"), item("Nike", "Hoodies", "00s"), item("Adidas", "Jackets", "00s"), item("Nike", "Jackets", "00s", 0)];
  assert.deepEqual(collectionProducts(nike, products), [products[0]]);
});

test("era pages match the stored era only", () => {
  const products = [item("Nike", "Jackets", "90s"), item("Nike", "Jackets", "00s")];
  assert.deepEqual(collectionProducts(getCollection("90s-vintage-clothing")!, products), [products[0]]);
});
