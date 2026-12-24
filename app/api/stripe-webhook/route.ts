import { NextResponse } from "next/server";
import Stripe from "stripe";
import nodemailer from "nodemailer";
import { rowToProduct, type ProductRow } from "@/lib/product-db";
import { getSupabaseAdmin } from "@/lib/server/supabase";
import { processPaidCheckout, processExpiredCheckout, STOCK_CONFLICT_MESSAGE } from "@/lib/server/paid-checkout";

export const runtime = "nodejs";

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function metadataArray<T extends string | number>(value: string | undefined, type: "string" | "number"): T[] {
  try {
    const parsed = JSON.parse(value ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => type === "number" ? Number(item) : String(item))
      .filter((item) => type === "number" ? Number.isFinite(item) : Boolean(item)) as T[];
  } catch {
    return [];
  }
}

export async function POST(req: Request) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripeKey || stripeKey.length < 30 || !webhookSecret || webhookSecret.length < 20) {
    return NextResponse.json({ error: "Stripe webhook is not configured" }, { status: 500 });
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing Stripe signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = new Stripe(stripeKey).webhooks.constructEvent(await req.text(), signature, webhookSecret);
  } catch (error) {
    console.error("Stripe signature verification failed:", error);
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();

  if (event.type === "checkout.session.expired") {
    const expired = event.data.object as Stripe.Checkout.Session;
    const token = expired.metadata?.reservation_token;
    const result = await processExpiredCheckout(token, {
      releaseReservation: async (token) => {
        const { error } = await supabase.rpc("release_product_reservation", { p_token: token });
        if (error) throw error;
      },
      notifyAbandoned: async () => {
        // Record the unfinished checkout once (Stripe can resend events) and warn the owner.
        const { data: seen } = await supabase.from("admin_audit_log").select("id").eq("action", "checkout.abandoned").eq("target_id", expired.id).limit(1);
        if (!seen?.length) {
          const meta = expired.metadata ?? {};
          const details = {
            customer_name: meta.customer_name ?? "",
            customer_email: expired.customer_email ?? expired.customer_details?.email ?? "",
            customer_phone: meta.customer_phone ?? "",
            items: metadataArray<string>(meta.item_names, "string"),
            total: (expired.amount_total ?? 0) / 100,
            heard_from: meta.heard_from ?? "",
            came_from: meta.came_from ?? "",
          };
          await supabase.from("admin_audit_log").insert({ action: "checkout.abandoned", target_type: "checkout", target_id: expired.id, details });
          const gmailPass = process.env.GMAIL_APP_PASSWORD;
          const gmailUser = process.env.GMAIL_USER ?? "stackedracksvintage@gmail.com";
          if (gmailPass && gmailPass.length >= 12) {
            try {
              await nodemailer.createTransport({ host: "smtp.gmail.com", port: 587, secure: false, auth: { user: gmailUser, pass: gmailPass } }).sendMail({
                from: `"Stacked Racks Vintage" <${gmailUser}>`,
                to: process.env.OWNER_EMAIL ?? gmailUser,
                subject: `Unfinished checkout — ${details.items[0] ?? "item"} · not paid`,
                html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;background:#0a0a0a;color:#fff;padding:32px">
                  <h1 style="color:#F5C300">Checkout not completed</h1><p>Someone started checkout but went back or did not finish paying. No money was taken, and the item should be back on sale.</p>
                  <p>${details.items.map(escapeHtml).join("<br>")}</p><p><strong>Total:</strong> £${details.total.toFixed(2)}</p>
                  <p><strong>Name:</strong> ${escapeHtml(details.customer_name)}<br><strong>Email:</strong> ${escapeHtml(details.customer_email)}<br><strong>Phone:</strong> ${escapeHtml(details.customer_phone)}</p></div>`,
              });
            } catch (error) {
              console.error("Abandoned checkout email failed:", error); // no retry: the admin page still lists it
            }
          }
        }
      },
    });
    if (result.status === 500) return NextResponse.json({ error: result.error }, { status: 500 });
    return NextResponse.json({ received: true, reservationReleased: result.reservationReleased });
  }

  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    const paymentIntent = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
    if (paymentIntent) {
      const refundedAmount = Number(charge.amount_refunded ?? 0) / 100;
      await supabase
        .from("orders")
        .update({
          payment_status: charge.refunded ? "refunded" : "partially_refunded",
          fulfilment_status: "refunded",
          refunded_amount: refundedAmount,
          updated_at: new Date().toISOString(),
        })
        .eq("stripe_payment_intent", paymentIntent);
    }
    return NextResponse.json({ received: true });
  }

  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return NextResponse.json({ received: true });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  if (session.payment_status !== "paid") {
    return NextResponse.json({ received: true });
  }

  const metadata = session.metadata ?? {};
  const orderId = `SR-${session.id.slice(-12).toUpperCase()}`;
  const itemIds = metadataArray<string>(metadata.item_ids, "string");
  const itemNames = metadataArray<string>(metadata.item_names, "string");
  const itemBrands = metadataArray<string>(metadata.item_brands, "string");
  const itemPrices = metadataArray<number>(metadata.item_prices, "number");
  const itemPrice = itemPrices.length ? itemPrices.reduce((sum, price) => sum + price, 0) : Number(metadata.item_price ?? 0);
  const postage = Number(metadata.postage ?? 0);
  const total = Number(session.amount_total ?? Math.round((itemPrice + postage) * 100)) / 100;
  const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? "";
  const reservationToken = metadata.reservation_token ?? "";
  const databaseItemIds = itemIds.filter((id) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id));
  const productCosts = new Map<string, number>();
  if (databaseItemIds.length) {
    const { data: productRows, error: productCostError } = await supabase
      .from("products")
      .select("*")
      .in("id", databaseItemIds);
    if (productCostError) {
      console.error("Could not read private product costs for order snapshot:", productCostError);
    } else {
      for (const row of (productRows ?? []) as ProductRow[]) {
        const product = rowToProduct(row);
        productCosts.set(String(product.id), Number(product.costPrice) || 0);
      }
    }
  }
  const items = itemNames.map((name, index) => ({
    id: itemIds[index] ?? "",
    name,
    brand: itemBrands[index] ?? "",
    price: Number(itemPrices[index] ?? 0),
    costPrice: productCosts.get(itemIds[index] ?? "") ?? 0,
  }));

  const stockItemIds = (itemIds.length ? itemIds : [metadata.item_id ?? ""])
    .filter((id) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id));
  const expectedItems = Math.max(itemIds.length, itemNames.length, Number(metadata.item_count) || 0, stockItemIds.length, 1);
  const result = await processPaidCheckout(expectedItems, {
    completeStock: async () => {
      if (reservationToken) {
        const { data, error } = await supabase.rpc("complete_product_reservation", { p_token: reservationToken });
        if (error) throw error;
        if (typeof data !== "number") throw new Error("Missing stock completion count");
        return data;
      }
      // Old checkouts without a token cannot tell this sale from a later restock,
      // so a repeat message for a saved order must not zero the stock again.
      const { data: saved, error: savedError } = await supabase.from("orders").select("id").eq("stripe_session_id", session.id).maybeSingle();
      if (savedError) throw savedError;
      if (!saved && stockItemIds.length) {
        const { error } = await supabase.from("products")
          .update({ stock: 0, updated_at: new Date().toISOString() }).in("id", stockItemIds);
        if (error) throw error;
      }
      return null;
    },
    findOrder: async () => {
      const { data, error } = await supabase.from("orders").select("*").eq("stripe_session_id", session.id).maybeSingle();
      if (error) throw error;
      return data;
    },
    insertOrder: async (stockConflict) => {
      const { data, error } = await supabase
        .from("orders")
        .insert({
          id: orderId,
          stripe_session_id: session.id,
          stripe_payment_intent: paymentIntent,
          source: "stripe",
          item_id: itemIds.join(",") || metadata.item_id || "",
          item_name: itemNames.join(" | ") || metadata.item_name || "Vintage item",
          brand: [...new Set(itemBrands)].join(", ") || metadata.item_brand || "",
          price: itemPrice,
          postage,
          total,
          customer_name: metadata.customer_name ?? session.customer_details?.name ?? "",
          customer_email: session.customer_details?.email ?? session.customer_email ?? "",
          customer_phone: metadata.customer_phone ?? session.customer_details?.phone ?? "",
          customer_address: metadata.customer_address ?? "",
          payment_status: "paid",
          fulfilment_status: "paid",
          notes: stockConflict ? STOCK_CONFLICT_MESSAGE : "",
          items,
          heard_from: metadata.heard_from ?? "",
          came_from: metadata.came_from ?? "",
          date_of_sale: new Date().toISOString(),
        })
        .select("*")
        .single();
      if (error) throw error;
      if (!data) throw new Error("Missing inserted order");
      return data;
    },
    recordConflict: async (order, completed) => {
      const { error } = await supabase.from("admin_audit_log").insert({
        action: "order.stock_conflict", target_type: "order", target_id: order.id,
        details: { stripe_session_id: session.id, expected_items: expectedItems, completed_items: completed, message: STOCK_CONFLICT_MESSAGE },
      });
      if (error) throw error;
    },
    sendConflictEmail: async (order) => {
      const gmailPass = process.env.GMAIL_APP_PASSWORD;
      const gmailUser = process.env.GMAIL_USER ?? "stackedracksvintage@gmail.com";
      if (!gmailPass || gmailPass.length < 12) throw new Error("Stock conflict email: Gmail SMTP is not configured");
      await nodemailer.createTransport({ host: "smtp.gmail.com", port: 587, secure: false, auth: { user: gmailUser, pass: gmailPass } }).sendMail({
        from: `"Stacked Racks Vintage" <${gmailUser}>`, to: process.env.OWNER_EMAIL ?? gmailUser,
        subject: STOCK_CONFLICT_MESSAGE,
        text: `${STOCK_CONFLICT_MESSAGE}\n\nOrder: ${order.id}\nStripe checkout: ${session.id}\nItems: ${order.item_name}\nPayment was received. Check stock and the other sales channels before dispatching.`,
      });
    },
    reportAlarmError: (error) => console.error("Paid order stock alarm failed; check the order note:", error),
  });
  if (result.status === 500) return NextResponse.json({ error: result.error }, { status: 500 });
  const order = result.order;
  if (result.inserted) {
    if (metadata.discount_code) {
      if (metadata.discount_source === "promotion") {
        const { error: promotionError } = await supabase.rpc("redeem_promotion_code", { p_code: metadata.discount_code });
        if (promotionError) console.error("Promotion redemption update failed:", promotionError);
      } else {
        const subscriberUpdate = supabase.from("subscribers").update({ discount_redeemed_at: new Date().toISOString(), updated_at: new Date().toISOString() });
        if (metadata.discount_subscriber_email) await subscriberUpdate.eq("email", metadata.discount_subscriber_email);
        else await subscriberUpdate.eq("discount_code", metadata.discount_code);
      }
    }

    await supabase.from("admin_audit_log").insert({
      action: "order.paid",
      target_type: "order",
      target_id: orderId,
      details: { stripe_session_id: session.id, total },
    });
  }

  const gmailPass = process.env.GMAIL_APP_PASSWORD;
  const gmailUser = process.env.GMAIL_USER ?? "stackedracksvintage@gmail.com";
  const ownerEmail = process.env.OWNER_EMAIL ?? gmailUser;
  if (!gmailPass || gmailPass.length < 12) {
    console.error("Gmail SMTP is not configured");
    return NextResponse.json({ received: true, emailConfigured: false });
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    auth: { user: gmailUser, pass: gmailPass },
  });

  const customerName = escapeHtml(order.customer_name);
  const customerEmail = String(order.customer_email ?? "");
  const address = escapeHtml(order.customer_address);
  const emailItems = (itemNames.length ? itemNames : [String(order.item_name ?? "Vintage item")])
    .map((name, index) => ({
      name: escapeHtml(name),
      brand: escapeHtml(itemBrands[index] ?? (itemNames.length ? "" : order.brand)),
      price: Number(itemPrices[index] ?? (itemNames.length ? 0 : itemPrice)),
    }));
  const itemListHtml = emailItems.map((item) =>
    `<div style="padding:10px 0;border-bottom:1px solid #222"><strong>${item.name}</strong>${item.brand ? `<br><span style="color:#aaa">${item.brand}</span>` : ""}${item.price ? `<span style="float:right">£${item.price.toFixed(2)}</span>` : ""}</div>`,
  ).join("");
  const subjectItem = emailItems.length > 1 ? `${emailItems.length} vintage items` : String(order.item_name);
  let emailFailed = false;

  if (customerEmail && !order.customer_email_sent) {
    try {
      await transporter.sendMail({
        from: `"Stacked Racks Vintage" <${gmailUser}>`,
        to: customerEmail,
        subject: `Order confirmed — ${subjectItem}`,
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;background:#0a0a0a;color:#fff;padding:32px">
          <h1 style="color:#E8500A">Order confirmed</h1><p>Thanks ${customerName}, your payment was successful.</p>
          <div style="background:#111;border:1px solid #222;padding:20px;margin:20px 0">${itemListHtml}
          <p>Items £${itemPrice.toFixed(2)} · Postage £${postage.toFixed(2)} · <strong>Total £${total.toFixed(2)}</strong></p></div>
          <p style="white-space:pre-line;color:#aaa">Shipping to:<br>${address}</p><p>We aim to dispatch within 24–48 hours.</p>
          <p style="color:#555;font-size:12px">Order ${escapeHtml(order.id)}</p></div>`,
      });
      await supabase.from("orders").update({ customer_email_sent: true }).eq("id", order.id);
    } catch (error) {
      emailFailed = true;
      console.error("Customer email failed:", error);
    }
  }

  if (!order.owner_email_sent) {
    try {
      await transporter.sendMail({
        from: `"Stacked Racks Vintage" <${gmailUser}>`,
        to: ownerEmail,
        subject: `New sale — ${subjectItem} · £${total.toFixed(2)}`,
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;background:#0a0a0a;color:#fff;padding:32px">
          <h1 style="color:#E8500A">New paid order</h1>${itemListHtml}
          <p>Items £${itemPrice.toFixed(2)} · Postage £${postage.toFixed(2)} · <strong>Total £${total.toFixed(2)}</strong></p>
          <p><strong>Customer:</strong> ${customerName}<br><strong>Email:</strong> ${escapeHtml(customerEmail)}<br><strong>Phone:</strong> ${escapeHtml(order.customer_phone)}<br><strong>Found us via:</strong> ${escapeHtml(order.heard_from || order.came_from || "Unknown")}</p>
          <p style="white-space:pre-line"><strong>Address:</strong><br>${address}</p><p>Order ${escapeHtml(order.id)}</p></div>`,
      });
      await supabase.from("orders").update({ owner_email_sent: true }).eq("id", order.id);
    } catch (error) {
      emailFailed = true;
      console.error("Owner email failed:", error);
    }
  }

  if (emailFailed) return NextResponse.json({ error: "Order saved; email delivery will retry" }, { status: 500 });
  return NextResponse.json({ received: true });
}
