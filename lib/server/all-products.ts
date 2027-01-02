import type { ProductRow } from "../product-db.ts";
import type { ProductSettings } from "../listing-schedule.ts";
import { PRODUCT_SETTINGS_NAME, parseProductSettings } from "../listing-schedule.ts";

// Supabase cuts a reply at its row limit (1000 by default) without an error, oldest rows first.
// The row holding the hidden, deleted and scheduled lists is old, so losing it would make private items public.
const PAGE = 1000;

type Page = PromiseLike<{ data: unknown; error: unknown }>;

/** Every product plus the shop settings. Throws rather than return a list without the settings when those exist. */
export async function readAllProducts(
  readPage: (from: number, to: number) => Page,
  readSettings: () => Promise<ProductSettings>,
): Promise<{ rows: ProductRow[]; settings: ProductSettings }> {
  const all = new Map<string, ProductRow>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await readPage(from, from + PAGE - 1);
    if (error) throw error;
    const page = (data ?? []) as ProductRow[];
    for (const row of page) all.set(row.id, row);
    if (page.length < PAGE) break;
  }
  const rows = [...all.values()];
  const settingsRow = rows.find((row) => row.name === PRODUCT_SETTINGS_NAME);
  return {
    rows: rows.filter((row) => row.name !== PRODUCT_SETTINGS_NAME),
    // Missing when the project's limit is set below 1000: ask for it by name.
    settings: settingsRow ? parseProductSettings(settingsRow.description) : await readSettings(),
  };
}
