import test from "node:test";
import assert from "node:assert/strict";
import { productJsonLd } from "../lib/product-json-ld.ts";
import { EUROPE_POSTAGE, WORLD_POSTAGE, calculatePostage } from "../lib/shipping.ts";
import type { Product } from "../lib/products.ts";

const product: Product = { id: "abc", name: "Nike Jacket", brand: "Nike", size: "M", gender: "Mens", category: "Jackets", badge: "NEW", condition: "Good", era: "00s", fit: "Regular", listedDate: "2026-12-28", price: 40, stock: 1, description: "A jacket", imageUrls: [], garmentDetails: { colour: "Blue", material: "Cotton" } };

test("product structured data includes only recorded garment facts and site policy", () => {
  const data = productJsonLd(product);
  assert.equal(data.size, "M");
  assert.equal(data.color, "Blue");
  assert.equal(data.material, "Cotton");
  assert.equal(data.offers.shippingDetails[0].shippingRate.value, calculatePostage(40).toFixed(2));
  assert.equal(data.offers.shippingDetails[1].shippingRate.value, EUROPE_POSTAGE.toFixed(2));
  assert.equal(data.offers.shippingDetails[2].shippingRate.value, WORLD_POSTAGE.toFixed(2));
  assert.equal(data.offers.hasMerchantReturnPolicy.merchantReturnDays, 14);
  for (const zone of data.offers.shippingDetails) for (const code of [zone.shippingDestination.addressCountry].flat()) assert.match(code, /^[A-Z]{2}$/);
});

test("unknown colour, material and size are omitted", () => {
  const data = productJsonLd({ ...product, size: "", garmentDetails: { material: "See care label" } });
  assert.equal("size" in data, false);
  assert.equal("color" in data, false);
  assert.equal("material" in data, false);
});
