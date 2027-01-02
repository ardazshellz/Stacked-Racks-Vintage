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

/** The small list home and shop start with. An empty one means everything sold; a failed read is not a good reply. */
export const loadProducts = () => load<Product[]>("/api/listing", (data) => {
  const products = (data as { products?: Product[] } | null)?.products;
  return Array.isArray(products) ? products : null;
});

export const loadMenu = () => load<NavItem[]>("/api/menu", (data) => (Array.isArray(data) ? data : null));
