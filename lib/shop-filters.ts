import { CATEGORIES, displayGender, ERAS, FITS, GENDERS, isNew, KIDS_SIZES, productMatchesGender, productMatchesSize, SIZES, type Product } from "./products.ts";

export type FacetId = "gender" | "size" | "price" | "colour" | "brand" | "era" | "fit";
export type SortBy = "mix" | "newest" | "price-low" | "price-high";
/** "all", "new", "under20", "marquee" or a product category. */
export interface ShopFilters extends Record<FacetId, string[]> { tab: string; sort: SortBy }

export const NO_FILTERS: ShopFilters = { tab: "all", sort: "mix", gender: [], size: [], price: [], colour: [], brand: [], era: [], fit: [] };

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
  { label: "Under £15", min: 0, max: 15 },
  { label: "£15 to £29", min: 15, max: 30 },
  { label: "£30 to £44", min: 30, max: 45 },
  { label: "£45 and over", min: 45, max: Infinity },
];

// "Harley Davidson" and "Harley-Davidson" are one brand to a buyer.
const brandKey = (brand: string) => brand.toLowerCase().replace(/[\s-]+/g, " ").trim();

export const FACETS: { id: FacetId; label: string }[] = [
  { id: "gender", label: "Gender" }, { id: "size", label: "Size" }, { id: "price", label: "Price" },
  { id: "colour", label: "Colour" }, { id: "brand", label: "Brand" }, { id: "era", label: "Era" }, { id: "fit", label: "Fit" },
];

const genderLabel = (gender: string) => (gender === "Kids" ? "Kids" : displayGender(gender));
export const facetValueLabel = (id: FacetId, value: string) => (id === "gender" ? genderLabel(value) : value);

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
  if (tab === "under20") return product.price < 20;
  if (tab === "marquee") return product.badge === "RARE";
  return product.category === tab;
}

const newestFirst = (a: Product, b: Product) => new Date(b.listedDate).getTime() - new Date(a.listedDate).getTime();

/** Shop front order: a standout piece, then an affordable one, and so on. Pieces with only one or two photos wait at the back of each group. */
export function mixProducts(products: Product[]): Product[] {
  const order = (a: Product, b: Product) => Number((b.imageUrls?.length ?? 0) > 2) - Number((a.imageUrls?.length ?? 0) > 2) || newestFirst(a, b);
  const isStandout = (p: Product) => p.badge === "RARE" || p.price >= 30;
  const standout = products.filter(isStandout).sort(order);
  const affordable = products.filter((p) => !isStandout(p)).sort(order);
  return Array.from({ length: Math.max(standout.length, affordable.length) }, (_, i) => [standout[i], affordable[i]]).flat().filter(Boolean);
}

export function filterProducts(products: Product[], filters: ShopFilters): Product[] {
  const matches = products
    .filter((p) => p.stock > 0 && matchesTab(p, filters.tab) &&
      FACETS.every(({ id }) => !filters[id].length || filters[id].some((value) => matchesFacet(p, id, value, filters))));
  if (filters.sort === "price-low") return matches.sort((a, b) => a.price - b.price);
  if (filters.sort === "price-high") return matches.sort((a, b) => b.price - a.price);
  // "New in" always means newest first.
  return filters.sort === "newest" || filters.tab === "new" ? matches.sort(newestFirst) : mixProducts(matches);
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

const CATEGORY_LABEL: Record<string, string> = { "Joggers & Tracksuit Bottoms": "Joggers" };
const isGender = (tab: string) => (GENDERS as readonly string[]).includes(tab);

/** Sizes in stock for one gender. Men's M and women's M are different sizes, so they are never offered together. */
export function sizeOptions(products: Product[], gender: string): string[] {
  const filters = { ...NO_FILTERS, gender: [gender] };
  const stock = products.filter((p) => p.stock > 0 && matchesFacet(p, "gender", gender, filters));
  return [...SIZES, ...KIDS_SIZES].filter((size) => stock.some((p) => matchesFacet(p, "size", size, filters)));
}

/** Picks one gender (or unpicks it) and drops sizes that gender does not have. */
export function pickGender(products: Product[], filters: ShopFilters, gender: string): ShopFilters {
  if (filters.gender.length === 1 && filters.gender[0] === gender) return { ...filters, gender: [], size: [] };
  const sizes = sizeOptions(products, gender);
  return { ...filters, gender: [gender], size: filters.size.filter((s) => sizes.includes(s)) };
}

type Tab = { value: string; label: string };

/** Who it is for (plus the two collections) on the first row, what it is on the second. Types follow the gender picked. */
export function shopTabs(products: Product[], filters: ShopFilters = NO_FILTERS): { sections: Tab[]; types: Tab[] } {
  const stock = products.filter((p) => p.stock > 0);
  const inGender = filters.gender.length ? stock.filter((p) => filters.gender.some((g) => matchesFacet(p, "gender", g, NO_FILTERS))) : stock;
  const count = (tab: string, from = stock) => from.filter((p) => (isGender(tab) ? matchesFacet(p, "gender", tab, NO_FILTERS) : matchesTab(p, tab))).length;
  const tabs = (values: string[]) => values.map((value) => ({ value, label: tabLabel(value) }));
  return {
    sections: tabs(["all", ...GENDERS, "new", "under20", "marquee"].filter((tab) => count(tab) > 0)),
    // The type already picked stays, so it can be switched off.
    types: tabs([...CATEGORIES].filter((tab) => tab === filters.tab || count(tab, inGender) > 0).sort((a, b) => count(b, inGender) - count(a, inGender))),
  };
}

export function tabLabel(tab: string): string {
  if (tab === "all") return "All";
  if (tab === "new") return "New In";
  if (tab === "under20") return "Under £20";
  if (tab === "marquee") return "Marquee";
  return isGender(tab) ? genderLabel(tab) : CATEGORY_LABEL[tab] ?? tab;
}

/** Men's and Women's sit in the tab row but combine with a type, so "Men's" then "Jackets" works. */
export function tabActive(filters: ShopFilters, tab: string): boolean {
  if (tab === "all") return filters.tab === "all" && !filters.gender.length;
  return isGender(tab) ? filters.gender.includes(tab) : filters.tab === tab;
}

/** Tapping a tab that is already on turns it off. */
export function pressTab(filters: ShopFilters, tab: string): ShopFilters {
  if (tab === "all") return { ...filters, tab: "all", gender: [] };
  if (isGender(tab)) return { ...filters, gender: filters.gender.includes(tab) ? filters.gender.filter((g) => g !== tab) : [tab] };
  return { ...filters, tab: filters.tab === tab ? "all" : tab };
}

/** "Men's Jackets", "Women's", "New in" ... or "" when nothing narrows it. */
export function shopTitle(filters: ShopFilters): string {
  return [
    filters.gender.length === 1 ? genderLabel(filters.gender[0]) : "",
    filters.tab === "all" ? "" : tabLabel(filters.tab),
  ].filter(Boolean).join(" ");
}

/** Reads the shop address. The menu links use gender, brand, size, category, new, rare and era. */
export function filtersFromParams(params: URLSearchParams, products: Product[]): ShopFilters {
  const category = params.get("category") ?? "";
  const sort = params.get("sort");
  const brands = facetOptions(products, "brand");
  const filters: ShopFilters = {
    ...NO_FILTERS,
    tab: params.get("new") === "true" ? "new" : params.get("rare") === "true" ? "marquee" : params.get("under") === "20" ? "under20" : (CATEGORIES as readonly string[]).includes(category) ? category : "all",
    sort: sort === "price-low" || sort === "price-high" || sort === "newest" ? sort : "mix",
  };
  for (const { id } of FACETS) filters[id] = [...new Set(params.getAll(id))];
  // Old shared links may hold a price range that no longer exists.
  filters.price = filters.price.filter((label) => PRICES.some((p) => p.label === label));
  // A link to a brand that has sold out shows the rest of the shop instead of an empty page.
  filters.brand = brands.filter((name) => filters.brand.some((b) => brandKey(b) === brandKey(name)));
  return filters;
}

export function filtersToParams(filters: ShopFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.tab === "new") params.set("new", "true");
  else if (filters.tab === "marquee") params.set("rare", "true");
  else if (filters.tab === "under20") params.set("under", "20");
  else if (filters.tab !== "all") params.set("category", filters.tab);
  for (const { id } of FACETS) for (const value of filters[id]) params.append(id, value);
  if (filters.sort !== "mix") params.set("sort", filters.sort);
  return params;
}
