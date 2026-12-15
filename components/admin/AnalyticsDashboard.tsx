"use client";

import { useCallback, useEffect, useState } from "react";

export interface AnalyticsData {
  range: string;
  pageViews: number;
  visitors: number;
  sessions: number;
  productViews: number;
  checkoutStarts: number;
  parcelVisits: number;
  parcelOrders: number;
  products: Array<{ id: string; name: string; views: number; clicks: number; carts: number }>;
  funnel: Array<{ step: string; people: number }>;
  websiteSales: number;
  websiteRevenue: number;
  channels: Array<{ source: string; visits: number; sales: number; revenue: number }>;
}

const gbp = (value: number) => `£${value.toFixed(2)}`;
const CARD = "bg-[#111] border border-white/8 p-5";
const KICKER = "text-[#E8500A] text-[10px] font-black uppercase tracking-[0.25em] mb-1";

export function Headline({ data }: { data: AnalyticsData }) {
  const checkout = data.funnel.find((step) => step.step === "Started checkout")?.people ?? 0;
  return <div className="mb-6">
    <p className={KICKER}>{data.range}</p>
    <h2 className="text-2xl sm:text-3xl font-black leading-tight max-w-3xl">
      {data.visitors} people visited, {checkout} started checkout, and the website made {data.websiteSales} {data.websiteSales === 1 ? "sale" : "sales"} worth {gbp(data.websiteRevenue)}.
    </h2>
    <p className="text-[#888] text-xs mt-2">Visits only count people who clicked &quot;Accept&quot; on the cookie banner, so real visits are higher. Sales count every website buyer.</p>
  </div>;
}

export function Funnel({ data }: { data: AnalyticsData }) {
  const top = Math.max(1, data.funnel[0]?.people ?? 0);
  const steps = [...data.funnel.map((step) => ({ ...step, note: "" })), { step: "Paid", people: data.websiteSales, note: "all buyers" }];
  return <div className={CARD}>
    <h3 className="font-black mb-1">From visit to sale</h3>
    <p className="text-[#888] text-[11px] mb-4">How many people reached each step. A big drop between two steps shows where people leave.</p>
    <ol className="space-y-3">
      {steps.map((step) => {
        const share = Math.round((step.people / top) * 100);
        return <li key={step.step} title={`${step.step}: ${step.people} (${share}% of visitors)`}>
          <div className="flex justify-between gap-3 text-xs mb-1"><span className="text-[#ccc]">{step.step}{step.note && <span className="text-[#777]"> · {step.note}</span>}</span><span><b className="text-white text-sm">{step.people}</b> <span className="text-[#777]">{share}%</span></span></div>
          <div className="h-3 bg-white/5"><div className={`h-full rounded-r ${step.note ? "bg-[#F5C300]" : "bg-[#E8500A]"}`} style={{ width: `${Math.min(100, Math.max(step.people ? 2 : 0, share))}%` }} /></div>
        </li>;
      })}
    </ol>
  </div>;
}

export function Channels({ data }: { data: AnalyticsData }) {
  const most = Math.max(1, ...data.channels.map((row) => row.visits));
  return <div className={`${CARD} overflow-x-auto`}>
    <h3 className="font-black mb-1">Where people come from</h3>
    <p className="text-[#888] text-[11px] mb-4">Sales are credited to the buyer&apos;s answer at checkout, or else the site they arrived from. &quot;Direct / unknown&quot; is mostly app links (Vinted, Instagram, TikTok hide where a click came from), typed addresses and QR scans.</p>
    <table className="w-full min-w-[420px] text-left text-sm">
      <thead><tr className="border-b border-white/10">{["Source", "Visits", "Sales", "Money"].map((heading) => <th key={heading} className="py-2 pr-3 text-[#888] text-[9px] tracking-[0.16em] uppercase font-black">{heading}</th>)}</tr></thead>
      <tbody>{data.channels.map((row) => <tr key={row.source} className="border-b border-white/5">
        <td className="py-2.5 pr-3 font-semibold">{row.source}</td>
        <td className="py-2.5 pr-3 w-1/3" title={`${row.visits} visits`}><span className="flex items-center gap-2"><span className="h-2 bg-[#E8500A] rounded-r" style={{ width: `${Math.max(row.visits ? 4 : 0, (row.visits / most) * 100)}%` }} /><span className="text-xs">{row.visits}</span></span></td>
        <td className={`py-2.5 pr-3 font-black ${row.sales ? "text-[#F5C300]" : "text-[#555]"}`}>{row.sales}</td>
        <td className="py-2.5 font-bold">{row.revenue ? gbp(row.revenue) : "—"}</td>
      </tr>)}</tbody>
    </table>
    {!data.channels.length && <p className="text-[#666] text-sm">No visits recorded yet.</p>}
  </div>;
}

const TAGS = [["Instagram bio", "instagram"], ["TikTok bio", "tiktok"], ["Vinted profile / listings", "vinted"], ["Depop profile", "depop"], ["eBay listings", "ebay"]] as const;

export function TagLinks() {
  const [copied, setCopied] = useState("");
  return <div className={CARD}>
    <h3 className="font-black mb-1">Links that tell you the source</h3>
    <p className="text-[#888] text-[11px] mb-4">Apps hide where a click came from. Use these links in each place and visits and sales from them are named here, even without a referrer.</p>
    <ul className="space-y-2">{TAGS.map(([label, tag]) => {
      const link = `stackedracksvintage.co.uk/?from=${tag}`;
      return <li key={tag} className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-white/5 pb-2">
        <span><span className="text-[#888] block text-[10px] uppercase tracking-wider">{label}</span><code className="text-[#F5C300]">{link}</code></span>
        <button onClick={() => { void navigator.clipboard.writeText(`https://${link}`); setCopied(tag); setTimeout(() => setCopied(""), 2000); }} className="border border-white/15 px-2 py-1 text-[9px] font-black uppercase tracking-wider">{copied === tag ? "Copied" : "Copy"}</button>
      </li>;
    })}</ul>
  </div>;
}

export function ParcelCard({ data }: { data: AnalyticsData }) {
  return <div className="bg-[#111] border border-[#F5C300]/30 p-5 flex flex-wrap gap-8 items-end">
    <div><p className="text-[#F5C300] text-[9px] font-black uppercase tracking-[0.18em] mb-1">Parcel card</p><p className="text-[#888] text-[11px]">QR code in your parcels. Every scan counts, cookies or not.</p></div>
    <div><p className="text-2xl font-black">{data.parcelVisits}</p><p className="text-[#888] text-[10px] uppercase">Scans, {data.range.toLowerCase()}</p></div>
    <div><p className="text-2xl font-black">{data.parcelOrders}</p><p className="text-[#888] text-[10px] uppercase">STACKER10 orders, all time</p></div>
  </div>;
}

export function ItemsTable({ data }: { data: AnalyticsData }) {
  return <div className="bg-[#111] border border-white/8 overflow-x-auto">
    <div className="p-5 pb-2"><h3 className="font-black mb-1">Most looked-at items</h3><p className="text-[#888] text-[11px]">Opened = item page opened. Clicked = tapped its card in the shop. In basket = added to basket.</p></div>
    <table className="w-full min-w-[560px] text-left"><thead><tr className="border-b border-white/10">{["Item", "Opened", "Clicked", "In basket"].map((heading) => <th key={heading} className="px-5 py-2 text-[#888] text-[9px] tracking-[0.16em] uppercase font-black">{heading}</th>)}</tr></thead>
      <tbody>{data.products.map((item) => <tr key={item.id} className="border-b border-white/5"><td className="px-5 py-2.5 text-sm font-semibold">{item.name}</td><td className="px-5 py-2.5 text-sm">{item.views}</td><td className="px-5 py-2.5 text-sm">{item.clicks}</td><td className={`px-5 py-2.5 text-sm font-bold ${item.carts ? "text-[#E8500A]" : "text-[#555]"}`}>{item.carts}</td></tr>)}</tbody>
    </table>
    {!data.products.length && <p className="p-5 text-[#666] text-sm">No item activity yet.</p>}
  </div>;
}

export function Glossary({ data }: { data: AnalyticsData }) {
  return <details className="bg-[#111] border border-white/8">
    <summary className="cursor-pointer px-5 py-3 text-[10px] font-black uppercase tracking-[0.2em] text-[#aaa]">What these numbers mean</summary>
    <dl className="px-5 pb-5 grid sm:grid-cols-2 gap-x-8 gap-y-3 text-xs">
      <div><dt className="font-black">Visitor ({data.visitors})</dt><dd className="text-[#999]">One phone or computer. The same person on two devices counts twice.</dd></div>
      <div><dt className="font-black">Visit ({data.sessions})</dt><dd className="text-[#999]">One trip to the site. A visitor who comes back tomorrow makes a second visit.</dd></div>
      <div><dt className="font-black">Pages viewed ({data.pageViews})</dt><dd className="text-[#999]">Every page opened, across all visits.</dd></div>
      <div><dt className="font-black">Not counted</dt><dd className="text-[#999]">People who declined cookies, and you while signed in to admin.</dd></div>
    </dl>
  </details>;
}

export default function AnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const response = await fetch("/api/admin-analytics", { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) setError(body.error ?? "Could not load analytics");
    else { setData(body); setError(""); }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <p className="text-[#777] text-sm">Loading analytics…</p>;
  if (error) return <div className="border border-amber-500/30 bg-amber-500/10 text-amber-200 p-5 text-sm">{error}</div>;
  if (!data) return null;

  return <section>
    <div className="flex justify-end mb-2"><button onClick={() => void load()} className="border border-white/15 px-4 py-2 text-[10px] font-black tracking-wider uppercase">Refresh</button></div>
    <Headline data={data} />
    <div className="grid lg:grid-cols-[1fr_1.4fr] gap-4 mb-4"><Funnel data={data} /><Channels data={data} /></div>
    <div className="mb-4"><ParcelCard data={data} /></div>
    <div className="grid lg:grid-cols-[1.6fr_1fr] gap-4 mb-4"><ItemsTable data={data} /><TagLinks /></div>
    <Glossary data={data} />
  </section>;
}
