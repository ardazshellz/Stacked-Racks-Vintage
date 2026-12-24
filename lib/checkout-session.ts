export const PENDING_CHECKOUT_KEY = "stacked-racks-pending-checkout";

export function validCheckoutSessionId(value: unknown): value is string {
  return typeof value === "string" && /^cs_(?:test|live)_[A-Za-z0-9]{16,200}$/.test(value);
}

export function checkoutReturnPath(itemId: string | undefined, cartMode: boolean): string {
  return cartMode ? "/checkout?cart=true&order=cancelled" : `/checkout?item=${encodeURIComponent(itemId ?? "")}&order=cancelled`;
}
