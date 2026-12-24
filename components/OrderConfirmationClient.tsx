"use client";

import { useEffect } from "react";
import { removeCartItems } from "@/lib/cart";
import { trackEvent } from "@/lib/analytics";
import { trackMetaEvent } from "@/lib/meta-pixel";
import { PENDING_CHECKOUT_KEY } from "@/lib/checkout-session";

export default function OrderConfirmationClient({ sessionId, itemIds, orderId, total, itemCount }: { sessionId: string; itemIds: string; orderId: string; total: number; itemCount: number }) {
  useEffect(() => {
    try { if (sessionStorage.getItem(PENDING_CHECKOUT_KEY) === sessionId) sessionStorage.removeItem(PENDING_CHECKOUT_KEY); } catch { /* Storage may be disabled. */ }
    removeCartItems(itemIds.split(","));
    trackEvent("purchase", {
      transaction_id: orderId,
      value: total,
      currency: "GBP",
      items: itemCount,
    });
    trackMetaEvent("Purchase", {
      value: total,
      currency: "GBP",
      num_items: itemCount,
    }, `purchase_${orderId}`);
  }, [itemCount, itemIds, orderId, sessionId, total]);
  return null;
}
