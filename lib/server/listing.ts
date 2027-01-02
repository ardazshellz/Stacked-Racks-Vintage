import "server-only";

import { LISTING_COLUMNS, listingProducts } from "@/lib/listing-products";
import type { ProductRow } from "@/lib/product-db";
import type { Product } from "@/lib/products";
import { PRODUCT_SETTINGS_NAME } from "@/lib/server/product-settings";
import { getSupabaseAdmin } from "@/lib/server/supabase";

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
