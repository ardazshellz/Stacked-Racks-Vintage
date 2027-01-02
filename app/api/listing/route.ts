import { NextResponse } from "next/server";
import { getListingProducts } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

/** The same small list home and shop start with, for refreshing them in the browser. */
export async function GET() {
  try {
    return NextResponse.json({ products: await getListingProducts() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Listing load failed:", error);
    return NextResponse.json({ error: "Listing unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
