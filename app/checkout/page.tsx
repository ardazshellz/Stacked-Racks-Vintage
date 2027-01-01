"use client";

import { Suspense, useEffect, useId, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import { getCartIds, removeCartItem } from "@/lib/cart";
import { productSizeLabel, websiteProductTitle, type Product } from "@/lib/products";
import { trackEvent } from "@/lib/analytics";
import { landingSource, trackFirstParty } from "@/lib/first-party-analytics";
import { HEARD_FROM_OPTIONS } from "@/lib/traffic-source";
import { calculatePostage, deliveryAddress, EUROPE_COUNTRIES, FREE_SHIPPING_THRESHOLD, postageLabel, shippingZone, UK, US, WORLD_COUNTRIES } from "@/lib/shipping";
import { trackMetaEvent } from "@/lib/meta-pixel";
import { discountedPrices } from "@/lib/promotions";
import { PENDING_CHECKOUT_KEY, validCheckoutSessionId } from "@/lib/checkout-session";

function Field({ label, value, onChange, type = "text", placeholder = "", required = false, autoComplete }: {
  label: string; value: string; onChange: (value: string) => void; type?: string;
  placeholder?: string; required?: boolean; autoComplete?: string;
}) {
  const generatedId = useId();
  return <div><label htmlFor={generatedId} className="block text-[#aaa] text-[11px] tracking-[0.16em] uppercase mb-2">{label}{required && " *"}</label><input id={generatedId} type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} required={required} pattern={required ? ".*\\S.*" : undefined} title={required ? "Please fill in this box" : undefined} autoComplete={autoComplete} className="w-full bg-[#1a1a1a] border border-white/15 text-white text-base sm:text-sm px-4 py-3.5 outline-none focus:border-[#E8500A] focus:ring-1 focus:ring-[#E8500A]/30 transition-colors placeholder:text-[#8a8a8a]" /></div>;
}

function SummaryContent({ products, subtotal, discount, postage, total, cartMode, removeItem, country }: {
  products: Product[]; subtotal: number; discount: number; postage: number; total: number; country: string;
  cartMode: boolean; removeItem: (product: Product) => void;
}) {
  return <div className="p-5 sm:p-6">
    <div className="divide-y divide-white/8 border-b border-white/8 mb-5">{products.map((product) => <div key={product.id} className="flex gap-3 py-4 first:pt-0"><div className="relative w-16 h-16 bg-[#1a1a1a] border border-white/8 shrink-0 overflow-hidden">{product.imageUrls?.[0] ? <Image src={product.imageUrls[0]} alt="" fill sizes="64px" className="object-cover" /> : <span className="h-full flex items-center justify-center text-[#999] text-[10px]">ITEM</span>}</div><div className="min-w-0 flex-1"><p className="text-white text-sm font-bold leading-snug">{websiteProductTitle(product.name)}</p><p className="text-[#d2d2d2] text-xs font-semibold leading-snug mt-1">{product.brand} · Fits {productSizeLabel(product)}</p>{cartMode && <button type="button" onClick={() => removeItem(product)} className="min-h-8 text-red-300 hover:text-red-200 text-[11px] mt-1 underline">Remove</button>}</div><p className="text-white text-sm font-bold">£{product.price.toFixed(2)}</p></div>)}</div>
    <div className="space-y-2.5 mb-5 text-sm"><div className="flex justify-between"><span className="text-[#bbb]">Items</span><span className="text-white font-bold">£{subtotal.toFixed(2)}</span></div>{discount > 0 && <div className="flex justify-between text-emerald-300"><span>Discount</span><span className="font-bold">−£{discount.toFixed(2)}</span></div>}<div className="flex justify-between"><span className="text-[#bbb]">{postageLabel(country)}</span><span className={`font-bold ${postage === 0 ? "text-emerald-300" : "text-white"}`}>{postage === 0 ? "FREE" : `£${postage.toFixed(2)}`}</span></div></div>
    <div className="border-t border-white/10 pt-4 flex justify-between items-center"><span className="text-white font-black">Total</span><span className="text-[#E8500A] font-black text-xl">£{total.toFixed(2)}</span></div>
    <div className="mt-5 pt-4 border-t border-white/8 space-y-1.5 text-[11px] text-[#999]"><p>✓ Dispatches within 24–48 hours</p><p>✓ {shippingZone(country) === "uk" ? "Estimated UK delivery in 2–4 working days" : shippingZone(country) === "europe" ? "Estimated delivery to Europe in 3–5 working days" : "Estimated international delivery in 6–7 working days"}</p><p>✓ 14-day returns</p></div>
  </div>;
}

function CheckoutContent() {
  const params = useSearchParams();
  const router = useRouter();
  const itemId = params.get("item");
  const cartMode = params.get("cart") === "true";
  const cancelled = params.get("order") === "cancelled";
  const [products, setProducts] = useState<Product[] | undefined>();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [flat, setFlat] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postcode, setPostcode] = useState("");
  const [country, setCountry] = useState(UK);
  const [heardFrom, setHeardFrom] = useState("");
  const [promotionInput, setPromotionInput] = useState("");
  const [promotionApplied, setPromotionApplied] = useState(false);
  const [promotionPercent, setPromotionPercent] = useState(0);
  const [promotionError, setPromotionError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [checkingPayment, setCheckingPayment] = useState(true);
  const [recoveryError, setRecoveryError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");
  const [recoveryAttempt, setRecoveryAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let running = false;
    const recoverAndLoad = async () => {
      if (running) return;
      running = true;
      setCheckingPayment(true);
      setRecoveryError("");
      setLoading(false); // The Back button can restore the pre-redirect state from bfcache.
      try {
        const pending = sessionStorage.getItem(PENDING_CHECKOUT_KEY);
        if (pending) {
          // A malformed id cannot name a payment, so it is treated like one Stripe does not know.
          const response = validCheckoutSessionId(pending) ? await fetch("/api/cancel-checkout", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: pending }), signal: AbortSignal.timeout(30_000),
          }) : null;
          const result = response ? await response.json() : { status: "missing" };
          if (!active) return;
          if (result.status === "complete") {
            // Complete is not always paid: the confirmation page forgets the id once payment is verified.
            router.replace(`/order-confirmation?session_id=${encodeURIComponent(pending)}`);
            return;
          }
          if (result.status !== "missing" && (!response?.ok || result.released !== true)) throw new Error(result.error ?? "We could not close the previous payment safely. Please retry before paying again.");
          if (sessionStorage.getItem(PENDING_CHECKOUT_KEY) === pending) sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
          if (active) setPaymentMessage(result.status === "missing" ? "We could not find your previous payment session. If a payment went through, check your receipt before trying again." : "Payment cancelled. You have not been charged.");
        } else if (active && cancelled) {
          setPaymentMessage("You returned from payment. If a payment went through, check your receipt before trying again.");
        }
      } catch (cause) {
        if (active) {
          setRecoveryError(cause instanceof Error ? cause.message : "Could not check your previous payment. Please retry before paying again.");
          setCheckingPayment(false);
        }
        running = false;
        return;
      }
      // Reserved products are hidden by the catalogue: fetch only AFTER release succeeds.
      const ids = cartMode ? getCartIds() : itemId ? [itemId] : [];
      try {
        if (!ids.length) { if (active) setProducts([]); return; }
        const response = await fetch("/api/products", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error("Could not load products");
        const unavailable = new Set<string>([...(data.hiddenProductIds ?? []), ...(data.deletedProductIds ?? [])]);
        const all = (data.products ?? []) as Product[];
        const unique = all.filter((product, index) => all.findIndex((item) => String(item.id) === String(product.id)) === index && !unavailable.has(String(product.id)));
        const byId = new Map(unique.map((product) => [String(product.id), product]));
        if (active) setProducts(ids.map((id) => byId.get(id)).filter((product): product is Product => Boolean(product)));
      } catch {
        if (active) setRecoveryError("Could not reload your items. Please retry.");
      } finally {
        running = false;
        if (active) setCheckingPayment(false);
      }
    };
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) void recoverAndLoad(); };
    window.addEventListener("pageshow", onPageShow);
    void recoverAndLoad();
    return () => { active = false; window.removeEventListener("pageshow", onPageShow); };
  }, [cancelled, cartMode, itemId, recoveryAttempt, router]);

  const subtotal = products?.reduce((sum, product) => sum + product.price, 0) ?? 0;
  const discountedSubtotal = products ? Number(discountedPrices(products.map((product) => product.price), promotionApplied ? promotionPercent : 0).reduce((sum, price) => sum + price, 0).toFixed(2)) : 0;
  const discount = Number((subtotal - discountedSubtotal).toFixed(2));
  const postage = products?.length ? calculatePostage(discountedSubtotal, country) : 0;
  const total = discountedSubtotal + postage;
  const isUk = country === UK;
  const address = deliveryAddress({ addressLine, flat, city, state, postcode, country });

  const removeItem = (product: Product) => { removeCartItem(product.id); setProducts((current) => current?.filter((item) => String(item.id) !== String(product.id))); };
  const applyPromotion = async () => {
    setPromotionError("");
    const response = await fetch("/api/validate-promotion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: promotionInput, email }) });
    const data = await response.json().catch(() => ({ valid: false }));
    const valid = Boolean(response.ok && data.valid);
    setPromotionApplied(valid);
    setPromotionPercent(valid ? Number(data.percentOff ?? 0) : 0);
    if (!response.ok || !data.valid) setPromotionError("That code is not recognised or has already been used.");
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!products?.length || checkingPayment || recoveryError) return;
    setLoading(true); setError("");
    try {
      trackEvent("begin_checkout", { value: total, currency: "GBP", items: products.length });
      trackFirstParty("checkout_started");
      trackMetaEvent("InitiateCheckout", { content_ids: products.map((product) => String(product.id)), content_type: "product", value: total, currency: "GBP", num_items: products.length });
      const response = await fetch("/api/create-checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(cartMode ? { itemIds: products.map((product) => product.id) } : { itemId: products[0].id }), name, email, phone, address, country, promotionCode: promotionApplied ? promotionInput.trim().toUpperCase() : "", heardFrom, cameFrom: landingSource() }) });
      const data = await response.json();
      if (response.ok && data.url && validCheckoutSessionId(data.sessionId)) {
        try {
          sessionStorage.setItem(PENDING_CHECKOUT_KEY, data.sessionId);
        } catch {
          // Do not leave for Stripe unless Back/cancel recovery can identify the session.
          await fetch("/api/cancel-checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: data.sessionId }) }).catch(() => undefined);
          setRecoveryError("Your browser could not save the payment session. Enable session storage before trying again; the item may remain reserved briefly.");
          return;
        }
        window.location.href = data.url;
      }
      else setError(data.error ?? "Something went wrong — please try again.");
    } catch { setError("Network error — please check your connection and try again."); }
    finally { setLoading(false); }
  };

  if (recoveryError) return <main className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center gap-4 px-5 text-center"><h1 className="text-white font-bold text-xl">Check your payment</h1><p role="alert" className="max-w-lg text-red-300 text-sm">{recoveryError}</p><button onClick={() => setRecoveryAttempt((value) => value + 1)} className="bg-[#E8500A] text-white font-bold px-6 py-3">Retry payment check</button><a href="mailto:stackedracksvintage@gmail.com" className="text-white underline text-sm">Contact us</a></main>;
  if (checkingPayment || products === undefined) return <main className="min-h-screen bg-[#0a0a0a] flex items-center justify-center"><h1 className="sr-only">Checkout</h1><p className="text-[#888]">Checking your checkout…</p></main>;
  if (!products.length) return <main className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center gap-4 px-5 text-center"><h1 className="text-white font-bold text-xl">No items available in this checkout.</h1>{paymentMessage && <p role="status" className="text-[#bbb] text-sm">{paymentMessage}</p>}<p className="text-[#888] text-sm">Add an item from the shop, then return here to check out.</p><button onClick={() => router.push("/shop")} className="bg-[#E8500A] text-white font-black text-xs tracking-[0.16em] uppercase px-6 py-3">Browse the shop</button></main>;

  const summaryProps = { products, subtotal, discount, postage, total, cartMode, removeItem, country };
  return <div className="min-h-screen bg-[#0a0a0a]"><Navbar /><main className="mt-[92px] max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
    <button onClick={() => router.back()} className="text-[#888] text-xs tracking-widest uppercase hover:text-white mb-6">← Back</button>
    {paymentMessage && <p role="status" className="text-emerald-300 text-sm border border-emerald-500/30 p-4 mb-5">{paymentMessage}</p>}
    <details className="lg:hidden bg-[#111] border border-white/10 mb-7"><summary className="cursor-pointer list-none flex items-center justify-between gap-4 p-4"><span><span className="block text-[#E8500A] text-[11px] font-black tracking-[0.18em] uppercase">Order summary</span><span className="text-[#999] text-xs">{products.length} item{products.length === 1 ? "" : "s"} · {postage === 0 ? "Free delivery" : postageLabel(country)}</span></span><span className="text-white font-black text-lg">£{total.toFixed(2)}⌄</span></summary><SummaryContent {...summaryProps} /></details>
    <div className="grid lg:grid-cols-[1fr_420px] gap-10 items-start"><div><p className="text-[#E8500A] text-[11px] font-black tracking-[0.25em] uppercase mb-3">Secure checkout</p><h1 className="text-white text-2xl sm:text-3xl font-black tracking-wider mb-2" style={{ fontFamily: "var(--font-playfair-display), serif" }}>Delivery details</h1><p className="text-[#999] text-sm mb-7">We only use these details to fulfil your order.</p>
      <form onSubmit={handleSubmit} className="space-y-4"><Field label="Full name" value={name} onChange={setName} placeholder="John Smith" autoComplete="name" required /><Field label="Email" value={email} onChange={setEmail} type="email" placeholder="john@email.com" autoComplete="email" required /><Field label="Phone (optional, helps the courier)" value={phone} onChange={setPhone} type="tel" placeholder="+44 7700 900000" autoComplete="tel" /><Field label="Address line" value={addressLine} onChange={setAddressLine} placeholder="12 Example Street" autoComplete="address-line1" required /><Field label="Flat, apartment or unit (optional)" value={flat} onChange={setFlat} placeholder="Flat 4" autoComplete="address-line2" /><div className="grid sm:grid-cols-2 gap-4"><Field label="Town or city" value={city} onChange={setCity} placeholder="London" autoComplete="address-level2" required /><Field label="Postcode" value={postcode} onChange={setPostcode} placeholder={isUk ? "SW1A 1AA" : "Postcode or ZIP"} autoComplete="postal-code" required /></div>
        <div><label htmlFor="country" className="block text-[#aaa] text-[11px] tracking-[0.16em] uppercase mb-2">Country *</label><select id="country" value={country} onChange={(event) => setCountry(event.target.value)} autoComplete="country-name" required className="w-full bg-[#1a1a1a] border border-white/15 text-white text-base sm:text-sm px-4 py-3.5 outline-none focus:border-[#E8500A] focus:ring-1 focus:ring-[#E8500A]/30"><option value={UK}>{UK}</option><optgroup label="Europe">{EUROPE_COUNTRIES.map((option) => <option key={option} value={option}>{option}</option>)}</optgroup><optgroup label="Rest of the world">{WORLD_COUNTRIES.map((option) => <option key={option} value={option}>{option}</option>)}</optgroup></select>{!isUk && <p className="text-[#999] text-xs mt-2">International tracked delivery with Royal Mail · £{postage.toFixed(2)}. Any import duties are paid by the buyer.</p>}</div>
        {country === US && <Field label="State" value={state} onChange={setState} placeholder="New York" autoComplete="address-level1" required />}
        <div><label htmlFor="heard-from" className="block text-[#aaa] text-[11px] tracking-[0.16em] uppercase mb-2">How did you find us? <span className="normal-case tracking-normal text-[#777]">(optional)</span></label><select id="heard-from" value={heardFrom} onChange={(event) => setHeardFrom(event.target.value)} className="w-full bg-[#1a1a1a] border border-white/15 text-white text-base sm:text-sm px-4 py-3.5 outline-none focus:border-[#E8500A] focus:ring-1 focus:ring-[#E8500A]/30"><option value="">Choose one</option>{HEARD_FROM_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}</select></div>
        <div className="border border-white/10 p-4"><label htmlFor="promotion-code" className="block text-[#bbb] text-[11px] tracking-[0.14em] uppercase mb-2">Discount code</label><div className="flex gap-2"><input id="promotion-code" value={promotionInput} onChange={(event) => { setPromotionInput(event.target.value); setPromotionApplied(false); setPromotionPercent(0); setPromotionError(""); }} placeholder="Enter code" className="min-w-0 flex-1 bg-[#1a1a1a] border border-white/15 text-white text-base px-4 py-3 outline-none focus:border-[#E8500A] uppercase" /><button type="button" onClick={() => void applyPromotion()} className="min-h-12 border border-white/20 text-white px-4 text-xs font-bold uppercase hover:border-[#E8500A]">Apply</button></div>{promotionApplied && <p className="text-emerald-300 text-xs mt-2">{promotionPercent}% discount applied — you save £{discount.toFixed(2)}.</p>}{promotionError && <p className="text-red-300 text-xs mt-2">{promotionError}</p>}</div>
        {isUk && discountedSubtotal < FREE_SHIPPING_THRESHOLD && <p className="text-[#F5C300] text-xs">Add £{(FREE_SHIPPING_THRESHOLD - discountedSubtotal).toFixed(2)} more after discounts for free UK delivery.</p>}{postage === 0 && <p className="text-emerald-300 text-xs font-bold">✓ Free UK tracked delivery applied</p>}{error && <p className="text-red-300 text-xs border border-red-500/30 bg-red-500/10 px-4 py-3" role="alert">{error}</p>}
        <button type="submit" disabled={loading || !name || !email || !addressLine || !city || !postcode} className="w-full bg-[#E8500A] disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-sm tracking-[0.18em] uppercase py-4 hover:bg-[#c94009] transition-colors flex items-center justify-center gap-3">{loading ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Opening secure payment…</> : <>Continue to payment · £{total.toFixed(2)} →</>}</button><p className="text-[#8a8a8a] text-[11px] text-center">Secure Stripe payment · Card details never touch our servers</p>
      </form></div><aside className="hidden lg:block bg-[#111] border border-white/10"><div className="flex justify-between p-6 pb-0"><p className="text-[#E8500A] text-[11px] font-black tracking-[0.2em] uppercase">Order summary</p><span className="text-[#888] text-xs">{products.length} item{products.length === 1 ? "" : "s"}</span></div><SummaryContent {...summaryProps} /></aside></div>
  </main></div>;
}

export default function CheckoutPage() { return <Suspense><CheckoutContent /></Suspense>; }
