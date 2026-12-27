import test from "node:test";
import assert from "node:assert/strict";
import { buyButtonDeliveryText, calculatePostage, EUROPE_POSTAGE, FREE_SHIPPING_THRESHOLD, shippingZone, STANDARD_POSTAGE, WORLD_POSTAGE } from "../lib/shipping.ts";
import { productPath, productSlug } from "../lib/product-url.ts";
import { correctMarketingText, discountedPrices, generateCampaignDraft, normalizePromotionCode } from "../lib/promotions.ts";
import { productGenderLabel, productFacts, productMatchesGender, productMatchesSize, productSizeLabel, publicProduct, railPicks, websiteProductTitle, type Product } from "../lib/products.ts";

test("UK postage switches exactly at £45, based on the discounted subtotal", () => {
  assert.equal(FREE_SHIPPING_THRESHOLD, 45);
  assert.equal(calculatePostage(44.99), STANDARD_POSTAGE);
  assert.equal(calculatePostage(45), 0);
  assert.equal(calculatePostage(120), 0);
  assert.equal(calculatePostage(discountedPrices([45], 10).reduce((sum, price) => sum + price, 0)), STANDARD_POSTAGE);
});

test("per-item rounded discounts determine the delivery threshold", () => {
  const discountedSubtotal = discountedPrices([13, 37], 10).reduce((sum, price) => sum + price, 0);
  assert.deepEqual(discountedPrices([13, 37], 10), [11.7, 33.3]);
  assert.equal(discountedSubtotal, 45);
  assert.equal(calculatePostage(discountedSubtotal), 0);
});

test("international postage is charged by zone and never free", () => {
  assert.equal(calculatePostage(44.99, "France"), EUROPE_POSTAGE);
  assert.equal(calculatePostage(45, "Norway"), EUROPE_POSTAGE);
  assert.equal(calculatePostage(120, "Israel"), WORLD_POSTAGE);
  assert.equal(calculatePostage(45, "United Kingdom"), 0);
  assert.equal(shippingZone("Narnia"), null);
});

test("product buy button delivery line matches its UK price", () => {
  assert.equal(buyButtonDeliveryText(44.99), "£3.99 tracked UK delivery, free from £45. 14-day returns.");
  assert.equal(buyButtonDeliveryText(45), "Free tracked UK delivery. 14-day returns.");
});

test("product URLs are readable and stable", () => {
  const product = { id: "abc-123", name: "90s Nike Track Jacket" } as Parameters<typeof productPath>[0];
  assert.equal(productSlug(product.name), "90s-nike-track-jacket");
  assert.equal(productPath(product), "/products/abc-123/90s-nike-track-jacket");
});

test("product slugs safely handle punctuation", () => {
  assert.equal(productSlug("Women's Carhartt WIP — Coat!"), "womens-carhartt-wip-coat");
});

test("website titles hide a trailing department and size without changing other names", () => {
  assert.equal(websiteProductTitle("Puma Performance White Polo Shirt – Men's M"), "Puma Performance White Polo Shirt");
  assert.equal(websiteProductTitle("SSC Napoli Polo – Men's XS / Women's M"), "SSC Napoli Polo");
  assert.equal(websiteProductTitle("Vintage Timberwolves Garnett #21 Champion Jersey – Men’s XL"), "Vintage Timberwolves Garnett #21 Champion Jersey");
  assert.equal(websiteProductTitle("90s Nike Track Jacket"), "90s Nike Track Jacket");
});

test("promotion codes are normalised and discounts round per item", () => {
  assert.equal(normalizePromotionCode(" weekend 15! "), "WEEKEND15");
  assert.deepEqual(discountedPrices([13, 14.99], 10), [11.7, 13.49]);
});

test("campaign generator includes recommended products and an optional offer", () => {
  const draft = generateCampaignDraft({
    keywords: "90s tees, disounted weekend drop",
    recommendedItems: "Nike centre swoosh tee\nPink Floyd graphic tee",
    promotionCode: "weekend15",
    percentOff: 15,
  });
  assert.match(draft.subject, /90s tees/);
  assert.match(draft.body, /Nike centre swoosh tee/);
  assert.match(draft.body, /WEEKEND15/);
  assert.match(draft.body, /15%/);
  assert.match(draft.body, /^HELLO STACKER,/);
  assert.match(draft.body, /Thank you,\nThe Stacked Racks Team/);
  assert.match(draft.body, /stackedracksvintage\.co\.uk/);
  assert.match(draft.body, /vinted\.co\.uk/);
  assert.doesNotMatch(draft.subject, /disounted/);
});

test("marketing copy corrects common spelling errors", () => {
  assert.equal(correctMarketingText("nike jumpers disounted and avaible"), "Nike jumpers discounted and available");
});

test("one dual-fit product appears in both departments without duplicating stock", () => {
  const product = {
    gender: "Mens",
    size: "XS",
    secondaryGender: "Womens",
    secondarySize: "M",
    displaySize: "Men's XS / Women's M",
    stock: 1,
  } as Product;

  assert.equal(productMatchesGender(product, "Mens"), true);
  assert.equal(productMatchesGender(product, "Womens"), true);
  assert.equal(productMatchesSize(product, "XS", "Mens"), true);
  assert.equal(productMatchesSize(product, "M", "Womens"), true);
  assert.equal(productMatchesSize(product, "M", "Mens"), false);
  assert.equal(product.stock, 1);
  assert.equal(productGenderLabel(product), "Men's + Women's");
  assert.equal(productSizeLabel(product), "Men's XS / Women's M");
});

test("product facts say Fits once, skip an unknown era and agree with the description", () => {
  const product = { size: "S", displaySize: "Fits Women's UK 8 (label 16)", era: "", condition: "Good", fit: "Regular", description: "Tagged M.\nVery good pre-owned condition." } as unknown as Product;

  assert.equal(productSizeLabel(product), "Women's UK 8 (label 16)");
  assert.deepEqual(productFacts(product), [["Fits", "Women's UK 8 (label 16)"], ["Condition", "Very good"], ["Fit", "Regular"]]);
  assert.deepEqual(productFacts({ ...product, era: "00s", description: "Good pre-owned condition." }).slice(1, 3), [["Era", "00s"], ["Condition", "Good"]]);
});

test("public products never carry purchase costs or sources", () => {
  const shown = publicProduct({ id: "1", name: "Tee", price: 20, costPrice: 8, source: "Fleek", costTaxYear: "2024-25", sku: "SRV-1" } as Product);
  assert.equal(shown.price, 20);
  assert.equal(JSON.stringify(shown).match(/costPrice|Fleek|2024-25|SRV-1/), null);
});

test("children's department is labelled and filtered like the others", async () => {
  const { displayGender, GENDERS, productGenderLabel: label, productMatchesGender: matches } = await import("../lib/products.ts");
  assert.deepEqual([...GENDERS], ["Mens", "Womens", "Kids"]);
  assert.equal(displayGender("Kids"), "Children's");
  const kit = { gender: "Kids", size: "9-10Y" } as never;
  assert.equal(label(kit), "Children's");
  assert.equal(matches(kit, "Kids"), true);
  assert.equal(matches(kit, "Mens"), false);
});

test("homepage rail puts Marquee then pricier pieces first, with two reworks at most", () => {
  const item = (id: string, price: number, badge = "NEW", name = id, stock = 1, imageUrls = ["x.jpg"]) =>
    ({ id, name, price, badge, stock, imageUrls, listedDate: "2026-11-01" }) as unknown as Product;
  const picks = railPicks([
    item("cheap", 20),
    item("pricey", 90),
    item("marquee", 40, "RARE"),
    item("r1", 45, "RARE", "Carhartt Reworked Jacket 1"),
    item("r2", 45, "RARE", "Carhartt Reworked Jacket 2"),
    item("r3", 45, "RARE", "Carhartt Reworked Jacket 3"),
    item("sold", 200, "RARE", "sold", 0),
    item("nophoto", 200, "RARE", "nophoto", 1, []),
  ]);
  assert.deepEqual(picks.map((p) => p.id), ["r1", "r2", "marquee", "pricey", "cheap"]);
});
