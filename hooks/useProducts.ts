"use client";

import { useState, useEffect } from "react";
import type { Product } from "@/lib/products";

// Server lists already shown once. Seeing one again means the router restored an old page (Back/Forward).
const shownLists = new WeakSet<Product[]>();

/** The server's list, replaced by a fresh download only when that list is empty or may be out of date. */
export function useProducts(initialProducts: Product[]): Product[] {
  const [live, setLive] = useState<{ replaces: Product[]; products: Product[] } | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/products", { cache: "no-store" });
        const data = await response.json();
        if (active && response.ok) setLive({ replaces: initialProducts, products: data.products ?? [] });
      } catch {
        if (active) setLive(null);
      }
    };
    // The browser can also bring back a whole frozen page, where sold one-offs would linger.
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) void refresh(); };
    if (!initialProducts.length || shownLists.has(initialProducts)) void refresh();
    shownLists.add(initialProducts);
    window.addEventListener("sr:products-updated", refresh);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      active = false;
      window.removeEventListener("sr:products-updated", refresh);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [initialProducts]);

  // A newer server list beats an older download.
  return live?.replaces === initialProducts && live.products.length ? live.products : initialProducts;
}
