import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { getSupabaseAdmin } from "@/lib/server/supabase";
import { DIRECT, landingChannel, saleChannel } from "@/lib/traffic-source";

interface EventRow {
  event_name: string;
  visitor_hash: string;
  session_id: string;
  path: string | null;
  product_id: string | null;
  product_name: string | null;
  referrer_host: string | null;
  created_at: string;
}

export async function GET() {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await getSupabaseAdmin()
    .from("site_events")
    .select("event_name,visitor_hash,session_id,path,product_id,product_name,referrer_host,created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(10_000);
  if (error) return NextResponse.json({ error: "Analytics migration has not been applied yet" }, { status: 503 });

  const rows = (data ?? []) as EventRow[];
  const views = rows.filter((row) => row.event_name === "page_view");
  const products = new Map<string, { id: string; name: string; views: number; clicks: number; carts: number }>();
  for (const row of rows) {
    if (!row.product_id) continue;
    const item = products.get(row.product_id) ?? { id: row.product_id, name: row.product_name || "Unnamed item", views: 0, clicks: 0, carts: 0 };
    if (row.event_name === "product_view") item.views += 1;
    if (row.event_name === "product_click") item.clicks += 1;
    if (row.event_name === "add_to_cart") item.carts += 1;
    products.set(row.product_id, item);
  }
  const { data: parcelCode } = await getSupabaseAdmin().from("promotion_codes").select("redemption_count").eq("code", "STACKER10").maybeSingle();
  // Each visit is credited to where its first page came from (rows are newest first, so the last one wins).
  const visitChannel = new Map<string, string>();
  for (const row of views) visitChannel.set(row.session_id, landingChannel(row.path || "/", row.referrer_host) || DIRECT);
  const channels = new Map<string, { visits: number; sales: number; revenue: number }>();
  const channel = (name: string) => channels.get(name) ?? channels.set(name, { visits: 0, sales: 0, revenue: 0 }).get(name)!;
  for (const name of visitChannel.values()) channel(name).visits += 1;

  const { data: orderRows } = await getSupabaseAdmin().from("orders").select("*").eq("source", "stripe").gte("date_of_sale", since);
  const sales = (orderRows ?? []).filter((order) => order.payment_status === "paid");
  for (const order of sales) {
    const entry = channel(saleChannel(order));
    entry.sales += 1;
    entry.revenue += Number(order.total) || 0;
  }
  const uniqueVisitors = (names: string[]) => new Set(rows.filter((row) => names.includes(row.event_name)).map((row) => row.visitor_hash)).size;

  return NextResponse.json({
    range: "Last 30 days",
    pageViews: views.length,
    visitors: new Set(views.map((row) => row.visitor_hash)).size,
    sessions: new Set(views.map((row) => row.session_id)).size,
    productViews: rows.filter((row) => row.event_name === "product_view").length,
    checkoutStarts: rows.filter((row) => row.event_name === "checkout_started").length,
    parcelVisits: rows.filter((row) => row.event_name === "parcel_visit").length,
    parcelOrders: parcelCode?.redemption_count ?? 0,
    products: [...products.values()].sort((a, b) => (b.views + b.clicks + b.carts) - (a.views + a.clicks + a.carts)).slice(0, 20),
    funnel: [
      { step: "Visited the shop", people: uniqueVisitors(["page_view"]) },
      { step: "Looked at an item", people: uniqueVisitors(["product_view", "product_click"]) },
      { step: "Added to basket", people: uniqueVisitors(["add_to_cart"]) },
      { step: "Started checkout", people: uniqueVisitors(["checkout_started"]) },
    ],
    websiteSales: sales.length,
    websiteRevenue: sales.reduce((sum, order) => sum + (Number(order.total) || 0), 0),
    channels: [...channels].map(([source, value]) => ({ source, ...value })).sort((a, b) => b.sales - a.sales || b.visits - a.visits),
  });
}
