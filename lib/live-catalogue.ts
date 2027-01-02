import type { NavItem } from "./nav-items.ts";
import type { Product } from "./products.ts";

const PRODUCTS_URL = "/api/products";

declare global { var srEarlyProducts: Promise<Response> | undefined; }

/** Runs inside the cached home page, so the live list is on its way before React has even loaded. loadProducts picks it up. */
export const EARLY_PRODUCTS_SCRIPT = `(srEarlyProducts=fetch("${PRODUCTS_URL}",{cache:"no-store"})).catch(()=>{})`;

/** The reply's data, or null if the download failed, broke off halfway or is not what we asked for. Callers keep what they show. */
async function load<T>(url: string, pick: (data: unknown) => T | null, early?: Promise<Response>): Promise<T | null> {
  try {
    const response = await (early ?? fetch(url, { cache: "no-store" }));
    return response.ok ? pick(await response.json()) : null;
  } catch {
    return null;
  }
}

/** A failed database read comes back as an empty list with databaseReady: false; that is not "everything sold". */
export function loadProducts() {
  const early = globalThis.srEarlyProducts;
  globalThis.srEarlyProducts = undefined; // Used once: every later refresh is a new download.
  return load<Product[]>(PRODUCTS_URL, (data) => {
    const reply = data as { products?: Product[]; databaseReady?: boolean } | null;
    return reply?.databaseReady !== false && Array.isArray(reply?.products) ? reply.products : null;
  }, early);
}

export const loadMenu = () => load<NavItem[]>("/api/menu", (data) => (Array.isArray(data) ? data : null));
