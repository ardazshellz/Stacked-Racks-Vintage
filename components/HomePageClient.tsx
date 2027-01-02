"use client";

import { useEffect, useState } from "react";
import { Product } from "@/lib/products";
import { useProducts } from "@/hooks/useProducts";
import Navbar from "@/components/Navbar";
import PosterHero from "@/components/PosterHero";
import MarqueeBanner from "@/components/MarqueeBanner";
import SectionBoxes from "@/components/SectionBoxes";
import CustomerReviews from "@/components/CustomerReviews";
import RecentlySold from "@/components/RecentlySold";
import OnTheRail from "@/components/OnTheRail";
import ProductCard from "@/components/ProductCard";
import ProductModal from "@/components/ProductModal";
import ShopFilterBar from "@/components/ShopFilterBar";
import { StockLive } from "@/components/AddToCartButton";
import Footer from "@/components/Footer";
import { useRouter } from "next/navigation";
import { buildNavItems } from "@/lib/nav-items";
import { productPath } from "@/lib/product-url";
import { productMatchesSearch } from "@/lib/product-search";
import { filterProducts, NO_FILTERS, shopTitle, type ShopFilters } from "@/lib/shop-filters";
import { EUROPE_POSTAGE, WORLD_POSTAGE } from "@/lib/shipping";

// ─── FAQ ──────────────────────────────────────────────────────────────────────

const FAQ_ITEMS = [
  {
    q: "Are all items authentic vintage?",
    a: "Yes. Every piece is authenticity checked by the owner before it is listed, using our own research and knowledge of the brands. It is our own check, not a certificate from the brand. If you want a closer photo of a label or logo, message us before you buy. Reworked pieces are made from other garments and are described as reworked.",
  },
  {
    q: "How are items graded / what do condition ratings mean?",
    a: "Excellent — minimal to no visible wear, looks close to new. Good — light vintage wear consistent with age, clearly described in the listing. Fair — noticeable wear that adds character; any flaws are always shown in photos and described honestly.",
  },
  {
    q: "How does buying work?",
    a: "You can purchase directly through our website using secure card checkout, or find us on Vinted. Either way your payment is handled securely and your order details are sent straight to us.",
  },
  {
    q: "How long does shipping take?",
    a: "We ship via Royal Mail within 24–48 hours of payment. UK delivery typically takes 2–4 working days. You'll receive tracking information once your order has been dispatched.",
  },
  {
    q: "Do you ship internationally?",
    a: `We ship to selected overseas destinations. Tracked delivery is £${EUROPE_POSTAGE} to supported European countries and £${WORLD_POSTAGE} to supported destinations elsewhere. The available countries are shown at checkout; we do not yet serve every country.`,
  },
  {
    q: "Do you accept offers or negotiate on price?",
    a: "Sometimes — feel free to message us on Instagram. We're more flexible on items that have been listed for a while.",
  },
  {
    q: "How do I know what size to order?",
    a: "Each listing includes the labelled size and we recommend checking the Size Guide on each item card. Vintage sizing often runs differently from modern sizing — when in doubt, message us and we'll measure the item for you.",
  },
  {
    q: "What is your returns policy?",
    a: "You can cancel and return most items within 14 days of receiving them. Items must be returned in the same condition as received. Contact us by email or Instagram DM to start a return. Buyers cover return postage unless the item is faulty or significantly not as described.",
  },
  {
    q: "How do I make a complaint?",
    a: <span>If something has gone wrong, please email us at <a href="mailto:stackedracksvintage@gmail.com?subject=Customer%20complaint" className="text-[#E8500A] underline hover:text-[#F5C300]">stackedracksvintage@gmail.com</a> with your order number and a clear explanation of the issue. We will personally review it and respond as quickly as possible.</span>,
  },
];

function FAQSection() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section className="bg-[#080808] border-t border-white/5 py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <p className="font-plexmono text-[#F5C300] text-[11px] sm:text-xs font-medium tracking-[0.14em] uppercase mb-3">FAQ</p>
        <h2 className="font-display text-white text-4xl sm:text-5xl font-extrabold uppercase leading-[0.9] mb-8 sm:mb-10">
          Common questions
        </h2>
        <div className="space-y-2">
          {FAQ_ITEMS.map((item, i) => (
            <div key={i} className={`border overflow-hidden transition-colors ${open === i ? "border-[#E8500A]/60 bg-[#111]" : "border-white/10"}`}>
              <button
                onClick={() => setOpen(open === i ? null : i)}
                aria-expanded={open === i}
                aria-controls={`faq-panel-${i}`}
                className="w-full flex items-center justify-between px-5 py-4 min-h-[56px] text-left group"
              >
                <span className={`text-[15px] font-semibold tracking-wide transition-colors pr-4 ${open === i ? "text-[#E8500A]" : "text-white group-hover:text-[#F5C300]"}`}>
                  {item.q}
                </span>
                <svg
                  viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
                  className={`w-4 h-4 text-[#E8500A] shrink-0 transition-transform duration-200 ${open === i ? "rotate-180" : ""}`}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {open === i && (
                <div id={`faq-panel-${i}`} className="px-5 pb-5 border-t border-white/5">
                  <p className="text-[#c8c8c8] text-[15px] leading-relaxed pt-4">{item.a}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Homepage ─────────────────────────────────────────────────────────────────

export default function HomePageClient({ initialProducts }: { initialProducts: Product[] }) {
  const router = useRouter();
  const [filters, setFilters] = useState<ShopFilters>(NO_FILTERS);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [orderStatus, setOrderStatus] = useState<"success" | "cancelled" | null>(null);

  // Read ?order= param from URL without useSearchParams (no Suspense needed)
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const s = p.get("order");
    if (s === "success" || s === "cancelled") {
      window.history.replaceState({}, "", window.location.pathname);
      const timer = window.setTimeout(() => setOrderStatus(s), 0);
      return () => window.clearTimeout(timer);
    }
  }, []);

  const { products, live } = useProducts(initialProducts, true);
  // Quick view offers the piece for sale, so until the stock is live a click goes to its own page, which always is.
  const openProduct = (product: Product) => { if (live) setSelectedProduct(product); else router.push(productPath(product)); };
  const filtered = filterProducts(products, filters).filter((p) => productMatchesSearch(p, searchQuery));

  const clearFilters = () => { setFilters(NO_FILTERS); setSearchQuery(""); };

  return (
    <StockLive value={live}>
    <main className="min-h-screen bg-[#0a0a0a]">
      <Navbar items={buildNavItems(products)} />

      {/* Order status banners */}
      {orderStatus === "success" && (
        <div className="fixed inset-0 z-[300] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111] border border-white/10 max-w-md w-full p-8 text-center">
            <div className="w-14 h-14 bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-5">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-7 h-7 text-emerald-400">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-white text-2xl font-black tracking-wider mb-3"
              style={{ fontFamily: "var(--font-playfair-display), serif" }}>
              Order Confirmed!
            </h2>
            <p className="text-[#aaa] text-sm mb-2">Payment received — thank you.</p>
            <p className="text-[#8a8a8a] text-sm mb-7">
              You&apos;ll receive a confirmation email shortly. We&apos;ll dispatch within 24–48 hours via Royal Mail.
            </p>
            <button
              onClick={() => setOrderStatus(null)}
              className="w-full bg-[#E8500A] text-white font-black text-xs tracking-[0.2em] uppercase py-3.5 hover:bg-[#c94009] transition-colors"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      )}
      {orderStatus === "cancelled" && (
        <div className="fixed top-[92px] left-0 right-0 z-50 bg-[#1a0a0a] border-b border-red-500/20 px-4 py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <p className="text-[#aaa] text-sm">Payment cancelled. Return to checkout to try again.</p>
            <button onClick={() => setOrderStatus(null)} className="text-[#8a8a8a] hover:text-white text-xs ml-4">✕</button>
          </div>
        </div>
      )}

      <PosterHero products={products} />
      <MarqueeBanner />
      <OnTheRail products={products} onSelect={openProduct} />
      <CustomerReviews />
      <SectionBoxes />

      {/* ── Browse section ── */}
      <div id="shop" className="scroll-mt-[92px] border-t border-white/5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 pb-3 pt-8 sm:pt-9 sm:px-6 lg:px-8">
          <h2 className="font-display text-4xl font-extrabold uppercase leading-[0.9] text-white sm:text-5xl">
            {shopTitle(filters) || "Shop all"} <span className="text-[#E8500A]" aria-live="polite">({filtered.length})</span>
          </h2>
          {/* On phones the search button in the top bar does this job. */}
          <input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} aria-label="Search products" autoComplete="off" placeholder="Search name, brand, size…"
            className="hidden w-72 border border-white/25 bg-[#151515] px-5 py-2.5 text-[15px] text-white outline-none placeholder:text-white/60 focus:border-[#E8500A] lg:block" />
        </div>

        <ShopFilterBar products={products} filters={filters} onChange={setFilters} search={searchQuery} onClearSearch={() => setSearchQuery("")} onClear={clearFilters} />

        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
              {filtered.length === 0 ? (
                <div className="text-center py-16 border border-dashed border-white/10">
                  <p className="text-white font-bold mb-2">No items match</p>
                  <p className="text-[#8a8a8a] text-sm mb-4">Try clearing your filters</p>
                  <button onClick={clearFilters}
                    className="text-xs text-[#E8500A] border border-[#E8500A] px-5 py-2 font-bold tracking-widest uppercase hover:bg-[#E8500A] hover:text-white transition-colors">
                    Clear Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                  {filtered.map((product) => (
                    <ProductCard key={product.id} product={product}
                      onClick={() => openProduct(product)} />
                  ))}
                </div>
              )}
              <RecentlySold products={products} onSelect={openProduct} />

              <div className="mt-10 text-center border border-white/8 py-8 px-4">
                <p className="text-[#aaa] text-sm mb-1">See everything</p>
                <p className="text-white font-bold mb-5">Full collection with all filters</p>
                <div className="flex flex-col sm:flex-row justify-center gap-3 max-w-xl mx-auto">
                  <button onClick={() => router.push("/shop")}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#E8500A] text-white font-black text-xs tracking-[0.2em] uppercase px-8 py-3.5 hover:bg-[#c94009] transition-colors">
                    BROWSE ALL ITEMS
                  </button>
                  <a href="https://www.vinted.co.uk/member/59714764-stackedracks" target="_blank" rel="noopener noreferrer"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 border border-[#F5C300] text-[#F5C300] font-black text-xs tracking-[0.2em] uppercase px-8 py-3.5 hover:bg-[#F5C300]/10 transition-colors">
                    VIEW ON VINTED →
                  </a>
                </div>
              </div>
        </div>
      </div>

      <FAQSection />
      {selectedProduct && (
        <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
      )}

      <Footer />
    </main>
    </StockLive>
  );
}
