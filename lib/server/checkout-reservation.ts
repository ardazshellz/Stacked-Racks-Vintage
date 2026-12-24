import type { SupabaseClient } from "@supabase/supabase-js";

// Stripe refuses an expiry under 30 minutes from session creation. The extra 3 minutes
// cover stock claims, the discount check and clock drift before Stripe sees the request.
export const HOLD_MS = 33 * 60 * 1000;
// reserved_until is also the Stripe expiry, and Stripe allows at most 24 hours between
// creation and expiry. Searching that whole day finds the session whatever our clock said.
const MAX_SESSION_LIFE_SECONDS = 24 * 60 * 60;
const ROUNDING_SECONDS = 5 * 60;
export const PURCHASE_CONFLICT = "One of these items is being purchased by another customer";

export type ReservationProduct = {
  id: string;
  stock: number;
  reservation_token: string | null;
  reserved_until: string | null;
};
export type SessionPage = {
  data: { id: string; status: "open" | "complete" | "expired" | null; metadata: { reservation_token?: string } | null }[];
  has_more: boolean;
};
export type SessionQuery = { created: { gte: number; lte: number }; limit: 100; starting_after?: string };
export type ReservationServices<Row extends ReservationProduct> = {
  now: () => number;
  readProducts: (ids: string[]) => Promise<Row[]>;
  listSessions: (query: SessionQuery) => Promise<SessionPage>;
  // Atomically match id, old token AND old deadline, with stock > 0.
  claimProduct: (observed: Row, token: string, expiresAt: string) => Promise<Row | null>;
  releaseReservation: (token: string) => Promise<void>;
};

// Keep the production compare-and-set query testable with an offline Data API fake.
export async function claimCheckoutProduct<Row extends ReservationProduct>(
  supabase: SupabaseClient, observed: Row, token: string, deadline: string,
): Promise<Row | null> {
  // reserve_products can overwrite ANY expired token. This update must match
  // exactly the token/deadline checked against Stripe, even for an empty hold.
  let query = supabase.from("products").update({
    reservation_token: token, reserved_until: deadline, updated_at: new Date().toISOString(),
  }).eq("id", observed.id).gt("stock", 0);
  query = observed.reservation_token === null
    ? query.is("reservation_token", null) : query.eq("reservation_token", observed.reservation_token);
  query = observed.reserved_until === null
    ? query.is("reserved_until", null) : query.eq("reserved_until", observed.reserved_until);
  const { data, error } = await query.select("*").maybeSingle<Row>();
  if (error) throw error;
  return data;
}

export class CheckoutReservationError extends Error {
  status: number;
  constructor(status: 409 | 503) {
    super(status === 409 ? PURCHASE_CONFLICT : "Payments are temporarily unavailable");
    this.status = status;
  }
}

async function checkOldSessions<Row extends ReservationProduct>(rows: Row[], deps: ReservationServices<Row>) {
  const tokens = new Map<string, number[]>();
  for (const row of rows) {
    if (!row.reservation_token) continue;
    if (!row.reserved_until) throw new CheckoutReservationError(503);
    const deadline = Math.floor(Date.parse(row.reserved_until) / 1000);
    const times = tokens.get(row.reservation_token) ?? [];
    times.push(deadline);
    tokens.set(row.reservation_token, times);
  }
  for (const [token, times] of tokens) {
    const created = {
      gte: Math.min(...times) - MAX_SESSION_LIFE_SECONDS - ROUNDING_SECONDS,
      lte: Math.max(...times) + ROUNDING_SECONDS,
    };
    let cursor: string | undefined;
    const cursors = new Set<string>();
    do {
      // No status filter: a paid session remains relevant long after expiry.
      const page = await deps.listSessions({ created, limit: 100, ...(cursor ? { starting_after: cursor } : {}) });
      for (const session of page.data) {
        if (session.metadata?.reservation_token !== token) continue;
        if (session.status === "open" || session.status === "complete") throw new CheckoutReservationError(409);
        if (session.status !== "expired") throw new CheckoutReservationError(503);
      }
      if (!page.has_more) break;
      cursor = page.data.at(-1)?.id;
      if (!cursor || cursors.has(cursor)) throw new CheckoutReservationError(503);
      cursors.add(cursor);
    } while (true);
  }
}

export async function reserveCheckoutProducts<Row extends ReservationProduct>(
  ids: string[], token: string, deps: ReservationServices<Row>, lookupTimeoutMs = 10_000,
): Promise<{ rows: Row[]; expiresAt: string }> {
  let claiming = false;
  try {
    const rows = await deps.readProducts(ids);
    if (!ids.length || rows.length !== ids.length || new Set(rows.map((row) => row.id)).size !== ids.length || rows.some((row) => !ids.includes(row.id))) {
      throw new CheckoutReservationError(409);
    }
    for (const row of rows) {
      if (row.reserved_until && !Number.isFinite(Date.parse(row.reserved_until))) throw new CheckoutReservationError(503);
      if (row.stock <= 0 || (row.reserved_until && Date.parse(row.reserved_until) >= deps.now())) throw new CheckoutReservationError(409);
    }
    // Only read-only work is raced with the timeout. A late result cannot claim stock.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        checkOldSessions(rows, deps),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new CheckoutReservationError(503)), lookupTimeoutMs); }),
      ]);
    } finally {
      clearTimeout(timer);
    }
    const expiresAt = new Date(deps.now() + HOLD_MS).toISOString();
    const claimed: Row[] = [];
    for (const row of rows) {
      claiming = true;
      const result = await deps.claimProduct(row, token, expiresAt);
      if (!result) throw new CheckoutReservationError(409);
      claimed.push(result);
    }
    return { rows: claimed, expiresAt };
  } catch (error) {
    // No Stripe creation has started. Release only this attempt, including uncertain DB writes.
    if (claiming) {
      try { await deps.releaseReservation(token); }
      catch { throw new CheckoutReservationError(503); }
    }
    throw error instanceof CheckoutReservationError ? error : new CheckoutReservationError(503);
  }
}

export type CreationState = "not_started" | "started" | "succeeded";

export async function releaseAfterCheckoutFailure(
  error: unknown, state: CreationState, release: () => Promise<void>,
): Promise<boolean> {
  const stripeError = error as { type?: string; statusCode?: number; code?: string } | null;
  // Only recognised refusals before creation are safe. 409/idempotency, network,
  // rate-limit and server errors remain uncertain (including after SDK retries).
  const definiteRefusal = state === "started"
    && ["StripeInvalidRequestError", "StripeAuthenticationError", "StripePermissionError"].includes(stripeError?.type ?? "")
    && [400, 401, 403, 404].includes(stripeError?.statusCode ?? 0)
    && stripeError?.code !== "idempotency_key_in_use";
  if (state !== "not_started" && !definiteRefusal) return false;
  await release();
  return true;
}
