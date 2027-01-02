import ShopPageClient from "@/components/ShopPageClient";
import { getListingProducts } from "@/lib/server/listing";

export const dynamic = "force-dynamic";

export default async function ShopPage({ searchParams }: { searchParams: Promise<{ item?: string | string[] }> }) {
  // A shared link can point at a sold piece that is no longer in the list.
  const { item } = await searchParams;
  const products = await getListingProducts([item].flat()[0]).catch((error) => {
    console.error("Shop catalogue load failed:", error);
    return [];
  });

  return <ShopPageClient initialProducts={products} />;
}
