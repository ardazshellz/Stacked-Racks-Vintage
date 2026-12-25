import type { Product } from "./products.ts";

/** UK dress sizes as the shop labels its women's pieces. */
export const WOMENS_UK_SIZES: Record<string, string> = { XS: "6", S: "8", M: "10–12", L: "12–14" };

export function productMeasurements(product: Product): [string, string][] {
  const d = product.garmentDetails;
  return ([["Pit to pit", d?.pitToPit], ["Length", d?.length], ["Sleeve", d?.sleeve]] as [string, string | undefined][])
    .filter((entry): entry is [string, string] => Boolean(entry[1]?.trim()));
}

/** Label sizes that need explaining: jeans marked W/L, and youth M. */
export function sizeNote(product: Product): string {
  const label = product.displaySize ?? product.size;
  const jeans = /W(\d{2})(?:\s*L(\d{2}))?/i.exec(label);
  if (jeans) return `W${jeans[1]} means a ${jeans[1]} inch waist${jeans[2] ? `, and L${jeans[2]} means a ${jeans[2]} inch inside leg` : ""}.`;
  if (product.gender === "Kids" && /youths?\W*m\b/i.test(label)) return "Youth M is a children's size, usually worn at about 10 to 12 years. Brands differ, so go by the measurements.";
  return "";
}

/** Older listings only have measurements in the description. */
export function hasMeasurements(product: Product): boolean {
  return productMeasurements(product).length > 0 ||
    /pit[ -]to[ -]pit|p2p|(?:waist|chest|length|inseam|inside leg)\W{0,3}(?:approx\w*\W*)?\d/i.test(product.description);
}

export const NO_MEASUREMENTS = "We do not have measurements for this piece. Go by the fit shown, and return it within 14 days if it is not right.";
