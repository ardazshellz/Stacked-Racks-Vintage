import type { Product } from "./products";

/** Normalise buyer searches without requiring punctuation or diacritics to match. */
function normalise(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u0027\u2019\u2018]/g, "")
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .toLowerCase()
    .replace(/\b(?:tees?|t ?shirts?)\b/g, "t shirt")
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

export function productMatchesSearch(product: Product, query: string): boolean {
  const words = normalise(query).split(" ").filter(Boolean)
    .flatMap((word) => (BRAND_ALIASES[word] ?? word).split(" "));
  if (!words.length) return true;

  const searchable = normalise([
    product.name,
    product.brand,
    product.size,
    product.secondarySize,
    product.displaySize,
    product.category,
    product.era,
    product.fit,
    product.garmentDetails?.colour,
  ].filter(Boolean).join(" "));

  return words.every((word) => searchable.includes(word));
}
