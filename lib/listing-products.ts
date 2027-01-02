import { parseProductSettings, publicProducts, validRelease, type ProductSettings } from "./listing-schedule.ts";
import { rowToProduct, type ProductRow } from "./product-db.ts";
import { publicProduct, recentlySold, type Product } from "./products.ts";

/** What home and shop need. No Vinted copy and no rare badge: nothing there shows them. */
export const LISTING_COLUMNS = "id,name,brand,size,gender,price,category,badge,stock,condition,era,fit,listed_date,description,editorial_story,image_urls,reserved_until";

/** Settings say what is private, so damaged ones must stop the page instead of counting as "nothing is hidden". */
function readSettings(text: string): ProductSettings {
  const saved = JSON.parse(text);
  const list = (value: unknown) => value === undefined || Array.isArray(value);
  if (!saved || typeof saved !== "object" || !list(saved.hiddenProductIds) || !list(saved.deletedProductIds) || !Object.values(saved.scheduledReleases ?? {}).every(validRelease)) {
    throw new Error("Product settings are damaged");
  }
  return parseProductSettings(saved);
}

/** From every row, newest created first: pieces in stock, the ones RecentlySold shows, and the sold piece a link asks for. */
export function listingProducts(rows: ProductRow[], settings: string, item?: string, now = Date.now()): Product[] {
  const visible = publicProducts(rows
    .filter((row) => !row.reserved_until || Date.parse(row.reserved_until) <= now)
    .map(rowToProduct), readSettings(settings), now);
  const sold = new Set(recentlySold(visible));
  return visible
    .filter((p) => p.stock > 0 || sold.has(p) || String(p.id) === item)
    // Empty fields are left out, or the page would spell out each one for every piece.
    .map((p) => Object.fromEntries(Object.entries(publicProduct(p)).filter(([, value]) => value !== undefined)) as unknown as Product);
}
