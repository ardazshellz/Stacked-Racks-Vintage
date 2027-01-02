import "server-only";

import { publicProduct, type Product } from "@/lib/products";
import { rowToProduct, type ProductRow } from "@/lib/product-db";
import { getSupabaseAdmin } from "@/lib/server/supabase";
import { PRODUCT_SETTINGS_NAME, parseProductSettings } from "@/lib/server/product-settings";

import { publicProducts } from "@/lib/listing-schedule";
import { LISTING_COLUMNS, listingProducts } from "@/lib/listing-products";

/** Owner-only fields are stripped unless includePrivate is set (owner views only). */
export async function getPublicProducts(includePrivate = false): Promise<Product[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;

  const rows = (data ?? []) as ProductRow[];
  const settingsRow = rows.find((row) => row.name === PRODUCT_SETTINGS_NAME);
  const settings = parseProductSettings(settingsRow?.description);
  return publicProducts(rows
    .filter((row) => {
      const reserved = row.reserved_until && new Date(row.reserved_until).getTime() > Date.now();
      return row.name !== PRODUCT_SETTINGS_NAME && !reserved;
    })
    .map(rowToProduct), settings)
    .map((product) => (includePrivate ? product : publicProduct(product)));
}

export async function getPublicProduct(id: string, includePrivate = false): Promise<Product | null> {
  const products = await getPublicProducts(includePrivate);
  return products.find((product) => String(product.id) === id) ?? null;
}

/** The small catalogue for home and shop: what is in stock and what RecentlySold shows, plus `item` from a shared link. */
export async function getListingProducts(item?: string): Promise<Product[]> {
  const db = getSupabaseAdmin();
  const page = (from: number, to: number) => db.from("products").select(LISTING_COLUMNS, { count: "exact" })
    .neq("name", PRODUCT_SETTINGS_NAME).order("created_at", { ascending: false }).order("id").range(from, to).throwOnError();
  const [settings, first] = await Promise.all([
    db.from("products").select("description").eq("name", PRODUCT_SETTINGS_NAME).single().throwOnError(),
    page(0, 999),
  ]);
  // Supabase cuts a long reply short (at 1000 rows by default) without an error, so ask for the rest by its count.
  const size = first.data.length || 1;
  const rest = await Promise.all(Array.from({ length: Math.ceil((first.count ?? 0) / size) - 1 }, (_, i) => page((i + 1) * size, (i + 2) * size - 1)));
  return listingProducts([first, ...rest].flatMap((reply) => reply.data as ProductRow[]), settings.data.description, item);
}
