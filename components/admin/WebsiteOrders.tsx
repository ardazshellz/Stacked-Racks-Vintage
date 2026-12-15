"use client";

import { useState } from "react";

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

export default function WebsiteOrders({ orders, products, abandoned, onStatus }: {
  orders: WebsiteOrder[];
  products: OrderProduct[];
  abandoned: AbandonedCheckout[];
  onStatus: (order: WebsiteOrder, status: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState("");
  const website = orders.filter((order) => order.source === "stripe");
  const toPost = website.filter((order) => order.payment_status === "paid" && !isPosted(order));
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
          const items = order.items?.length ? order.items : [{ id: order.item_id, name: order.item_name, price: order.price }];
          const status = order.fulfilment_status || "paid";
          return (
            <article key={order.id} className={`bg-[#111] border p-5 ${isPosted(order) ? "border-white/8" : "border-[#E8500A]/50"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div><p className="text-[#E8500A] text-xs font-black">{order.id}</p><p className="text-[#777] text-[10px]">{when(order.date_of_sale)}</p></div>
                <PaymentBadge status={order.payment_status} />
              </div>

              <ul className="border-y border-white/8 py-3 mb-4 space-y-1">
                {items.map((item, index) => {
                  const product = products.find((entry) => String(entry.id) === String(item.id ?? ""));
                  const photo = product?.imageUrls?.[0] || (items.length === 1 ? order.photo_url : undefined);
                  const size = product?.displaySize || product?.size;
                  return (
                    <li key={index} className="flex items-center gap-3 text-sm">
                      {photo
                        ? <a href={photo} target="_blank" rel="noreferrer" title="Open photo" className="shrink-0"><img src={photo} alt={item.name ?? "Item"} className="w-16 h-16 object-cover border border-white/10" /></a>
                        : <span className="shrink-0 w-16 h-16 grid place-items-center bg-[#171717] border border-white/10 text-[#555] text-[8px] uppercase">No photo</span>}
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold">{item.name}</span>
                        <span className="flex flex-wrap gap-2 mt-1">
                          {size && <span className="bg-[#F5C300] text-[#0a0a0a] px-2 py-0.5 text-[10px] font-black uppercase">Size {size}</span>}
                          {product?.sku && <span className="text-[#888] text-[10px]">{product.sku}</span>}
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
