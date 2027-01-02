import "server-only";

import { publicProduct, type Product } from "@/lib/products";
import { rowToProduct, type ProductRow } from "@/lib/product-db";
import { getSupabaseAdmin } from "@/lib/server/supabase";
import { getProductSettings, PRODUCT_SETTINGS_NAME, parseProductSettings } from "@/lib/server/product-settings";

import { publicProducts } from "@/lib/listing-schedule";
import { LISTING_COLUMNS, listingProducts, type ListingRow } from "@/lib/listing-products";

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

// Supabase returns at most 1000 rows per request by default and says nothing when it cuts a list short.
const DB_PAGE = 1000;

/** The small catalogue for home and shop: what is in stock and what RecentlySold shows, plus `item` from a shared link. */
export async function getListingProducts(item?: string): Promise<Product[]> {
  // Anything but a real id would make the database refuse the query and empty the shop.
  const id = item && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(item) ? item : undefined;
  const rows = () => getSupabaseAdmin().from("products").select(LISTING_COLUMNS).neq("name", PRODUCT_SETTINGS_NAME);
  const read = async (query: PromiseLike<{ data: unknown; error: unknown }>) => {
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as ListingRow[];
  };
  return listingProducts({
    settings: getProductSettings,
    inStock: async () => {
      const all: ListingRow[] = [];
      for (let size = DB_PAGE; size === DB_PAGE;) {
        const page = await read(rows().gt("stock", 0).order("created_at", { ascending: false }).order("id").range(all.length, all.length + DB_PAGE - 1));
        all.push(...page);
        size = page.length;
      }
      return all;
    },
    sold: (from, size) => read(rows().lte("stock", 0).order("listed_date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, from + size - 1)),
    byId: (ids) => read(rows().in("id", ids)),
  }, id);
}
