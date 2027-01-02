import { isNew, type Product } from "./products.ts";

/** The list stored in the cached home page. */
export async function homeProducts(load: () => Promise<Product[]>, building: boolean): Promise<Product[]> {
  try {
    // The NEW badge is decided here, so an old copy and the browser agree on the first draw.
    return (await load()).map((product) => ({ ...product, isNew: isNew(product) }));
  } catch (error) {
    // Throwing keeps the last good page. Returning [] would store an empty shop. Only a build has no page to fall back on.
    if (!building) throw error;
    console.error("Homepage catalogue load failed during the build:", error);
    return [];
  }
}
