export const STANDARD_POSTAGE = 3.99;
export const FREE_SHIPPING_THRESHOLD = 45;
// Royal Mail International Tracked, small parcel up to 2kg (checked Dec 2026):
// Europe £9.95–£16.05, rest of world £20.20–£29.90. Flat zone prices cover the dearest country in each zone.
export const EUROPE_POSTAGE = 16;
export const WORLD_POSTAGE = 30;
export const UK = "United Kingdom";
export const US = "United States";

export const EUROPE_COUNTRIES = [
  "Austria", "Belgium", "Bulgaria", "Croatia", "Cyprus", "Czech Republic", "Denmark", "Estonia", "Finland", "France",
  "Germany", "Greece", "Hungary", "Iceland", "Ireland", "Italy", "Latvia", "Lithuania", "Luxembourg", "Malta",
  "Netherlands", "Norway", "Poland", "Portugal", "Romania", "Slovakia", "Slovenia", "Spain", "Sweden", "Switzerland",
] as const;

export const WORLD_COUNTRIES = [
  "Australia", "Brazil", "Canada", "China", "Hong Kong", "India", "Israel", "Japan", "Malaysia", "Mexico",
  "New Zealand", "Saudi Arabia", "Singapore", "South Africa", "South Korea", "Taiwan", "Thailand", "Turkey",
  "United Arab Emirates", "United States",
] as const;

export const SHIPPING_COUNTRIES: readonly string[] = [UK, ...EUROPE_COUNTRIES, ...WORLD_COUNTRIES];

export function shippingZone(country: string = UK): "uk" | "europe" | "world" | null {
  if (country === UK) return "uk";
  if ((EUROPE_COUNTRIES as readonly string[]).includes(country)) return "europe";
  if ((WORLD_COUNTRIES as readonly string[]).includes(country)) return "world";
  return null;
}

// Pass the item subtotal after any discounts, rounded per item in discountedPrices.
export function calculatePostage(subtotal: number, country: string = UK) {
  const zone = shippingZone(country);
  if (zone === "europe") return EUROPE_POSTAGE;
  if (zone === "world") return WORLD_POSTAGE;
  return Math.round(subtotal * 100) >= FREE_SHIPPING_THRESHOLD * 100 ? 0 : STANDARD_POSTAGE;
}

export function postageLabel(country: string = UK) {
  return shippingZone(country) === "uk" ? "UK tracked delivery" : "International tracked delivery";
}

export function qualifiesForFreeShipping(subtotal: number) {
  return calculatePostage(subtotal) === 0;
}

export function buyButtonDeliveryText(price: number) {
  return qualifiesForFreeShipping(price)
    ? "Free tracked UK delivery. 14-day returns."
    : `£${STANDARD_POSTAGE.toFixed(2)} tracked UK delivery, free from £${FREE_SHIPPING_THRESHOLD}. 14-day returns.`;
}

/** One address part per line. The postcode stays last because the admin order list reads it from there. */
export function deliveryAddress({ addressLine, flat, city, state, postcode, country }: {
  addressLine: string; flat: string; city: string; state: string; postcode: string; country: string;
}): string {
  const town = [city.trim(), country === US ? state.trim() : ""].filter(Boolean).join(", ");
  return [addressLine.trim(), flat.trim(), town, postcode.trim().toUpperCase()].filter(Boolean).join("\n");
}
