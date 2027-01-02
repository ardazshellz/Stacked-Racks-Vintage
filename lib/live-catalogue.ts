import type { NavItem } from "./nav-items.ts";
import type { Product } from "./products.ts";

/** The reply's data, or null if the download failed, broke off halfway or is not what we asked for. Callers keep what they show. */
async function load<T>(url: string, pick: (data: unknown) => T | null): Promise<T | null> {
  try {
    const response = await fetch(url, { cache: "no-store" });
    return response.ok ? pick(await response.json()) : null;
  } catch {
    return null;
  }
}

/** A failed database read comes back as an empty list with databaseReady: false; that is not "everything sold". */
export const loadProducts = () => load<Product[]>("/api/products", (data) => {
  const reply = data as { products?: Product[]; databaseReady?: boolean } | null;
  return reply?.databaseReady !== false && Array.isArray(reply?.products) ? reply.products : null;
});

export const loadMenu = () => load<NavItem[]>("/api/menu", (data) => (Array.isArray(data) ? data : null));
