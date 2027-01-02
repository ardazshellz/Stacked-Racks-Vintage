import { productUnavailable, publicProducts, ukDate, type ProductSettings } from "./listing-schedule.ts";
import { rowToProduct, type ProductRow } from "./product-db.ts";
import { publicProduct, type Product } from "./products.ts";

/** What home and shop need. No Vinted copy and no rare badge: nothing there shows them. */
export const LISTING_COLUMNS = "id,name,brand,size,gender,price,category,badge,stock,condition,era,fit,listed_date,description,editorial_story,image_urls,reserved_until,created_at";
export type ListingRow = ProductRow & { created_at: string };

export interface ListingQueries {
  settings(): Promise<ProductSettings>;
  /** Every row with stock, newest created first. */
  inStock(): Promise<ListingRow[]>;
  /** One page of sold rows: newest listed_date first, then newest created. */
  sold(from: number, size: number): Promise<ListingRow[]>;
  byId(ids: string[]): Promise<ListingRow[]>;
}

const SOLD_SHOWN = 8; // RecentlySold shows this many.
const SOLD_PAGE = 100; // Large enough that a second trip to the database is rare.
const ID_BATCH = 100;

/** In-stock pieces plus the newest sold ones, and the sold piece a link asks for. Any failed query throws. */
export async function listingProducts(queries: ListingQueries, item?: string, now = Date.now()): Promise<Product[]> {
  const [settings, inStock, firstPage, asked] = await Promise.all([
    queries.settings(), queries.inStock(), queries.sold(0, SOLD_PAGE), item ? queries.byId([item]) : [],
  ]);
  const visible = (rows: ListingRow[]) => publicProducts(rows
    .filter((row) => !row.reserved_until || Date.parse(row.reserved_until) <= now)
    .map(rowToProduct), settings, now);

  const known = new Set(inStock.map((row) => row.id));
  const sold = new Map<string, ListingRow>();
  const add = (rows: ListingRow[]) => rows.forEach((row) => {
    if (row.stock <= 0 && !known.has(row.id)) { known.add(row.id); sold.set(row.id, row); }
  });
  add(firstPage);
  add(asked);

  // Same order as RecentlySold: date shown, then newest created. Dates and database times sort as text.
  const key = (id: string, date: string) => `${date} ${sold.get(id)!.created_at}`;
  const rank = (p: Product) => key(String(p.id), p.listedDate);
  const newestSold = () => visible([...sold.values()]).sort((a, b) => (rank(a) < rank(b) ? 1 : rank(a) > rank(b) ? -1 : 0));

  // A scheduled release replaces listed_date, so a piece listed long ago can still belong near the top.
  let released = Object.entries(settings.scheduledReleases)
    .filter(([id]) => !productUnavailable(settings, id, now))
    .sort(([, a], [, b]) => b.localeCompare(a));
  let page = firstPage;
  let from = 0;
  let ranked = newestSold();
  for (;;) {
    // Stop once nothing unread can beat the last piece shown. Usually true straight away.
    const last = ranked[SOLD_SHOWN - 1];
    released = released.filter(([id]) => !known.has(id));
    const ids = released.filter(([, at]) => !last || ukDate(at) >= last.listedDate).slice(0, ID_BATCH).map(([id]) => id);
    const end = page.length === SOLD_PAGE ? page[page.length - 1] : undefined;
    const more = end && (!last || `${end.listed_date} ${end.created_at}` > rank(last));
    if (!ids.length && !more) break;
    const [nextPage, byId] = await Promise.all([more ? queries.sold(from += SOLD_PAGE, SOLD_PAGE) : [], ids.length ? queries.byId(ids) : []]);
    page = more ? nextPage : page;
    add(nextPage);
    add(byId);
    ids.forEach((id) => known.add(id));
    ranked = newestSold();
  }

  const soldShown = ranked.filter((p, i) => i < SOLD_SHOWN || String(p.id) === item);
  // Empty fields are left out, or the page would spell out each one for every piece.
  return [...visible(inStock), ...soldShown].map((p) =>
    Object.fromEntries(Object.entries(publicProduct(p)).filter(([, value]) => value !== undefined)) as unknown as Product);
}
