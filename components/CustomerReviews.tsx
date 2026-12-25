"use client";

import { useEffect, useRef } from "react";

// 15 real 5-star Vinted reviews of the shop (picked Dec 2026, verbatim). Newest and strongest first.
export const REVIEWS = [
  { name: "decroo2410", date: "Dec 2026", text: "Such a gorgeous jumper and looks brand new Very happy 😃 Great seller thank you" },
  { name: "1185davidg", date: "Dec 2026", text: "Top-notch excellent seller highly recommended" },
  { name: "danitrip", date: "Oct 2026", text: "Amazing jacket. Listed as very good. The jacket was immaculate. Great delivery and communication with the seller. Very happy with my purchase" },
  { name: "buyer0095", date: "Nov 2026", text: "Good quality item, it’s basically brand new!" },
  { name: "olliesfashions", date: "Sep 2026", text: "Absolutely unbelievable seller! Genuinely one of the nicest guys I’ve ever dealt with on Vinted. The polo is absolutely PERFECT, such a beautiful, genuine item and even better than I expected. Amazing communication, amazing service, amazing guy. An absolute legend and genuinely a credit to Vinted. Couldn’t recommend him enough — 100% buying from him again!" },
  { name: "garfm9", date: "Nov 2026", text: "Great seller, brilliant quality item, fast delivery" },
  { name: "aechclio", date: "Nov 2026", text: "Love this jacket. Packaged safe and secure. Swift postage and delivery. Thanks a lot dude." },
  { name: "jmccau2", date: "Nov 2026", text: "Great seller. Item is brilliant and in condition as listed. Highly recommend" },
  { name: "lilnim", date: "Nov 2026", text: "obsessed!!!! thanks so much. it looks amazing x" },
  { name: "adp2009", date: "Nov 2026", text: "coat in amazing condition and came quick" },
  { name: "haroldvintage30", date: "Nov 2026", text: "Jacket is perfect and fast postage. Thank you 🤩" },
  { name: "retrokid1994", date: "Nov 2026", text: "Top top! Quick delivery, great help! Lovely product!" },
  { name: "fld72", date: "Feb 2025", text: "fast delivery, great seller. product was excellent, looked good in photos but better in person. very happy!" },
  { name: "connor1991x", date: "Feb 2025", text: "Great communication excellent seller fantastic item buy with complete confidence!!" },
  { name: "yell0wsubm4rine", date: "Jan 2025", text: "lovely seller, speedy shipping and the items were gorgeous and exactly as described! will definitely be back for more in future ! :)" }
] as const;

const VINTED_FEEDBACK_URL = "https://www.vinted.co.uk/member/59714764?tab=feedback";

export function ReviewCard({ review }: { review: (typeof REVIEWS)[number] }) {
  return (
    <article className={`mr-4 flex flex-none flex-col border border-white/10 bg-[#111] p-5 ${review.text.length > 160 ? "w-[340px] sm:w-[440px]" : "w-[280px] sm:w-[320px]"}`}>
      <div className="text-sm tracking-[0.12em] text-[#F5C300]" aria-label="5 out of 5 stars">★★★★★</div>
      <blockquote className="mt-3 flex-1 whitespace-normal text-sm leading-6 text-[#d0d0d0]">&ldquo;{review.text}&rdquo;</blockquote>
      <p className="mt-4 flex justify-between gap-3 border-t border-white/8 pt-3 text-xs font-black tracking-[0.08em] text-white">
        <span>{review.name}</span><span className="font-normal text-[#777]">Vinted · {review.date}</span>
      </p>
    </article>
  );
}

/**
 * Reviews drift right to left on their own. Hover, focus, touch, a trackpad swipe or the arrows
 * take over: the rail stops, people scroll it themselves, and it carries on 4 seconds after they let go.
 */
export function ReviewRail() {
  const ref = useRef<HTMLDivElement>(null);
  const held = useRef(false);   // pointer over it or focus inside
  const manual = useRef(false); // true until 4 seconds after a manual scroll
  const timer = useRef(0);
  const pos = useRef(0);        // exact position; scrollLeft alone rounds away slow steps

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let last = performance.now(), frame = 0;
    const tick = (now: number) => {
      const half = el.scrollWidth / 2;
      if (held.current || manual.current) pos.current = el.scrollLeft;
      else {
        pos.current += (now - last) * 0.035; // about 35px a second
        if (pos.current >= half) pos.current -= half;
        el.scrollLeft = pos.current;
      }
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const pause = () => {
    manual.current = true;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { manual.current = false; }, 4000);
  };
  // Endless both ways: jump by one copy's width at either end.
  const wrap = () => {
    const el = ref.current; if (!el) return;
    const half = el.scrollWidth / 2;
    if (el.scrollLeft >= half) el.scrollLeft -= half;
    else if (el.scrollLeft <= 0 && (held.current || manual.current)) el.scrollLeft += half;
  };
  const step = (dir: 1 | -1) => { pause(); ref.current?.scrollBy({ left: dir * 340, behavior: "smooth" }); };

  return (
    <div className="relative">
      <div
        ref={ref}
        role="region"
        aria-label="Customer reviews. Scroll sideways to read more."
        tabIndex={0}
        onScroll={wrap}
        onWheel={pause}
        onTouchStart={pause}
        onTouchEnd={pause}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") held.current = true; }}
        onPointerLeave={() => { held.current = false; }}
        onFocus={() => { held.current = true; }}
        onBlur={() => { held.current = false; }}
        className="scrollbar-none flex overflow-x-auto"
      >
        {REVIEWS.map((review) => <ReviewCard key={review.name} review={review} />)}
        <div aria-hidden="true" className="contents">{REVIEWS.map((review) => <ReviewCard key={`copy-${review.name}`} review={review} />)}</div>
      </div>
      <div className="mt-5 flex justify-center gap-3">
        {([-1, 1] as const).map((dir) => (
          <button key={dir} type="button" onClick={() => step(dir)} aria-label={dir < 0 ? "Previous reviews" : "Next reviews"}
            className="flex h-11 w-11 items-center justify-center border border-white/15 text-white transition-colors hover:border-[#E8500A] hover:text-[#E8500A]">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d={dir < 0 ? "M15 19l-7-7 7-7" : "M9 5l7 7-7 7"} /></svg>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function CustomerReviews() {
  return (
    <section aria-labelledby="customer-reviews-heading" className="border-t border-white/5 bg-[#080808] py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="mb-3 text-center text-[10px] font-black uppercase tracking-[0.3em] text-[#E8500A]">Vinted Feedback · Rated 4.8</p>
        <h2 id="customer-reviews-heading" className="text-center text-2xl font-black tracking-wider text-white sm:text-3xl" style={{ fontFamily: "var(--font-playfair-display), serif" }}>
          What our customers say
        </h2>
        <p className="mt-3 text-center text-xs tracking-wide text-[#8a8a8a] sm:text-sm">Real buyer reviews. Swipe, scroll or use the arrows to read more.</p>
      </div>
      <div className="mt-8"><ReviewRail /></div>
      <div className="mt-6 px-4 text-center sm:px-6 lg:px-8">
        <a href={VINTED_FEEDBACK_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center border border-[#F5C300]/50 px-5 py-3 text-center text-[11px] font-black uppercase tracking-[0.15em] text-[#F5C300] transition-colors hover:bg-[#F5C300]/10">
          See all 2,500+ reviews on Vinted
        </a>
      </div>
    </section>
  );
}
