import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import type { Product } from "@/lib/products";
import { rowToProduct, type ProductRow } from "@/lib/product-db";
import { getSupabaseAdmin } from "@/lib/server/supabase";
import { getProductSettings } from "@/lib/server/product-settings";
import { calculatePostage, postageLabel, shippingZone } from "@/lib/shipping";
import { sameOrigin, withinRateLimit } from "@/lib/server/request-security";
import { discountedPrices } from "@/lib/promotions";
import { validatePromotion } from "@/lib/server/promotions";

import { productUnavailable } from "@/lib/listing-schedule";
import { HEARD_FROM_OPTIONS } from "@/lib/traffic-source";
import { checkoutReturnPath } from "@/lib/checkout-session";
import { CheckoutReservationError, claimCheckoutProduct, reserveCheckoutProducts, releaseAfterCheckoutFailure, type CreationState, type ReservationProduct } from "@/lib/server/checkout-reservation";

const MAX_ITEMS = 8;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  if (!(await withinRateLimit(req, "checkout", 20, 60 * 60))) {
    return NextResponse.json({ error: "Too many checkout attempts. Please try again later." }, { status: 429 });
  }
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey || stripeKey.length < 30) return NextResponse.json({ error: "Stripe not configured" }, { status: 500 });

  const stripe = new Stripe(stripeKey);
  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
  const { itemIds, itemId, name, email, phone, address, country, promotionCode, heardFrom, cameFrom } = await req.json();
  const requestedIds = [...new Set((Array.isArray(itemIds) ? itemIds : itemId ? [itemId] : []).map(String))].slice(0, MAX_ITEMS);

  if (!requestedIds.length || !name || !email || !phone || !address) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const safeName = String(name).trim().slice(0, 120);
  const safeEmail = String(email).trim().toLowerCase().slice(0, 254);
  const safePhone = String(phone).trim().slice(0, 50);
  const safeCountry = String(country ?? "United Kingdom");
  if (!shippingZone(safeCountry)) return NextResponse.json({ error: "We can't ship to that country yet" }, { status: 400 });
  const safeAddress = `${String(address).trim().slice(0, 450)}\n${safeCountry}`;
  const safeHeardFrom = (HEARD_FROM_OPTIONS as readonly string[]).includes(String(heardFrom)) ? String(heardFrom) : "";
  const safeCameFrom = String(cameFrom ?? "").trim().slice(0, 60);
  if (!safeEmail.includes("@") || safeName.length < 2 || safeAddress.length < 8) {
    return NextResponse.json({ error: "Please check your customer details" }, { status: 400 });
  }

  let reservationToken = "";
  let creationState: CreationState = "not_started";
  try {
    const settings = await getProductSettings();
    if (requestedIds.some((id) => productUnavailable(settings, id))) {
      return NextResponse.json({ error: "One of these items is no longer available" }, { status: 409 });
    }

    const dynamicIds = requestedIds.filter((id) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id));
    if (dynamicIds.length !== requestedIds.length) {
      return NextResponse.json({ error: "One of these items is no longer available" }, { status: 409 });
    }

    const supabase = getSupabaseAdmin();
    reservationToken = randomUUID();
    const { rows: reservedRows, expiresAt } = await reserveCheckoutProducts<ProductRow & ReservationProduct>(dynamicIds, reservationToken, {
      now: Date.now,
      readProducts: async (ids) => {
        const { data, error } = await supabase.from("products").select("*").in("id", ids);
        if (error) throw error;
        return data ?? [];
      },
      listSessions: (query) => stripe.checkout.sessions.list(query, { timeout: 8_000, maxNetworkRetries: 0 }),
      claimProduct: (observed, token, deadline) => claimCheckoutProduct(supabase, observed, token, deadline),
      releaseReservation: async (token) => {
        const { error } = await supabase.rpc("release_product_reservation", { p_token: token });
        if (error) throw error;
      },
    });
    const products = (reservedRows as ProductRow[]).map(rowToProduct) as Product[];

    const originalSubtotal = products.reduce((sum, product) => sum + product.price, 0);
    const promotion = promotionCode ? await validatePromotion(supabase, promotionCode, safeEmail) : { valid: false as const };
    if (promotionCode && !promotion.valid) {
      const { error } = await supabase.rpc("release_product_reservation", { p_token: reservationToken });
      if (error) throw error;
      reservationToken = "";
      return NextResponse.json({ error: "That discount code is invalid, expired or does not match this email address." }, { status: 400 });
    }
    const discountApplied = promotion.valid;
    const percentOff = promotion.valid ? promotion.percentOff : 0;
    const itemPrices = discountedPrices(products.map((product) => product.price), percentOff);
    const subtotal = Number(itemPrices.reduce((sum, price) => sum + price, 0).toFixed(2));
    const postage = calculatePostage(subtotal, safeCountry);
    const postagePence = Math.round(postage * 100);
    creationState = "started";
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        ...products.map((product, index) => ({
          price_data: {
            currency: "gbp",
            product_data: {
              name: product.name,
              description: `${product.brand} · Stacked Racks Vintage`,
              images: product.imageUrls?.slice(0, 1),
            },
            unit_amount: Math.round(itemPrices[index] * 100),
          },
          quantity: 1,
        })),
        ...(postagePence > 0 ? [{
          price_data: { currency: "gbp", product_data: { name: `${postageLabel(safeCountry)} (Royal Mail)` }, unit_amount: postagePence },
          quantity: 1,
        }] : []),
      ],
      mode: "payment",
      expires_at: Math.floor(Date.parse(expiresAt) / 1000),
      customer_email: safeEmail,
      client_reference_id: String(products[0].id),
      metadata: {
        item_ids: JSON.stringify(products.map((product) => String(product.id))),
        item_names: JSON.stringify(products.map((product) => product.name.slice(0, 45))),
        item_brands: JSON.stringify(products.map((product) => product.brand.slice(0, 24))),
        item_prices: JSON.stringify(itemPrices),
        item_id: products.map((product) => String(product.id)).join(",").slice(0, 500),
        item_name: products.map((product) => product.name).join(" | ").slice(0, 500),
        item_brand: [...new Set(products.map((product) => product.brand))].join(", ").slice(0, 500),
        item_price: String(subtotal),
        discount_code: promotion.valid ? promotion.code : "",
        discount_source: promotion.valid ? promotion.source : "",
        discount_percent: String(percentOff),
        discount_subscriber_email: promotion.valid && promotion.source === "subscriber" ? safeEmail : "",
        discount_amount: discountApplied ? String(Number((originalSubtotal - subtotal).toFixed(2))) : "0",
        item_count: String(products.length),
        postage: String(postage),
        shipping_country: safeCountry,
        customer_name: safeName,
        customer_phone: safePhone,
        customer_address: safeAddress,
        reservation_token: reservationToken,
        heard_from: safeHeardFrom,
        came_from: safeCameFrom,
      },
      success_url: `${base}/order-confirmation?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}${checkoutReturnPath(requestedIds[0], Array.isArray(itemIds))}`,
    }, { idempotencyKey: reservationToken, timeout: 10_000, maxNetworkRetries: 0 });
    creationState = "succeeded";

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    // The helper has already released any partial basket. Do not release a
    // different buyer's token or turn reconciliation failures into availability.
    if (error instanceof CheckoutReservationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Stripe Checkout Session error:", error);
    if (reservationToken) {
      try {
        await releaseAfterCheckoutFailure(error, creationState, async () => {
          const { error: releaseError } = await getSupabaseAdmin().rpc("release_product_reservation", { p_token: reservationToken });
          if (releaseError) throw releaseError;
        });
      } catch (releaseError) {
        console.error("Checkout reservation release failed:", releaseError);
      }
    }
    return NextResponse.json({ error: "Payments are temporarily unavailable" }, { status: 503 });
  }
}
