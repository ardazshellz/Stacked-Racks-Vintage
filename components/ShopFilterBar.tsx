"use client";

import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/products";
import { productMatchesSearch } from "@/lib/product-search";
import { WOMENS_UK_SIZES } from "@/lib/sizing";
import { COLOURS, FACETS, facetOptions, facetValueLabel, filterProducts, filtersToParams, NO_FILTERS, pickGender, pressTab, shopTabs, sizeOptions, tabActive, tabLabel, type FacetId, type ShopFilters, type SortBy } from "@/lib/shop-filters";

const SORTS: [SortBy, string][] = [["mix", "Our mix"], ["newest", "Newest"], ["price-high", "Price: high to low"], ["price-low", "Price: low to high"]];
const SWATCHES = Object.fromEntries(COLOURS.map((c) => [c.name, c.swatch]));
const MULTI_SWATCH = "conic-gradient(#d33a2f 0 25%, #f5c300 0 50%, #6fa844 0 75%, #3d8fc9 0)";
const LIST_LIMIT = 8;

type Open = FacetId | "all";
const heading = "font-display text-2xl font-extrabold uppercase leading-none text-white";

function Options({ id, products, draft, onToggle, onGender, short = false }: { id: FacetId; products: Product[]; draft: ShopFilters; onToggle: (id: FacetId, value: string) => void; onGender: (gender: string) => void; short?: boolean }) {
  const [more, setMore] = useState(false);
  const options = facetOptions(products, id);
  const shown = short && id !== "colour" && !more && options.length > LIST_LIMIT + 1 ? options.slice(0, LIST_LIMIT) : options;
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

  const box = (value: string, on: boolean, label: React.ReactNode, onClick: () => void) => (
    <button key={value} type="button" aria-pressed={on} onClick={onClick}
      className={`min-h-12 border text-[15px] font-semibold transition-colors ${on ? "border-[#E8500A] bg-[#E8500A] text-[#0a0a0a]" : "border-white/25 text-white hover:border-white"}`}>
      {label}
    </button>
  );

  if (id === "gender") return (
    <div className="grid grid-cols-3 gap-2">{options.map((value) => box(value, picked(value), facetValueLabel(id, value), () => onGender(value)))}</div>
  );

  // Men's and women's sizes differ, so each has its own group; tapping a size also picks who it is for.
  if (id === "size") {
    const sizes = (gender: string) => (
      <div className="grid grid-cols-4 gap-2">{sizeOptions(products, gender).map((value) => box(value, picked(value), gender === "Womens" && WOMENS_UK_SIZES[value] ? <>{value}<span className="block text-xs font-medium">UK {WOMENS_UK_SIZES[value]}</span></> : value, () => { if (draft.gender.length !== 1) onGender(gender); onToggle(id, value); }))}</div>
    );
    if (draft.gender.length === 1) return sizes(draft.gender[0]);
    return <div className="space-y-4">{facetOptions(products, "gender").map((gender) => <div key={gender} role="group" aria-label={`${facetValueLabel("gender", gender)} sizes`}><p className="mb-2 text-[15px] font-bold text-white">{facetValueLabel("gender", gender)}</p>{sizes(gender)}</div>)}</div>;
  }

  return (
    <div className="grid grid-cols-2 gap-x-4">
      {shown.map((value) => (
        <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-base leading-tight text-white">
          <input type="checkbox" checked={picked(value)} onChange={() => onToggle(id, value)} className="h-5 w-5 shrink-0 accent-[#E8500A]" />
          {facetValueLabel(id, value)}
        </label>
      ))}
      {shown.length < options.length && (
        <button type="button" onClick={() => setMore(true)} className="col-span-2 min-h-11 text-left text-base text-[#F5C300]">+ More</button>
      )}
    </div>
  );
}

/** Slides up from the bottom on phones, sits in the middle on larger screens. Nothing changes until Apply. */
function FilterSheet({ open, products, filters, onApply, onClose }: { open: Open; products: Product[]; filters: ShopFilters; onApply: (f: ShopFilters) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(filters);
  const title = useRef<HTMLHeadingElement>(null);
  // Focus starts on the title; the browser would otherwise put a focus ring on the close button.
  useEffect(() => { dialog.current?.showModal(); title.current?.focus(); }, []);

  const toggle = (id: FacetId, value: string) =>
    setDraft((d) => ({ ...d, [id]: d[id].includes(value) ? d[id].filter((v) => v !== value) : [...d[id], value] }));
  const setGender = (gender: string) => setDraft((d) => pickGender(products, d, gender));
  const count = filterProducts(products, draft).length;
  const facet = FACETS.find((f) => f.id === open);
  const picked = facet ? draft[facet.id].length > 0 : FACETS.some((f) => draft[f.id].length > 0);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="filter-sheet-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      className="filter-sheet m-0 mt-auto w-full max-w-none bg-[#141414] p-0 text-white backdrop:bg-black/65 sm:m-auto sm:max-w-md"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center justify-between px-6 pb-4 pt-6">
          <h2 ref={title} tabIndex={-1} id="filter-sheet-title" className="outline-none font-display text-3xl font-extrabold uppercase leading-none">{facet ? facet.label : "Filter and sort"}</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="grid h-11 w-11 place-items-center bg-white/10 transition-colors hover:bg-white/20">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5" aria-hidden="true"><path strokeLinecap="round" d="M6 18 18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-6 pb-4 pt-1">
          {facet ? (
            <>
              {facet.id === "size" && draft.gender.length === 1 && <div className="mb-5"><Options id="gender" products={products} draft={draft} onToggle={toggle} onGender={setGender} /></div>}
              <Options id={facet.id} products={products} draft={draft} onToggle={toggle} onGender={setGender} />
            </>
          ) : (
            <>
              <fieldset className="border-b border-white/15 pb-5">
                <legend className={`${heading} mb-2`}>Sort by</legend>
                {SORTS.filter(([value]) => draft.tab !== "new" || value !== "mix").map(([value, label]) => (
                  <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
                    <input type="radio" name="shop-sort" checked={(draft.tab === "new" && draft.sort === "mix" ? "newest" : draft.sort) === value} onChange={() => setDraft((d) => ({ ...d, sort: value }))} className="h-5 w-5 accent-[#E8500A]" />
                    {label}
                  </label>
                ))}
              </fieldset>
              {FACETS.map((f) => (
                <fieldset key={f.id} className="border-b border-white/15 py-5 last:border-0">
                  <legend className={`${heading} float-left mb-3 w-full`}>{f.label}</legend>
                  <div className="clear-both"><Options id={f.id} products={products} draft={draft} onToggle={toggle} onGender={setGender} short /></div>
                </fieldset>
              ))}
            </>
          )}
        </div>

        <div className="flex gap-3 border-t border-white/10 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          {picked && (
            <button type="button" onClick={() => setDraft((d) => facet ? { ...d, [facet.id]: [] } : { ...NO_FILTERS, tab: d.tab, sort: d.sort })}
              className="min-h-[52px] border border-white/30 px-6 font-bold uppercase tracking-wider transition-colors hover:border-white">Clear</button>
          )}
          <button type="button" disabled={count === 0} onClick={() => { onApply(draft); dialog.current?.close(); }}
            className="min-h-[52px] flex-1 bg-[#E8500A] px-6 font-bold uppercase tracking-wider text-[#0a0a0a] transition-colors hover:bg-[#FF6A24] disabled:bg-white/15 disabled:text-white/60">
            {count === 0 ? "No items match" : `Show ${count} item${count === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * Who it is for on top, then the type (the two combine), then one button per filter, then what is switched on.
 * The type and filter rows stay on screen while scrolling and slide sideways on phones.
 */
export default function ShopFilterBar({ products, filters, onChange, search = "", onClearSearch, onClear }: { products: Product[]; filters: ShopFilters; onChange: (f: ShopFilters) => void; search?: string; onClearSearch: () => void; onClear: () => void }) {
  const [open, setOpen] = useState<Open | null>(null);
  const tabRow = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const changed = useRef(false);
  const tabs = shopTabs(products, filters);
  // Counts and choices in the sheet must agree with the words being searched.
  const found = products.filter((p) => productMatchesSearch(p, search));
  const change = (next: ShopFilters) => { changed.current = true; onChange(next); };

  // Changing a filter from far down the list goes back to the start of the shop section (the bar's parent).
  // It jumps, because a slow scroll gets thrown off when the list changes length.
  const key = filtersToParams(filters).toString();
  useEffect(() => {
    if (!changed.current) return;
    changed.current = false;
    const section = bar.current?.parentElement;
    if (section && section.getBoundingClientRect().top < 91) section.scrollIntoView({ behavior: "instant" });
  }, [key]);
  const total = FACETS.reduce((n, f) => n + filters[f.id].length, 0);
  const button = "flex min-h-11 shrink-0 items-center gap-2 border px-4 text-[13px] font-bold uppercase tracking-wider transition-colors";

  // Arriving on, say, Shorts: bring that tab into view.
  useEffect(() => {
    const row = tabRow.current;
    const on = row?.querySelectorAll<HTMLElement>("[aria-pressed=true]");
    const last = on?.[on.length - 1];
    if (row && last) row.scrollTo({ left: last.offsetLeft - (row.clientWidth - last.offsetWidth) / 2 });
  }, [filters.tab, filters.gender]);

  const chips = [
    ...(filters.tab === "all" ? [] : [{ key: "tab", label: tabLabel(filters.tab), next: { ...filters, tab: "all" } }]),
    ...FACETS.flatMap(({ id }) => filters[id].map((value) => ({
      key: `${id}:${value}`,
      label: `${id === "size" ? "Size " : id === "fit" ? "Fit: " : ""}${facetValueLabel(id, value)}`,
      next: { ...filters, [id]: filters[id].filter((v) => v !== value) },
    }))),
  ];

  const cross = <svg viewBox="0 0 24 24" fill="none" stroke="#FF6A24" strokeWidth={2.5} className="h-3.5 w-3.5" aria-hidden="true"><path strokeLinecap="round" d="M6 18 18 6M6 6l12 12" /></svg>;

  return (
    <>
      <div role="group" aria-label="Shop by section" className="scrollbar-none mx-auto flex max-w-7xl gap-5 overflow-x-auto px-4 sm:gap-8 sm:px-6 lg:px-8">
        {tabs.sections.map((tab) => {
          const on = tabActive(filters, tab.value);
          return (
            <button key={tab.value} type="button" aria-pressed={on} onClick={() => change(pressTab(filters, tab.value))}
              className={`min-h-12 shrink-0 whitespace-nowrap font-display text-[25px] font-extrabold uppercase leading-none transition-colors sm:text-3xl ${on ? "text-[#FF6A24]" : "text-white hover:text-[#FF6A24]"}`}>
              {tab.label}
            </button>
          );
        })}
      </div>
      <div ref={bar} className="sticky top-[92px] z-30 bg-[#0a0a0a]">
        <div className="mx-auto max-w-7xl">
          <div ref={tabRow} role="group" aria-label="Shop by type" className="scrollbar-none relative flex gap-6 overflow-x-auto border-b border-white/15 px-4 sm:px-6 lg:px-8">
            {tabs.types.map((tab) => {
              const on = tabActive(filters, tab.value);
              return (
                <button key={tab.value} type="button" aria-pressed={on} onClick={() => change(pressTab(filters, tab.value))}
                  className={`min-h-12 shrink-0 whitespace-nowrap border-b-[3px] font-display text-xl font-extrabold uppercase leading-none transition-colors lg:text-lg ${on ? "border-[#E8500A] text-white" : "border-transparent text-[#b5b0a8] hover:text-white"}`}>
                  {tab.label}
                </button>
              );
            })}
          </div>
          <div role="group" aria-label="Filters" className="scrollbar-none flex gap-2 overflow-x-auto px-4 py-3 sm:px-6 lg:px-8">
            <button type="button" aria-haspopup="dialog" aria-label={`All filters and sort${total ? `, ${total} on` : ""}`} onClick={() => setOpen("all")}
              className={`${button} ${total ? "border-[#E8500A] text-white" : "border-white/30 text-white hover:border-white"}`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5" aria-hidden="true"><path d="M2 8h4m4 0h12M2 16h12m4 0h4" /><circle cx="8" cy="8" r="2.2" /><circle cx="16" cy="16" r="2.2" /></svg>
              Sort &amp; filter
              {total > 0 && <span className="grid h-5 min-w-5 place-items-center bg-[#E8500A] px-1 text-xs font-bold text-[#0a0a0a]">{total}</span>}
            </button>
            {/* Gender has its own tabs above; it is still in the full filter sheet. */}
            {FACETS.filter((f) => f.id !== "gender").map((f) => {
              const picked = filters[f.id].length;
              return (
                <button key={f.id} type="button" aria-haspopup="dialog" onClick={() => setOpen(f.id)}
                  className={`${button} ${picked ? "border-[#E8500A] bg-[#E8500A] text-[#0a0a0a]" : "border-white/30 text-white hover:border-white"}`}>
                  {f.label}{picked > 0 && ` (${picked})`}
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} className="h-4 w-4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" /></svg>
                </button>
              );
            })}
          </div>
        </div>
        {open && <FilterSheet key={open} open={open} products={found} filters={filters} onApply={change} onClose={() => setOpen(null)} />}
      </div>
      {(chips.length > 0 || search) && (
        <div role="group" aria-label="Filters switched on" className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 pt-1 sm:px-6 lg:px-8">
          {search && (
            <button type="button" aria-label={`Remove search: ${search}`} onClick={onClearSearch} className="flex min-h-10 items-center gap-2 border border-[#E8500A]/50 bg-[#E8500A]/15 px-3 text-[13px] font-semibold text-white transition-colors hover:border-[#E8500A]">
              Search: {search}{cross}
            </button>
          )}
          {chips.map((chip) => (
            <button key={chip.key} type="button" aria-label={`Remove ${chip.label}`} onClick={() => change(chip.next)}
              className="flex min-h-10 items-center gap-2 border border-[#E8500A]/50 bg-[#E8500A]/15 px-3 text-[13px] font-semibold text-white transition-colors hover:border-[#E8500A]">
              {chip.label}
              {cross}
            </button>
          ))}
          <button type="button" onClick={() => { changed.current = true; onClear(); }} className="min-h-10 px-2 text-[13px] font-semibold text-[#F5C300] underline underline-offset-4">Clear all</button>
        </div>
      )}
    </>
  );
}
