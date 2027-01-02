import HomePageClient from "@/components/HomePageClient";
import { homeProducts } from "@/lib/home-products";
import { EARLY_PRODUCTS_SCRIPT } from "@/lib/live-catalogue";
import { getPublicProducts } from "@/lib/server/catalog";
import { tagHomePage } from "@/lib/server/home-page";
import type { Metadata } from "next";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Served from the CDN. A visit to a copy older than this remakes it in the background, so on a quiet day the copy can be
// hours old: the browser always downloads the live list on arrival (useProducts). Do not put the time of making in the
// page: every remake would then count as new content against Vercel's ISR write allowance.
export const revalidate = 60;
// Together these keep the raw database rows, which hold owner-only fields, out of the build cache.
export const dynamic = "force-static";
export const fetchCache = "force-no-store";

export default async function HomePage() {
  await tagHomePage();
  const products = await homeProducts(getPublicProducts, process.env.NEXT_PHASE === "phase-production-build");

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: EARLY_PRODUCTS_SCRIPT }} />
      <HomePageClient initialProducts={products} />
    </>
  );
}
