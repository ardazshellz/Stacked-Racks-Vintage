import Stripe from "stripe";
import { createCancelCheckoutHandler } from "@/lib/server/cancel-checkout";
import { getSupabaseAdmin } from "@/lib/server/supabase";
import { sameOrigin, withinRateLimit } from "@/lib/server/request-security";

function stripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Payments unavailable");
  return new Stripe(key, { timeout: 10_000, maxNetworkRetries: 0 });
}

export const POST = createCancelCheckoutHandler({
  sameOrigin,
  withinRateLimit: (req) => withinRateLimit(req, "cancel-checkout", 30, 60 * 60),
  retrieveSession: (id) => stripe().checkout.sessions.retrieve(id),
  expireSession: (id) => stripe().checkout.sessions.expire(id),
  releaseReservation: async (token) => {
    const { error } = await getSupabaseAdmin().rpc("release_product_reservation", { p_token: token });
    if (error) throw new Error("Reservation release failed");
  },
});
