import { CATEGORIES, displayGender, ERAS, FITS, GENDERS, isNew, KIDS_SIZES, productMatchesGender, productMatchesSize, SIZES, type Product } from "./products.ts";

export type FacetId = "gender" | "size" | "price" | "colour" | "brand" | "era" | "fit";
export type SortBy = "newest" | "price-low" | "price-high";
/** "all", "new", "marquee" or a product category. */
export interface ShopFilters extends Record<FacetId, string[]> { tab: string; sort: SortBy }

export const NO_FILTERS: ShopFilters = { tab: "all", sort: "newest", gender: [], size: [], price: [], colour: [], brand: [], era: [], fit: [] };

export const COLOURS: { name: string; swatch: string; words: RegExp }[] = [
  { name: "Black", swatch: "#000000", words: /\bblack\b/ },
  { name: "Grey", swatch: "#808080", words: /\b(?:grey|gray|charcoal|silver)\b/ },
  { name: "White", swatch: "#ffffff", words: /\b(?:white|cream|ivory|ecru)\b/ },
  { name: "Blue", swatch: "#3d8fc9", words: /\b(?:blue|navy|denim|turquoise|aqua)\b/ },
  { name: "Green", swatch: "#6fa844", words: /\b(?:green|khaki|olive|teal|sage)\b/ },
  { name: "Yellow", swatch: "#f5c300", words: /\b(?:yellow|gold|mustard)\b/ },
  { name: "Orange", swatch: "#e8700a", words: /\borange\b/ },
  { name: "Red", swatch: "#d33a2f", words: /\b(?:red|burgundy|maroon)\b/ },
  { name: "Pink", swatch: "#e57a95", words: /\bpink\b/ },
  { name: "Purple", swatch: "#8344a0", words: /\b(?:purple|lilac|violet)\b/ },
  { name: "Brown", swatch: "#80603f", words: /\b(?:brown|beige|tan)\b/ },
];
export const MULTI = "Multi-colour";

/** Main colours only: "Navy with blue sleeves" is Blue; three or more main colours is also Multi-colour. */
export function productColours(product: Product): string[] {
  const text = (product.garmentDetails?.colour ?? "").toLowerCase();
  const find = (value: string) => COLOURS.filter((c) => c.words.test(value)).map((c) => c.name);
  const main = find(text.split(/\bwith\b/)[0]);
  const names = main.length ? main : find(text);
  return names.length > 2 || /multi|patchwork|camo|plaid|colou?r ?block/.test(text) ? [...names, MULTI] : names;
}

const PRICES: { label: string; min: number; max: number }[] = [
  { label: "Under £20", min: 0, max: 20 },
  { label: "£20 to £39", min: 20, max: 40 },
  { label: "£40 to £59", min: 40, max: 60 },
  { label: "£60 and over", min: 60, max: Infinity },
];

// "Harley Davidson" and "Harley-Davidson" are one brand to a buyer.
const brandKey = (brand: string) => brand.toLowerCase().replace(/[\s-]+/g, " ").trim();

export const FACETS: { id: FacetId; label: string }[] = [
  { id: "gender", label: "Gender" }, { id: "size", label: "Size" }, { id: "price", label: "Price" },
  { id: "colour", label: "Colour" }, { id: "brand", label: "Brand" }, { id: "era", label: "Era" }, { id: "fit", label: "Fit" },
];

export const facetValueLabel = (id: FacetId, value: string) => (id === "gender" ? displayGender(value) : value);

function matchesFacet(product: Product, id: FacetId, value: string, filters: ShopFilters): boolean {
  switch (id) {
    case "gender": return GENDERS.some((g) => g === value && productMatchesGender(product, g));
    case "size": {
      // With a gender picked, use that gender's size on pieces that fit both.
      const genders = GENDERS.filter((g) => filters.gender.includes(g) && productMatchesGender(product, g));
      return genders.length ? genders.some((g) => productMatchesSize(product, value, g)) : productMatchesSize(product, value);
    }
    case "price": return PRICES.some((p) => p.label === value && product.price >= p.min && product.price < p.max);
    case "colour": return productColours(product).includes(value);
    case "brand": return brandKey(product.brand) === brandKey(value);
    case "era": return product.era === value;
    case "fit": return product.fit === value;
  }
}

function matchesTab(product: Product, tab: string): boolean {
  if (tab === "all") return true;
  if (tab === "new") return isNew(product);
  if (tab === "marquee") return product.badge === "RARE";
  return product.category === tab;
}

export function filterProducts(products: Product[], filters: ShopFilters): Product[] {
  return products
    .filter((p) => p.stock > 0 && matchesTab(p, filters.tab) &&
      FACETS.every(({ id }) => !filters[id].length || filters[id].some((value) => matchesFacet(p, id, value, filters))))
    .sort((a, b) =>
      filters.sort === "price-low" ? a.price - b.price
        : filters.sort === "price-high" ? b.price - a.price
          : new Date(b.listedDate).getTime() - new Date(a.listedDate).getTime());
}

/** Choices with something in stock, so a button never leads to an empty list by itself. */
export function facetOptions(products: Product[], id: FacetId): string[] {
  const stock = products.filter((p) => p.stock > 0);
  if (id === "brand") {
    const brands = new Map<string, { name: string; count: number }>();
    for (const { brand } of stock) {
      const entry = brands.get(brandKey(brand));
      if (entry) entry.count++; else brands.set(brandKey(brand), { name: brand, count: 1 });
    }
    return [...brands.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).map((b) => b.name);
  }
  const values: Record<Exclude<FacetId, "brand">, readonly string[]> = {
    gender: GENDERS, size: [...SIZES, ...KIDS_SIZES], price: PRICES.map((p) => p.label),
    colour: [...COLOURS.map((c) => c.name), MULTI], era: ERAS, fit: FITS,
  };
  return values[id].filter((value) => stock.some((p) => matchesFacet(p, id, value, NO_FILTERS)));
}

export function shopTabs(products: Product[]): { value: string; label: string }[] {
  const count = (tab: string) => products.filter((p) => p.stock > 0 && matchesTab(p, tab)).length;
  return [
    { value: "all", label: "All" },
    { value: "new", label: "New in" },
    ...CATEGORIES.map((c) => ({ value: c as string, label: c === "Joggers & Tracksuit Bottoms" ? "Joggers" : c as string })).sort((a, b) => count(b.value) - count(a.value)),
    { value: "marquee", label: "Marquee" },
  ].filter((tab) => count(tab.value) > 0);
}
