import { productMatchesGender, productSizes, websiteProductTitle, type Product, type ProductGender } from "./products.ts";

/** Normalise buyer searches without requiring punctuation or diacritics to match. */
function normalise(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u0027\u2019\u2018]/g, "")
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .toLowerCase()
    .replace(/\b(?:tees?|t ?shirts?)\b/g, "tshirt")
    .replace(/\b(?:xx|extra extra|2x) ?l(?:arge)?\b/g, "xxlarge")
    .replace(/\b(?:x|extra) ?large\b/g, "xlarge")
    .replace(/\b(?:x|extra) ?small\b/g, "xsmall")
    .replace(/\bgray\b/g, "grey")
    .replace(/\s+/g, " ")
    .trim();
}

// Buyer shorthand for brands stocked by the shop. Whole words only, so an alias
// cannot accidentally change a longer name.
const BRAND_ALIASES: Record<string, string> = {
  tnf: "north face",
  northface: "north face",
  rl: "ralph lauren",
  stoney: "stone island",
};

// Built into every listing from its size, section and type, so nothing has to be typed in by hand.
const SIZE_WORDS: Record<string, string> = { XS: "xs xsmall", S: "s small", M: "m medium", L: "l large", XL: "xl xlarge", XXL: "xxl xxlarge" };
const GENDER_WORDS: Record<ProductGender, string> = { Mens: "mens", Womens: "womens ladies uk", Kids: "kids childrens youth" };
const CATEGORY_WORDS: Record<string, string> = {
  "T-Shirts & Tops": "tshirt top", Hoodies: "hoodie hoody", Jackets: "jacket coat", Sweatshirts: "sweatshirt sweater jumper",
  Tracksuits: "tracksuit", "Joggers & Tracksuit Bottoms": "joggers trackies sweatpants", Trousers: "trousers pants",
  Shorts: "shorts", "Football Shirts": "football shirt jersey", Headwear: "hat cap", "Bags & Backpacks": "bag backpack", Shoes: "shoes trainers",
};
// Nobody types "band tee" into a listing, so the stocked bands are named here.
const BANDS = /\b(?:nirvana|metallica|iron maiden|guns n roses|pink floyd|litfiba|amberian dawn)\b/;
const ADULT_SIZE = /^(?:xs|xsmall|s|small|m|medium|l|large|xl|xlarge|xxl|xxlarge)$/;
const FILLER = new Set(["size", "sized", "in", "a", "an", "for", "with", "and", "the"]);

function genderAsked(words: string[]): ProductGender | undefined {
  if (words.some((w) => /^(?:mens?|males?|guys)$/.test(w))) return "Mens";
  if (words.some((w) => /^(?:wom[ae]ns?|ladies|females?|girls?)$/.test(w))) return "Womens";
  if (words.some((w) => /^(?:kids?|childrens?|youths?)$/.test(w))) return "Kids";
}

// One keystroke filters every product, often twice, so the query is parsed once and each product's
// words are prepared once. Products are read-only: a changed product arrives as a new object.
let lastQuery: { query: string; typed: number; gender?: ProductGender; words: string[] } | undefined;
const preparedWords = new WeakMap<Product, Partial<Record<ProductGender | "any", string[]>>>();

function parseQuery(query: string) {
  if (lastQuery?.query === query) return lastQuery;
  const typed = normalise(query).split(" ").filter((word) => word && !FILLER.has(word))
    .flatMap((word) => (BRAND_ALIASES[word] ?? word).split(" "));
  const words = typed.filter((word) => genderAsked([word]) === undefined);
  return (lastQuery = { query, typed: typed.length, gender: genderAsked(typed), words });
}

function listingWords(product: Product, gender?: ProductGender): string[] {
  // "Tagged L" is what the label says, not the size it fits.
  const shownSize = gender && product.secondaryGender ? "" : normalise((product.displaySize ?? "").replace(/\(tagged[^)]*\)/i, ""));
  const title = normalise(websiteProductTitle(product.name));

  const listing = normalise([
    title,
    product.brand,
    ...productSizes(product, gender).map((size) => `${size} ${SIZE_WORDS[size] ?? ""}`),
    shownSize,
    ...shownSize.split(" ").map((word) => SIZE_WORDS[word.toUpperCase()]),
    BANDS.test(title) && "band music rock",
    product.gender && GENDER_WORDS[product.gender],
    product.secondaryGender && GENDER_WORDS[product.secondaryGender],
    product.category,
    CATEGORY_WORDS[product.category],
    product.era,
    product.fit,
    product.garmentDetails?.colour,
  ].filter(Boolean).join(" ")).split(" ");
  // Jeans say "W32", buyers type "32".
  for (const word of [...listing]) if (/^w\d{2}$/.test(word)) listing.push(word.slice(1), "waist");

  return listing;
}

export function productMatchesSearch(product: Product, query: string): boolean {
  const { typed, gender, words } = parseQuery(query);
  if (!typed) return true;

  // "Women's medium" must use the women's size of a piece that fits both.
  if (gender && !productMatchesGender(product, gender)) return false;
  // A plain "medium" means an adult medium; youth sizes need "kids" or "youth".
  if (!gender && product.gender === "Kids" && words.some((word) => ADULT_SIZE.test(word))) return false;

  let byGender = preparedWords.get(product);
  if (!byGender) preparedWords.set(product, (byGender = {}));
  const listing = (byGender[gender ?? "any"] ??= listingWords(product, gender));

  // Two letters or fewer, and numbers, must match a whole word: "S" is a size, not any word with an s in it.
  // Longer words match the start of a word, so results appear while typing, and a plural finds the singular.
  return words.every((word) => {
    const start = word.length > 3 ? word.replace(/s$/, "") : word;
    return listing.some((text) => (word.length <= 2 || /^\d+$/.test(word) ? text === word : text.startsWith(start)));
  });
}
