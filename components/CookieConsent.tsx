"use client";

import { useState, useEffect } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { initialiseMetaPixel, revokeMetaConsent, trackMetaEvent } from "@/lib/meta-pixel";

const KEY = "sr_cookie_consent";

export default function CookieConsent() {
  const [consent, setConsent] = useState<"accepted" | "declined" | null>(null);
  const [ready, setReady] = useState(false);
  const gaId = process.env.NEXT_PUBLIC_GA_ID;
  const metaPixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  const pathname = usePathname();

  useEffect(() => {
    const showSettings = () => {
      if (window.location.hash === "#cookie-settings") {
        revokeMetaConsent();
        localStorage.removeItem(KEY);
        setConsent(null);
        setReady(true);
      }
    };
    const frame = window.requestAnimationFrame(() => {
      const stored = localStorage.getItem(KEY);
      if (window.location.hash === "#cookie-settings") {
        revokeMetaConsent();
        localStorage.removeItem(KEY);
        setConsent(null);
      }
      else if (stored === "accepted" || stored === "declined") setConsent(stored);
      setReady(true);
    });
    window.addEventListener("hashchange", showSettings);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener("hashchange", showSettings); };
  }, []);

  useEffect(() => {
    if (consent === "accepted" && metaPixelId) initialiseMetaPixel(metaPixelId);
  }, [consent, metaPixelId]);

  useEffect(() => {
    if (consent === "accepted" && metaPixelId) trackMetaEvent("PageView");
  }, [consent, metaPixelId, pathname]);

  const accept = () => {
    localStorage.setItem(KEY, "accepted");
    setConsent("accepted");
  };

  const decline = () => {
    revokeMetaConsent();
    localStorage.setItem(KEY, "declined");
    setConsent("declined");
  };

  const analytics = consent === "accepted" && gaId ? (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
        strategy="afterInteractive"
      />
      <Script id="ga-init" strategy="afterInteractive">{`
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        gtag('js', new Date());
        gtag('consent', 'default', { analytics_storage: 'granted' });
        gtag('config', '${gaId}', { anonymize_ip: true });
      `}</Script>
    </>
  ) : null;

  if (!ready || consent) return analytics;

  return (
    <>
      {analytics}
      <div className="fixed bottom-0 left-0 right-0 z-[200] border-t border-white/15 bg-[#111] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex max-w-5xl flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-6">
          <p className="flex-1 text-[13px] leading-snug text-[#d2d2d2]">
            <strong className="text-white">Cookies:</strong> optional Google Analytics and Meta cookies measure site use and adverts. Stripe may use essential ones when you pay.{" "}
            <a href="/legal/privacy" className="text-white underline underline-offset-2">Privacy policy</a>
          </p>
          <div className="grid shrink-0 grid-cols-2 gap-2">
            <button onClick={decline} className="min-h-11 border border-white/50 px-6 text-sm font-bold text-white transition-colors hover:border-white">Decline</button>
            <button onClick={accept} className="min-h-11 border border-white/50 px-6 text-sm font-bold text-white transition-colors hover:border-white">Accept</button>
          </div>
        </div>
      </div>
    </>
  );
}
