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
const FILLER = new Set(["size", "sized", "in", "a", "an", "for", "with", "and", "the"]);

function genderAsked(words: string[]): ProductGender | undefined {
  if (words.some((w) => /^(?:mens?|males?|guys)$/.test(w))) return "Mens";
  if (words.some((w) => /^(?:wom[ae]ns?|ladies|females?|girls?)$/.test(w))) return "Womens";
  if (words.some((w) => /^(?:kids?|childrens?|youths?)$/.test(w))) return "Kids";
}

export function productMatchesSearch(product: Product, query: string): boolean {
  const typed = normalise(query).split(" ").filter((word) => word && !FILLER.has(word))
    .flatMap((word) => (BRAND_ALIASES[word] ?? word).split(" "));
  if (!typed.length) return true;

  // "Women's medium" must use the women's size of a piece that fits both.
  const gender = genderAsked(typed);
  if (gender && !productMatchesGender(product, gender)) return false;
  const words = typed.filter((word) => genderAsked([word]) === undefined);

  const listing = normalise([
    websiteProductTitle(product.name),
    product.brand,
    ...productSizes(product, gender).map((size) => `${size} ${SIZE_WORDS[size] ?? ""}`),
    gender && product.secondaryGender ? "" : product.displaySize,
    product.gender && GENDER_WORDS[product.gender],
    product.secondaryGender && GENDER_WORDS[product.secondaryGender],
    product.category,
    CATEGORY_WORDS[product.category],
    product.era,
    product.fit,
    product.garmentDetails?.colour,
  ].filter(Boolean).join(" ")).split(" ");

  // Two letters or fewer, and numbers, must match a whole word: "S" is a size, not any word with an s in it.
  // Longer words match the start of a word, so results appear while typing, and a plural finds the singular.
  return words.every((word) => {
    const start = word.length > 3 ? word.replace(/s$/, "") : word;
    return listing.some((text) => (word.length <= 2 || /^\d+$/.test(word) ? text === word : text.startsWith(start)));
  });
}
