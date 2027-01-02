import "server-only";

import { revalidateTag, unstable_cache } from "next/cache";
import { after } from "next/server";

const HOME_TAG = "home-page";
const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "https://stackedracksvintage.co.uk";

/** Next only takes page tags through a cached call, so this stores nothing but the tag. */
export const tagHomePage = unstable_cache(async () => null, [HOME_TAG], { tags: [HOME_TAG] });

/**
 * Wraps an admin write so the cached home page is remade straight after it.
 * The old copy is marked old, not dropped: with the database down, a dropped page would be a 500 until it is back.
 */
export const thenRemakeHome = (write: (req: Request) => Promise<Response>) => async (req: Request) => {
  const response = await write(req);
  // 4xx means rejected before anything was saved. A 500 may have saved in part.
  if (response.status >= 400 && response.status < 500) return response;
  revalidateTag(HOME_TAG, "max");
  // Only production: a preview would call the live site.
  if (process.env.VERCEL_ENV === "production") after(async () => {
    await new Promise((done) => setTimeout(done, 1000)); // Lets the mark reach the whole CDN.
    await fetch(baseUrl, { cache: "no-store", signal: AbortSignal.timeout(10_000) }).then((page) => page.arrayBuffer()).catch(() => {});
    // A remake that read the database before this write may have been stored after the first mark.
    // Written out because Next ignores a second identical call in one request; "max" also means a year.
    revalidateTag(HOME_TAG, { expire: 31_536_000 });
  });
  return response;
};
