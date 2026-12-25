"use client";

import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/products";
import { COLOURS, FACETS, facetOptions, facetValueLabel, filterProducts, NO_FILTERS, shopTabs, type FacetId, type ShopFilters, type SortBy } from "@/lib/shop-filters";

const SORTS: [SortBy, string][] = [["newest", "Newest"], ["price-high", "Price: high to low"], ["price-low", "Price: low to high"]];
const SWATCHES = Object.fromEntries(COLOURS.map((c) => [c.name, c.swatch]));
const MULTI_SWATCH = "conic-gradient(#d33a2f 0 25%, #f5c300 0 50%, #6fa844 0 75%, #3d8fc9 0)";
const LIST_LIMIT = 6;

type Open = FacetId | "all";
const heading = "font-display text-2xl font-extrabold uppercase leading-none text-white";

function Options({ id, products, draft, onToggle, short = false }: { id: FacetId; products: Product[]; draft: ShopFilters; onToggle: (id: FacetId, value: string) => void; short?: boolean }) {
  const [more, setMore] = useState(false);
  const options = facetOptions(products, id);
  const shown = short && !more && options.length > LIST_LIMIT + 1 && id !== "colour" && id !== "size" ? options.slice(0, LIST_LIMIT) : options;
  const picked = (value: string) => draft[id].includes(value);

  if (id === "colour") return (
    <div className="grid grid-cols-3 gap-y-4">
      {options.map((value) => (
        <button key={value} type="button" aria-pressed={picked(value)} onClick={() => onToggle(id, value)} className="flex min-h-11 flex-col items-center gap-2 text-[15px] text-white">
          <span className={`grid h-9 w-9 place-items-center rounded-full border border-white/30 ${picked(value) ? "ring-2 ring-[#E8500A] ring-offset-4 ring-offset-[#141414]" : ""}`}
            style={{ background: SWATCHES[value] ?? MULTI_SWATCH }} />
          {value}
        </button>
      ))}
    </div>
  );

  if (id === "size") return (
    <div className="grid grid-cols-4 gap-2">
      {options.map((value) => (
        <button key={value} type="button" aria-pressed={picked(value)} onClick={() => onToggle(id, value)}
          className={`min-h-12 rounded-lg border text-[15px] font-semibold transition-colors ${picked(value) ? "border-[#E8500A] bg-[#E8500A] text-[#0a0a0a]" : "border-white/25 text-white hover:border-white"}`}>
          {value}
        </button>
      ))}
    </div>
  );

  return (
    <div>
      {shown.map((value) => (
        <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-[17px] text-white">
          <input type="checkbox" checked={picked(value)} onChange={() => onToggle(id, value)} className="h-5 w-5 shrink-0 accent-[#E8500A]" />
          {facetValueLabel(id, value)}
        </label>
      ))}
      {shown.length < options.length && (
        <button type="button" onClick={() => setMore(true)} className="min-h-11 text-[17px] text-[#F5C300]">+ More</button>
      )}
    </div>
  );
}

/** Slides up from the bottom on phones, sits in the middle on larger screens. Nothing changes until Apply. */
function FilterSheet({ open, products, filters, onApply, onClose }: { open: Open; products: Product[]; filters: ShopFilters; onApply: (f: ShopFilters) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(filters);
  useEffect(() => { dialog.current?.showModal(); }, []);

  const toggle = (id: FacetId, value: string) =>
    setDraft((d) => ({ ...d, [id]: d[id].includes(value) ? d[id].filter((v) => v !== value) : [...d[id], value] }));
  const count = filterProducts(products, draft).length;
  const facet = FACETS.find((f) => f.id === open);
  const picked = facet ? draft[facet.id].length > 0 : FACETS.some((f) => draft[f.id].length > 0);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="filter-sheet-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      className="filter-sheet m-0 mt-auto w-full max-w-none rounded-t-3xl bg-[#141414] p-0 text-white backdrop:bg-black/65 sm:m-auto sm:max-w-md sm:rounded-3xl"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center justify-between px-6 pb-4 pt-6">
          <h2 id="filter-sheet-title" className="font-display text-3xl font-extrabold uppercase leading-none">{facet ? facet.label : "Filter and sort"}</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5" aria-hidden="true"><path strokeLinecap="round" d="M6 18 18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-6 pb-4 pt-1">
          {facet ? <Options id={facet.id} products={products} draft={draft} onToggle={toggle} /> : (
            <>
              <fieldset className="border-b border-white/15 pb-5">
                <legend className={`${heading} mb-2`}>Sort by</legend>
                {SORTS.map(([value, label]) => (
                  <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-[17px]">
                    <input type="radio" name="shop-sort" checked={draft.sort === value} onChange={() => setDraft((d) => ({ ...d, sort: value }))} className="h-5 w-5 accent-[#E8500A]" />
                    {label}
                  </label>
                ))}
              </fieldset>
              {FACETS.map((f) => (
                <fieldset key={f.id} className="border-b border-white/15 py-5 last:border-0">
                  <legend className={`${heading} float-left mb-3 w-full`}>{f.label}</legend>
                  <div className="clear-both"><Options id={f.id} products={products} draft={draft} onToggle={toggle} short /></div>
                </fieldset>
              ))}
            </>
          )}
        </div>

        <div className="flex gap-3 border-t border-white/10 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          {picked && (
            <button type="button" onClick={() => setDraft((d) => facet ? { ...d, [facet.id]: [] } : { ...NO_FILTERS, tab: d.tab, sort: d.sort })}
              className="min-h-[52px] rounded-full border border-white/30 px-6 font-semibold transition-colors hover:border-white">Clear</button>
          )}
          <button type="button" disabled={count === 0} onClick={() => { onApply(draft); dialog.current?.close(); }}
            className="min-h-[52px] flex-1 rounded-full bg-[#E8500A] px-6 font-bold text-[#0a0a0a] transition-colors hover:bg-[#FF6A24] disabled:bg-white/15 disabled:text-white/60">
            {count === 0 ? "No items match" : `Show ${count} item${count === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** Section tabs on top, one button per filter underneath. Both rows slide sideways on phones. */
export default function ShopFilterBar({ products, filters, onChange }: { products: Product[]; filters: ShopFilters; onChange: (f: ShopFilters) => void }) {
  const [open, setOpen] = useState<Open | null>(null);
  const total = FACETS.reduce((n, f) => n + filters[f.id].length, 0);
  const pill = "flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-5 text-[15px] font-semibold transition-colors";

  return (
    <div className="sticky top-[92px] z-30 bg-[#0a0a0a]">
      <div className="mx-auto max-w-7xl">
        <div role="group" aria-label="Shop by type" className="scrollbar-none flex gap-7 overflow-x-auto border-b border-white/15 px-4 sm:px-6 lg:px-8">
          {shopTabs(products).map((tab) => (
            <button key={tab.value} type="button" aria-pressed={filters.tab === tab.value} onClick={() => onChange({ ...filters, tab: tab.value })}
              className={`min-h-12 shrink-0 whitespace-nowrap border-b-[3px] text-[17px] font-semibold transition-colors ${filters.tab === tab.value ? "border-[#E8500A] text-white" : "border-transparent text-[#b5b0a8] hover:text-white"}`}>
              {tab.label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Filters" className="scrollbar-none flex gap-2 overflow-x-auto px-4 py-3 sm:px-6 lg:px-8">
          <button type="button" aria-haspopup="dialog" aria-label={`All filters and sort${total ? `, ${total} on` : ""}`} onClick={() => setOpen("all")}
            className={`${pill} ${total ? "border-[#E8500A] text-white" : "border-white/30 text-white hover:border-white"}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5" aria-hidden="true"><path d="M2 8h4m4 0h12M2 16h12m4 0h4" /><circle cx="8" cy="8" r="2.2" /><circle cx="16" cy="16" r="2.2" /></svg>
            {total > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#E8500A] px-1 text-xs font-bold text-[#0a0a0a]">{total}</span>}
          </button>
          {FACETS.map((f) => {
            const values = filters[f.id];
            return (
              <button key={f.id} type="button" aria-haspopup="dialog" onClick={() => setOpen(f.id)}
                className={`${pill} ${values.length ? "border-[#E8500A] bg-[#E8500A] text-[#0a0a0a]" : "border-white/30 text-white hover:border-white"}`}>
                {values.length === 1 ? facetValueLabel(f.id, values[0]) : values.length ? `${f.label} (${values.length})` : f.label}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} className="h-4 w-4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" /></svg>
              </button>
            );
          })}
          {total > 0 && (
            <button type="button" onClick={() => onChange({ ...NO_FILTERS, tab: filters.tab, sort: filters.sort })} className="min-h-11 shrink-0 px-3 text-[15px] font-semibold text-[#F5C300] underline underline-offset-4">Clear all</button>
          )}
        </div>
      </div>
      {open && <FilterSheet key={open} open={open} products={products} filters={filters} onApply={onChange} onClose={() => setOpen(null)} />}
    </div>
  );
}
