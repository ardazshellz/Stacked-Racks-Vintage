import type { Product } from "./products.ts";

/** UK dress sizes as the shop labels its women's pieces. */
export const WOMENS_UK_SIZES: Record<string, string> = { XS: "6", S: "8", M: "10–12", L: "12–14" };

export function productMeasurements(product: Product): [string, string][] {
  const d = product.garmentDetails;
  return ([["Pit to pit", d?.pitToPit], ["Length", d?.length], ["Sleeve", d?.sleeve]] as [string, string | undefined][])
    .filter((entry): entry is [string, string] => Boolean(entry[1]?.trim()));
}

/** Older listings only have measurements in the description. */
export function hasMeasurements(product: Product): boolean {
  return productMeasurements(product).length > 0 ||
    /pit[ -]to[ -]pit|p2p|(?:waist|chest|length|inseam|inside leg)\W{0,3}(?:approx\w*\W*)?\d/i.test(product.description);
}

export const NO_MEASUREMENTS = "We do not have measurements for this piece. Go by the fit shown, and return it within 14 days if it is not right.";
