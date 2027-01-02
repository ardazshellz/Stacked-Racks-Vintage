"use client";

import { useRef, useState } from "react";
import { saleChannel } from "@/lib/traffic-source";
import { smallImageUrl } from "@/lib/image-cdn";

export interface WebsiteOrder {
  id: string;
  source: string;
  item_id?: string;
  item_name: string;
  photo_url?: string;
  price: number | string;
  postage: number | string;
  total: number | string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  customer_address: string;
  payment_status: string;
  date_of_sale: string;
  fulfilment_status?: string;
  tracking_number?: string;
  customer_email_sent?: boolean;
  heard_from?: string;
  came_from?: string;
  items?: Array<{ id?: string; name?: string; price?: number | string }>;
}

export interface AbandonedCheckout {
  target_id: string;
  created_at: string;
  details: { customer_name?: string; customer_email?: string; customer_phone?: string; items?: string[]; total?: number };
}

const gbp = (value: number | string | undefined) => `£${Number(value ?? 0).toFixed(2)}`;
const when = (value: string) => new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const isPosted = (order: WebsiteOrder) => ["dispatched", "delivered", "returned", "refunded"].includes(order.fulfilment_status ?? "");

function PaymentBadge({ status }: { status: string }) {
  const style = status === "paid" ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/30"
    : status.includes("refund") ? "text-red-300 bg-red-500/10 border-red-500/30"
    : "text-[#F5C300] bg-[#F5C300]/10 border-[#F5C300]/30";
  const label = status === "paid" ? "Payment confirmed" : status.replace(/_/g, " ");
  return <span className={`border px-2 py-1 text-[9px] font-black uppercase tracking-wider ${style}`}>{label}</span>;
}

export interface OrderProduct { id: number | string; size: string; displaySize?: string; sku?: string; imageUrls?: string[] }

const orderItems = (order: WebsiteOrder) => order.items?.length ? order.items : [{ id: order.item_id, name: order.item_name, price: order.price }];

function itemInfo(item: { id?: string }, order: WebsiteOrder, products: OrderProduct[]) {
  const product = products.find((entry) => String(entry.id) === String(item.id ?? ""));
  return { photo: product?.imageUrls?.[0] || (orderItems(order).length === 1 ? order.photo_url : undefined), size: product?.displaySize || product?.size, sku: product?.sku };
}

const toPostFirst = (orders: WebsiteOrder[]) => orders
  .filter((order) => order.source === "stripe" && order.payment_status === "paid" && !isPosted(order))
  .sort((a, b) => b.date_of_sale.localeCompare(a.date_of_sale));

export default function WebsiteOrders({ orders, products, abandoned, onStatus }: {
  orders: WebsiteOrder[];
  products: OrderProduct[];
  abandoned: AbandonedCheckout[];
  onStatus: (order: WebsiteOrder, status: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState("");
  const website = orders.filter((order) => order.source === "stripe");
  const toPost = toPostFirst(website);
  const shown = showAll ? website : toPost;

  const copyAddress = async (order: WebsiteOrder) => {
    await navigator.clipboard.writeText(`${order.customer_name.replace(/\s+/g, " ").trim()}\n${order.customer_address}`);
    setCopied(order.id);
    setTimeout(() => setCopied(""), 2000);
  };

  return (
    <div className="mb-8">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
        <div>
          <p className="text-[#E8500A] text-[10px] font-black uppercase tracking-[0.3em]">Website orders</p>
          <h2 className="text-xl font-black mt-1">{toPost.length ? `${toPost.length} to post` : "Nothing waiting to post"}</h2>
        </div>
        <div className="flex gap-2">
          {([[false, `To post (${toPost.length})`], [true, `All website (${website.length})`]] as const).map(([value, label]) => (
            <button key={label} onClick={() => setShowAll(value)} className={`px-3 py-2 text-[10px] font-black uppercase tracking-wider border ${showAll === value ? "bg-[#F5C300] text-[#0a0a0a] border-[#F5C300]" : "border-white/10 text-[#aaa]"}`}>{label}</button>
          ))}
        </div>
      </div>

      {shown.length === 0 && <p className="bg-[#111] border border-white/8 p-5 text-[#888] text-sm">{showAll ? "No website orders yet." : "Every paid website order is posted."}</p>}

      <div className="grid lg:grid-cols-2 gap-3">
        {shown.map((order) => {
          const items = orderItems(order);
          const status = order.fulfilment_status || "paid";
          return (
            <article key={order.id} className={`bg-[#111] border p-5 ${isPosted(order) ? "border-white/8" : "border-[#E8500A]/50"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div><p className="text-[#E8500A] text-xs font-black">{order.id}</p><p className="text-[#777] text-[10px]">{when(order.date_of_sale)}</p></div>
                <PaymentBadge status={order.payment_status} />
              </div>

              <ul className="border-y border-white/8 py-3 mb-4 space-y-1">
                {items.map((item, index) => {
                  const { photo, size, sku } = itemInfo(item, order, products);
                  return (
                    <li key={index} className="flex items-center gap-3 text-sm">
                      {photo
                        ? <a href={photo} target="_blank" rel="noreferrer" title="Open photo" className="shrink-0"><img loading="lazy" src={smallImageUrl(photo, 400)} alt={item.name ?? "Item"} className="w-16 h-16 object-cover border border-white/10" /></a>
                        : <span className="shrink-0 w-16 h-16 grid place-items-center bg-[#171717] border border-white/10 text-[#555] text-[8px] uppercase">No photo</span>}
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold">{item.name}</span>
                        <span className="flex flex-wrap gap-2 mt-1">
                          {size && <span className="bg-[#F5C300] text-[#0a0a0a] px-2 py-0.5 text-[10px] font-black uppercase">Size {size}</span>}
                          {sku && <span className="text-[#888] text-[10px]">{sku}</span>}
                        </span>
                      </span>
                      <span className="text-[#aaa]">{gbp(item.price)}</span>
                    </li>
                  );
                })}
                <li className="flex justify-between gap-3 text-[11px] text-[#888]"><span>Postage {gbp(order.postage)}</span><span className="text-white font-black">Total {gbp(order.total)}</span></li>
              </ul>

              <div className="grid sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <p className="text-[#666] text-[9px] font-black uppercase tracking-[0.18em] mb-1">Ship to</p>
                  <p className="text-sm font-bold">{order.customer_name}</p>
                  <p className="text-sm whitespace-pre-line text-[#ddd]">{order.customer_address}</p>
                  <button onClick={() => void copyAddress(order)} className="mt-2 border border-white/15 px-2 py-1 text-[9px] font-black uppercase tracking-wider">{copied === order.id ? "Copied" : "Copy name + address"}</button>
                </div>
                <div className="text-sm space-y-1">
                  <p className="text-[#666] text-[9px] font-black uppercase tracking-[0.18em] mb-1">Contact</p>
                  {order.customer_phone && <a href={`tel:${order.customer_phone}`} className="block hover:text-[#F5C300]">{order.customer_phone}</a>}
                  <a href={`mailto:${order.customer_email}`} className="block break-all hover:text-[#F5C300]">{order.customer_email}</a>
                  <p className="text-[10px] pt-1 text-[#aaa]">Found us via: <b className="text-white">{order.heard_from || order.came_from || "Unknown"}</b>{order.heard_from && order.came_from && order.came_from !== order.heard_from ? <span className="text-[#777]"> (site saw {order.came_from})</span> : order.heard_from ? <span className="text-[#777]"> (buyer said)</span> : order.came_from ? <span className="text-[#777]"> (tracked)</span> : null}</p>
                  <p className={`text-[10px] pt-1 ${order.customer_email_sent ? "text-emerald-400" : "text-[#F5C300]"}`}>{order.customer_email_sent ? "✓ Receipt emailed to buyer" : "Receipt not sent yet"}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#888] text-[10px] uppercase tracking-wider mr-1">Status: <b className="text-white">{status}</b></span>
                {order.payment_status === "paid" && !isPosted(order) && <>
                  {status !== "packing" && <button onClick={() => onStatus(order, "packing")} className="border border-white/15 px-3 py-1.5 text-[10px] font-black uppercase">Packing</button>}
                  <button onClick={() => onStatus(order, "dispatched")} className="bg-[#E8500A] px-3 py-1.5 text-[10px] font-black uppercase">Mark posted + email tracking</button>
                </>}
                {status === "dispatched" && <button onClick={() => onStatus(order, "delivered")} className="border border-white/15 px-3 py-1.5 text-[10px] font-black uppercase">Delivered</button>}
                {order.tracking_number && <span className="text-[#F5C300] text-[10px]">Tracking {order.tracking_number}</span>}
              </div>
            </article>
          );
        })}
      </div>

      {abandoned.length > 0 && (
        <details className="mt-3 bg-[#111] border border-[#F5C300]/25">
          <summary className="cursor-pointer px-5 py-3 text-[10px] font-black uppercase tracking-[0.2em] text-[#F5C300]">Unfinished checkouts · {abandoned.length} in last 30 days · not paid, item back on sale</summary>
          <ul className="divide-y divide-white/8">
            {abandoned.map((row) => (
              <li key={row.target_id} className="px-5 py-3 grid sm:grid-cols-[110px_1fr_1fr_80px] gap-2 text-xs">
                <span className="text-[#777]">{when(row.created_at)}</span>
                <span><b>{row.details.customer_name || "No name"}</b><br /><span className="text-[#888] break-all">{row.details.customer_email}{row.details.customer_phone ? ` · ${row.details.customer_phone}` : ""}</span></span>
                <span className="text-[#ccc]">{(row.details.items ?? []).join(", ") || "Item"}</span>
                <span className="font-black sm:text-right">{gbp(row.details.total)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Small strip at the top of Sales: newest website orders still to post, 2 in view, swipe or arrow for up to 5 more. */
export function ToPostStrip({ orders, products, onOpen }: { orders: WebsiteOrder[]; products: OrderProduct[]; onOpen: () => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const waiting = toPostFirst(orders);
  if (!waiting.length) return null;
  const shown = waiting.slice(0, 7);
  const move = (direction: number) => strip.current?.scrollBy({ left: direction * (strip.current.clientWidth / 2), behavior: "smooth" });
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <p className="text-[#E8500A] text-[10px] font-black uppercase tracking-[0.25em] whitespace-nowrap">Website · {waiting.length} to post</p>
        <div className="flex gap-1">
          {shown.length > 2 && <>
            <button onClick={() => move(-1)} aria-label="Previous orders" className="border border-white/15 w-8 h-8 text-sm">‹</button>
            <button onClick={() => move(1)} aria-label="Next orders" className="border border-white/15 w-8 h-8 text-sm">›</button>
          </>}
          <button onClick={onOpen} className="border border-[#E8500A]/60 text-[#E8500A] px-3 h-8 text-[10px] font-black uppercase tracking-wider whitespace-nowrap">Open website sales</button>
        </div>
      </div>
      <div ref={strip} className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 [scrollbar-width:thin]">
        {shown.map((order) => {
          const first = orderItems(order)[0];
          const { photo, size } = itemInfo(first, order, products);
          const town = order.customer_address.split("\n").filter(Boolean).slice(-2, -1)[0] ?? "";
          return (
            <button key={order.id} onClick={onOpen} className="snap-start shrink-0 w-[85%] sm:w-[calc(50%-6px)] flex items-center gap-3 bg-[#111] border border-[#E8500A]/50 p-3 text-left hover:border-[#E8500A]">
              {photo ? <img loading="lazy" src={smallImageUrl(photo, 400)} alt="" className="w-14 h-14 object-cover border border-white/10 shrink-0" /> : <span className="w-14 h-14 shrink-0 bg-[#171717] border border-white/10" />}
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold truncate">{first.name}{orderItems(order).length > 1 ? ` +${orderItems(order).length - 1}` : ""}</span>
                <span className="flex flex-wrap items-center gap-2 mt-1 text-[10px]">
                  {size && <span className="bg-[#F5C300] text-[#0a0a0a] px-1.5 py-0.5 font-black uppercase">Size {size}</span>}
                  <span className="text-[#ccc]">{order.customer_name.replace(/\s+/g, " ")}{town ? ` · ${town}` : ""}</span>
                </span>
                <span className="block text-[#777] text-[10px] mt-1">{when(order.date_of_sale)} · {gbp(order.total)} · paid</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Breakdown({ title, rows, label }: { title: string; rows: Array<[string, { orders: number; money: number }]>; label: (key: string) => string }) {
  return (
    <div className="bg-[#111] border border-white/8 p-5">
      <h3 className="font-black mb-3">{title}</h3>
      {rows.length ? <table className="w-full text-left text-sm"><thead><tr className="border-b border-white/10">{["", "Orders", "Money"].map((heading) => <th key={heading} className="py-2 text-[#888] text-[9px] tracking-[0.16em] uppercase font-black">{heading}</th>)}</tr></thead>
        <tbody>{rows.map(([key, value]) => <tr key={key} className="border-b border-white/5"><td className="py-2 font-semibold">{label(key)}</td><td className="py-2">{value.orders}</td><td className="py-2 font-bold">{gbp(value.money)}</td></tr>)}</tbody></table>
        : <p className="text-[#666] text-sm">No website sales yet.</p>}
    </div>
  );
}

/** The Website sales tab: website-only totals, breakdowns, then every order card. */
export function WebsiteSalesTab({ orders, products, abandoned, onStatus }: {
  orders: WebsiteOrder[];
  products: OrderProduct[];
  abandoned: AbandonedCheckout[];
  onStatus: (order: WebsiteOrder, status: string) => void;
}) {
  const paid = orders.filter((order) => order.source === "stripe" && order.payment_status === "paid");
  const revenue = paid.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const group = (key: (order: WebsiteOrder) => string) => [...paid.reduce((map, order) => {
    const entry = map.get(key(order)) ?? { orders: 0, money: 0 };
    map.set(key(order), { orders: entry.orders + 1, money: entry.money + Number(order.total || 0) });
    return map;
  }, new Map<string, { orders: number; money: number }>())];
  const byChannel = group(saleChannel).sort((a, b) => b[1].orders - a[1].orders);
  const byMonth = group((order) => order.date_of_sale.slice(0, 7)).sort((a, b) => b[0].localeCompare(a[0]));
  const monthName = (key: string) => new Date(`${key}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const stats = [
    ["Website orders", paid.length], ["Website money", gbp(revenue)], ["Average order", gbp(paid.length ? revenue / paid.length : 0)],
    ["To post", toPostFirst(orders).length], ["Unfinished checkouts · 30 days", abandoned.length],
  ];
  return (
    <section>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">{stats.map(([label, value]) => <div key={label} className="bg-[#111] border border-white/8 p-5"><p className="text-[#888] text-[9px] uppercase tracking-[0.18em] mb-2">{label}</p><p className="text-2xl font-black">{value}</p></div>)}</div>
      <div className="grid lg:grid-cols-2 gap-4 mb-8">
        <Breakdown title="By where they found you" rows={byChannel} label={(key) => key} />
        <Breakdown title="By month" rows={byMonth} label={monthName} />
      </div>
      <WebsiteOrders orders={orders} products={products} abandoned={abandoned} onStatus={onStatus} />
    </section>
  );
}
