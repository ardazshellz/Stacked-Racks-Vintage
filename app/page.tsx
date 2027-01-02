import HomePageClient from "@/components/HomePageClient";
import { homeProducts } from "@/lib/home-products";
import { EARLY_PRODUCTS_SCRIPT } from "@/lib/live-catalogue";
import { getPublicProducts } from "@/lib/server/catalog";
import type { Metadata } from "next";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Served from the CDN. A visit to a copy older than this remakes it in the background, so on a quiet day the copy can be
// hours old: the browser always downloads the live list on arrival (useProducts). Do not put the time of making in the
// page: every remake would then count as new content against Vercel's ISR write allowance.
export const revalidate = 60;

export default async function HomePage() {
  const products = await homeProducts(getPublicProducts, process.env.NEXT_PHASE === "phase-production-build");

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: EARLY_PRODUCTS_SCRIPT }} />
      <HomePageClient initialProducts={products} />
    </>
  );
}
