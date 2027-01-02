"use client";

import { useState, useEffect } from "react";
import { loadProducts } from "@/lib/live-catalogue";
import type { Product } from "@/lib/products";

// Server lists already shown once. Seeing one again means the router restored an old page (Back/Forward).
const shownLists = new WeakSet<Product[]>();

const RETRY_MS = 5000;

/**
 * The server's list, downloaded again only when it is empty or may be out of date. A failed load keeps the last good list.
 * `cachedPage`: the page comes from the CDN and may be hours old, so always download, and try once more if that fails.
 * `live` is false until that download arrives: do not offer anything for sale before then.
 */
export function useProducts(initialProducts: Product[], cachedPage = false): { products: Product[]; live: boolean } {
  const [live, setLive] = useState(!cachedPage);
  const [products, setProducts] = useState(initialProducts);
  const [serverList, setServerList] = useState(initialProducts);
  // A new server list wins, unless it is empty: that is also what a page gets when the database is down.
  if (serverList !== initialProducts) {
    setServerList(initialProducts);
    if (cachedPage) setLive(false);
    if (initialProducts.length) setProducts(initialProducts);
  }

  useEffect(() => {
    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const refresh = async () => {
      const loaded = await loadProducts();
      if (active && loaded) { setProducts(loaded); setLive(true); }
      return Boolean(loaded);
    };
    // The browser can also bring back a whole frozen page, where sold one-offs would linger.
    const onPageShow = (event: PageTransitionEvent) => { if (!event.persisted) return; if (cachedPage) setLive(false); void refresh(); };
    const mayBeOld = cachedPage || !initialProducts.length || shownLists.has(initialProducts);
    if (mayBeOld) void refresh().then((ok) => { if (active && !ok && cachedPage) retry = setTimeout(refresh, RETRY_MS); });
    shownLists.add(initialProducts);
    window.addEventListener("sr:products-updated", refresh);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      active = false;
      clearTimeout(retry);
      window.removeEventListener("sr:products-updated", refresh);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [initialProducts, cachedPage]);

  return { products, live };
}
