"use client";

import { useState, Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { Product } from "@/lib/products";
import { useProducts } from "@/hooks/useProducts";
import Navbar from "@/components/Navbar";
import RecentlySold from "@/components/RecentlySold";
import ProductCard from "@/components/ProductCard";
import ProductModal from "@/components/ProductModal";
import Footer from "@/components/Footer";
import CustomerReviews from "@/components/CustomerReviews";
import { SECTIONS } from "@/components/SectionBoxes";
import ShopFilterBar from "@/components/ShopFilterBar";
import { filterProducts, filtersFromParams, filtersToParams, NO_FILTERS, shopTitle, type ShopFilters } from "@/lib/shop-filters";
import { buildNavItems } from "@/lib/nav-items";
import { productMatchesSearch } from "@/lib/product-search";

// ─── Shop content ─────────────────────────────────────────────────────────────

function ShopContent({ initialProducts }: { initialProducts: Product[] }) {
  const searchParams = useSearchParams();

  const paramItem = searchParams.get("item");
  const paramQ = searchParams.get("q") ?? "";

  const { products } = useProducts(initialProducts);

  // The address holds the filters, so links, sharing and the back button keep them.
  const filters = filtersFromParams(searchParams, products);
  const [searchQuery, setSearchQuery] = useState(paramQ);
  // The phone search in the top bar sends its words here as ?q=.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setSearchQuery(paramQ); }, [paramQ]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const goTo = (next: ShopFilters, search: string) => {
    const params = filtersToParams(next);
    if (search) params.set("q", search);
    window.history.replaceState(null, "", `/shop${params.size ? `?${params}` : ""}`);
  };
  const clearAll = () => { setSearchQuery(""); goTo({ ...NO_FILTERS, sort: filters.sort }, ""); };

  useEffect(() => {
    if (paramItem) {
      const found = products.find((p) => String(p.id) === paramItem);
      // The product list is populated asynchronously; update the modal once it arrives.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (found) setSelectedProduct(found);
    }
    // `products` is intentionally omitted because a refreshed list must not reopen the item.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramItem]);

  const filtered = filterProducts(products, filters).filter((p) => productMatchesSearch(p, searchQuery));

  const title = shopTitle(filters);
  const section = filters.tab === "new" ? SECTIONS[0] : filters.tab === "under20" ? SECTIONS[3] : filters.tab === "marquee" ? SECTIONS[4]
    : filters.gender.length !== 1 ? null : filters.gender[0] === "Mens" ? SECTIONS[1] : filters.gender[0] === "Womens" ? SECTIONS[2] : null;
  const countText = `${filtered.length} item${filtered.length !== 1 ? "s" : ""}`;

  return (
    <div className="min-h-screen bg-[#0a0a0a]">
      <Navbar items={buildNavItems(products)} />

      {/* Page header: section photo (like the homepage box), then the tabs and filters. */}
      {section && (
        <div className="relative mt-[92px] h-[230px] bg-[#111] bg-cover sm:h-[300px]" style={{ backgroundImage: `url(${section.image})`, backgroundPosition: section.focus }}>
          <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/55 to-black/10" />
          <div className="relative mx-auto flex h-full max-w-7xl flex-col justify-end px-4 pb-8 sm:px-6 lg:px-8">
            <h1 className={`font-display ${title === section.label ? "text-6xl" : "text-5xl"} font-extrabold uppercase leading-[0.85] text-white sm:text-8xl`}>{title}</h1>
            <p className="mt-3 font-plexmono text-[11px] uppercase tracking-[0.1em] text-[#F5C300] sm:text-xs" aria-live="polite">{title === section.label ? `${section.sub} · ` : ""}{countText}</p>
          </div>
        </div>
      )}
      <div className={`mx-auto flex max-w-7xl items-end justify-between gap-6 px-4 sm:px-6 lg:px-8 ${section ? "lg:pt-6" : "mt-[92px] pb-4 pt-8"}`}>
        {!section && (
          <div>
            <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.85] text-white sm:text-6xl">{title || "All items"}</h1>
            <p className="mt-2 font-plexmono text-[11px] uppercase tracking-[0.1em] text-[#F5C300]" aria-live="polite">{countText}</p>
          </div>
        )}
        {/* On phones the search button in the top bar does this job. */}
        <input type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} aria-label="Search products" placeholder="Search name, brand, size…"
          className="ml-auto hidden w-72 border border-white/25 bg-[#151515] px-5 py-2.5 text-[15px] text-white outline-none placeholder:text-white/60 focus:border-[#E8500A] lg:block" />
      </div>

      <div className="scroll-mt-[92px]">
        <ShopFilterBar products={products} filters={filters} onChange={(next) => goTo(next, searchQuery)} search={searchQuery} onClearSearch={() => { setSearchQuery(""); goTo(filters, ""); }} onClear={clearAll} />

        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
            {filtered.length === 0 ? (
              <div className="text-center py-24 border border-dashed border-white/10">
                <p className="text-5xl mb-5 opacity-30">🔍</p>
                <p className="text-white font-bold text-lg mb-2">No items match</p>
                <p className="text-[#8a8a8a] text-sm mb-6">Try removing some filters</p>
                <button
                  onClick={clearAll}
                  className="text-xs text-[#E8500A] border border-[#E8500A] px-6 py-2.5 font-bold tracking-widest uppercase hover:bg-[#E8500A] hover:text-white transition-colors"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {filtered.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onClick={() => setSelectedProduct(product)}
                  />
                ))}
              </div>
            )}
            {/* Sold pieces under a search look like results that cannot be bought. */}
            {!searchQuery && <RecentlySold products={products} onSelect={setSelectedProduct} />}

            <div className="mt-12 text-center border border-white/8 py-10 px-4">
              <p className="text-[#aaa] text-sm mb-1">Looking for more?</p>
              <p className="text-white font-bold mb-6">Browse our full Vinted store</p>
              <a
                href="https://www.vinted.co.uk/member/59714764-stackedracks"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 border border-[#F5C300] text-[#F5C300] font-black text-xs tracking-[0.2em] uppercase px-8 py-3.5 hover:bg-[#F5C300]/10 transition-colors"
              >
                VIEW ALL ON VINTED →
              </a>
            </div>
        </div>
      </div>

      {selectedProduct && (
        <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
      )}

      <CustomerReviews />
      <Footer />
    </div>
  );
}

export default function ShopPageClient({ initialProducts }: { initialProducts: Product[] }) {
  return (
    <Suspense>
      <ShopContent initialProducts={initialProducts} />
    </Suspense>
  );
}
