import test from "node:test";
import assert from "node:assert/strict";
import { facetOptions, filterProducts, mixProducts, filtersFromParams, filtersToParams, NO_FILTERS, pickGender, pressTab, productColours, shopTabs, shopTitle, sizeOptions, tabActive } from "../lib/shop-filters.ts";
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
  const tabs = shopTabs([item({}), item({ category: "Shorts", stock: 0 })]);
  assert.deepEqual([tabs.sections, tabs.types].map((row) => row.map((t) => t.value)), [["all", "Mens"], ["Jackets"]]);
});

test("types follow the gender picked, but the type already on stays", () => {
  const stock = [item({}), item({ gender: "Womens", category: "Hoodies" })];
  const types = (f: object) => shopTabs(stock, { ...NO_FILTERS, ...f }).types.map((t) => t.value);
  assert.deepEqual(types({ gender: ["Womens"] }), ["Hoodies"]);
  assert.deepEqual(types({ gender: ["Womens"], tab: "Jackets" }).sort(), ["Hoodies", "Jackets"]);
});

test("Men's combines with a type, and a second tap turns a tab off", () => {
  let f = pressTab(pressTab(NO_FILTERS, "Mens"), "Jackets");
  assert.equal(shopTitle(f), "Men's Jackets");
  assert.ok(tabActive(f, "Mens") && tabActive(f, "Jackets") && !tabActive(f, "all"));
  f = pressTab(f, "Womens");
  assert.deepEqual(f.gender, ["Womens"]);
  f = pressTab(pressTab(f, "Womens"), "Jackets");
  assert.ok(tabActive(f, "all"));
  assert.deepEqual(pressTab({ ...NO_FILTERS, tab: "new", gender: ["Mens"], size: ["M"] }, "all"), { ...NO_FILTERS, size: ["M"] });
});

test("the shop address keeps every choice, and menu links still work", () => {
  const stock = [item({ brand: "Harley-Davidson" }), item({ brand: "Nike" })];
  const read = (query: string) => filtersFromParams(new URLSearchParams(query), stock);
  const picked = { ...NO_FILTERS, tab: "Joggers & Tracksuit Bottoms", sort: "price-low" as const, gender: ["Mens"], size: ["S", "M"], price: ["£15 to £29"], brand: ["Harley-Davidson"], fit: ["Baggy"] };
  assert.deepEqual(read(filtersToParams(picked).toString()), picked);
  assert.deepEqual(read("new=true&gender=Womens"), { ...NO_FILTERS, tab: "new", gender: ["Womens"] });
  assert.equal(read("rare=true").tab, "marquee");
  assert.equal(read("under=20").tab, "under20");
  assert.equal(filtersToParams(read("under=20&gender=Mens")).toString(), "under=20&gender=Mens");
  assert.equal(shopTitle(read("under=20&gender=Mens")), "Men's Under £20");
  assert.deepEqual(filterProducts([item({ id: "a", price: 19.99 }), item({ id: "b", price: 20 })], read("under=20")).map((p) => p.id), ["a"]);
  assert.deepEqual(read("brand=Harley%20Davidson&era=90s"), { ...NO_FILTERS, brand: ["Harley-Davidson"], era: ["90s"] });
  assert.deepEqual(read("brand=SoldOut&category=nope"), NO_FILTERS);
});

test("sizes belong to one gender at a time", () => {
  const stock = [item({ size: "XL" }), item({ size: "S", gender: "Womens" }), item({ size: "M", secondaryGender: "Womens", secondarySize: "L" }), item({ size: "XS", stock: 0 })];
  assert.deepEqual(sizeOptions(stock, "Mens"), ["M", "XL"]);
  assert.deepEqual(sizeOptions(stock, "Womens"), ["S", "L"]);
  const mens = { ...NO_FILTERS, gender: ["Mens"], size: ["XL"] };
  assert.deepEqual(pickGender(stock, mens, "Womens"), { ...NO_FILTERS, gender: ["Womens"] });
  assert.deepEqual(pickGender(stock, mens, "Mens"), NO_FILTERS);
});

test("the shop opens on a mix of standout and affordable pieces", () => {
  const piece = (id: string, price: number, listedDate: string, photos = 4, badge: string | null = null) =>
    ({ id, price, listedDate, badge, stock: 1, category: "Jackets", imageUrls: Array(photos).fill("x") }) as unknown as Product;
  const stock = [
    piece("cheap-old", 14, "2026-10-01"), piece("cheap-new", 18, "2026-12-01"), piece("cheap-one-photo", 12, "2026-12-20", 1),
    piece("dear-one-photo", 65, "2026-12-20", 1), piece("dear", 50, "2026-11-01"), piece("marquee", 20, "2026-10-01", 4, "RARE"),
  ];
  assert.deepEqual(mixProducts(stock).map((p) => p.id), ["dear", "cheap-new", "marquee", "cheap-old", "dear-one-photo", "cheap-one-photo"]);
  assert.equal(filterProducts(stock, NO_FILTERS)[0].id, "dear");
  assert.equal(filterProducts(stock, { ...NO_FILTERS, sort: "newest" })[0].listedDate, "2026-12-20");
  assert.equal(filtersFromParams(new URLSearchParams("sort=newest"), []).sort, "newest");
  assert.equal(filtersToParams({ ...NO_FILTERS, sort: "newest" }).get("sort"), "newest");
});
