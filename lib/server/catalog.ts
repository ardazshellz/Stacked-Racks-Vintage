import "server-only";

import { publicProduct, type Product } from "@/lib/products";
import { rowToProduct } from "@/lib/product-db";
import { readAllProducts } from "@/lib/server/all-products";
import { getSupabaseAdmin } from "@/lib/server/supabase";
import { getProductSettings } from "@/lib/server/product-settings";

import { publicProducts } from "@/lib/listing-schedule";

export function loadAllProducts() {
  return readAllProducts((from, to) => getSupabaseAdmin()
    .from("products")
    .select("*")
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, to), getProductSettings);
}

/** Owner-only fields are stripped unless includePrivate is set (owner views only). */
export async function getPublicProducts(includePrivate = false): Promise<Product[]> {
  const { rows, settings } = await loadAllProducts();
  return publicProducts(rows
    .filter((row) => {
      const reserved = row.reserved_until && new Date(row.reserved_until).getTime() > Date.now();
      return !reserved;
    })
    .map(rowToProduct), settings)
    .map((product) => (includePrivate ? product : publicProduct(product)));
}

export async function getPublicProduct(id: string, includePrivate = false): Promise<Product | null> {
  const products = await getPublicProducts(includePrivate);
  return products.find((product) => String(product.id) === id) ?? null;
}
