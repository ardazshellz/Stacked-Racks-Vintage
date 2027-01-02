import { NextResponse } from "next/server";
import { buildNavItems } from "@/lib/nav-items";
import { getPublicProducts } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

/** Just the top menu's links, for pages that do not load the catalogue themselves. */
export async function GET() {
  try {
    return NextResponse.json(buildNavItems(await getPublicProducts()), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Menu load failed:", error);
    return NextResponse.json({ error: "Menu unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
