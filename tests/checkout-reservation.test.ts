import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import {
  reserveCheckoutProducts, claimCheckoutProduct, releaseAfterCheckoutFailure, CheckoutReservationError, HOLD_MS,
  type ReservationProduct, type ReservationServices, type SessionPage, type SessionQuery,
} from "../lib/server/checkout-reservation.ts";

const item1 = "00000000-0000-4000-8000-000000000001";
const item2 = "00000000-0000-4000-8000-000000000002";
const oldToken = "00000000-0000-4000-8000-000000000003";
const newToken = "00000000-0000-4000-8000-000000000004";
const otherToken = "00000000-0000-4000-8000-000000000005";
const started = Date.parse("2026-12-24T12:00:00Z");
const deadline = new Date(started + HOLD_MS).toISOString();
const held = (id = item1): ReservationProduct => ({ id, stock: 1, reservation_token: oldToken, reserved_until: deadline });
const free = (id = item1): ReservationProduct => ({ id, stock: 1, reservation_token: null, reserved_until: null });
const page = (status?: "complete" | "open" | "expired" | null): SessionPage => ({
  data: status === undefined ? [] : [{ id: "cs_test_dummy_session_000001", status, metadata: { reservation_token: oldToken } }], has_more: false,
});

function setup(rows = [held()], now = started + 34 * 60_000) {
  const products = new Map(rows.map((row) => [row.id, { ...row }]));
  const calls: string[] = [];
  const queries: SessionQuery[] = [];
  const deps: ReservationServices<ReservationProduct> = {
    now: () => now,
    readProducts: async (ids) => ids.flatMap((id) => products.has(id) ? [{ ...products.get(id)! }] : []),
    listSessions: async (query) => { calls.push("list"); queries.push(query); return page("expired"); },
    claimProduct: async (observed, token, expiresAt) => {
      calls.push(`claim:${observed.id}`);
      const current = products.get(observed.id)!;
      if (current.stock <= 0 || current.reservation_token !== observed.reservation_token || current.reserved_until !== observed.reserved_until) return null;
      Object.assign(current, { reservation_token: token, reserved_until: expiresAt });
      return { ...current };
    },
    releaseReservation: async (token) => {
      calls.push(`release:${token}`);
      for (const row of products.values()) if (row.reservation_token === token && row.stock > 0) Object.assign(row, { reservation_token: null, reserved_until: null });
    },
  };
  const reserve = (ids = rows.map((row) => row.id), token = newToken, timeout?: number) => reserveCheckoutProducts(ids, token, deps, timeout);
  return { products, calls, queries, deps, reserve };
}

async function rejectsStatus(promise: Promise<unknown>, status: number) {
  await assert.rejects(promise, (error) => error instanceof CheckoutReservationError && error.status === status);
}

for (const minutes of [34, 25 * 60]) {
  test(`A pays at minute 29, delayed webhook: B is refused at minute ${minutes}`, async () => {
    const f = setup([held()], started + minutes * 60_000);
    // Stock has not yet been changed by A's webhook; Stripe already has payment.
    f.deps.listSessions = async (query) => { f.queries.push(query); return page("complete"); };
    await rejectsStatus(f.reserve(), 409);
    assert.deepEqual(f.products.get(item1), held());
    assert.deepEqual(f.calls, []);
    assert.deepEqual(f.queries[0], { created: { gte: Date.parse(deadline) / 1000 - 86_400 - 300, lte: Date.parse(deadline) / 1000 + 300 }, limit: 100 });
  });
}

test("a paid session is found even when our clock ran six minutes fast", async () => {
  for (const minutes of [37, 25 * 60]) {
    const f = setup([held()], started + minutes * 60_000);
    const realCreated = started / 1000 - 6 * 60;
    f.deps.listSessions = async ({ created }) => realCreated >= created.gte && realCreated <= created.lte ? page("complete") : page();
    await rejectsStatus(f.reserve(), 409);
  }
});

test("slow stock claims still leave Stripe's 30 minute minimum", async () => {
  const f = setup([free(item1), free(item2)]);
  let now = started;
  const claim = f.deps.claimProduct;
  f.deps.now = () => now;
  f.deps.claimProduct = async (...args) => { now += 20_000; return claim(...args); };
  const { expiresAt } = await f.reserve();
  assert.ok(Date.parse(expiresAt) - now >= 30 * 60_000 + 60_000);
});

test("open old session is refused even after its recorded hold lapsed", async () => {
  const f = setup();
  f.deps.listSessions = async () => page("open");
  await rejectsStatus(f.reserve(), 409);
  assert.deepEqual(f.products.get(item1), held());
});

for (const status of ["expired", undefined] as const) {
  test(`${status ?? "never-created"} old session allows B a fresh hold`, async () => {
    const f = setup();
    f.deps.listSessions = async () => page(status);
    const result = await f.reserve();
    assert.equal(result.rows[0].reservation_token, newToken);
    assert.equal(Date.parse(result.expiresAt) - f.deps.now(), HOLD_MS);
  });
}

test("pagination matches a paid token on a later page, without filtering status", async () => {
  const f = setup();
  f.deps.listSessions = async (query) => {
    f.queries.push(query);
    return query.starting_after ? page("complete") : {
      data: [{ id: "cs_test_dummy_unrelated_00001", status: "expired", metadata: { reservation_token: otherToken } }], has_more: true,
    };
  };
  await rejectsStatus(f.reserve(), 409);
  assert.equal(f.queries.length, 2);
  assert.equal(f.queries[1].starting_after, "cs_test_dummy_unrelated_00001");
  assert.ok(f.queries.every((query) => !("status" in query)));
  assert.deepEqual(f.calls, []);
});

test("an expired match does not skip later pages or another paid match", async () => {
  const f = setup();
  f.deps.listSessions = async (query) => query.starting_after ? page("complete") : { ...page("expired"), has_more: true };
  await rejectsStatus(f.reserve(), 409);
  assert.deepEqual(f.products.get(item1), held());
});

test("no match is allowed only after all pages", async () => {
  const f = setup();
  f.deps.listSessions = async (query) => {
    f.queries.push(query);
    return query.starting_after ? page() : {
      data: [{ id: "cs_test_dummy_unrelated_00001", status: "complete", metadata: { reservation_token: otherToken } }], has_more: true,
    };
  };
  await f.reserve();
  assert.equal(f.queries.length, 2);
  assert.equal(f.products.get(item1)?.reservation_token, newToken);
});

test("Stripe down returns 503 without reserving any item", async () => {
  const f = setup([free(item1), held(item2)]);
  f.deps.listSessions = async () => { throw new Error("Stripe down"); };
  await rejectsStatus(f.reserve(), 503);
  assert.deepEqual(f.calls, []);
  assert.deepEqual([...f.products.values()], [free(item1), held(item2)]);
});

test("Stripe timeout and even a later success cannot reserve stock", async () => {
  const f = setup();
  let finish!: (page: SessionPage) => void;
  f.deps.listSessions = () => new Promise((resolve) => { finish = resolve; });
  await rejectsStatus(f.reserve([item1], newToken, 5), 503);
  finish(page());
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.products.get(item1), held());
});

test("unknown session status and broken pagination fail closed", async () => {
  for (const result of [page(null), { data: [], has_more: true }, { ...page("expired"), has_more: true }]) {
    const f = setup();
    f.deps.listSessions = async () => result;
    await rejectsStatus(f.reserve(), 503);
    assert.deepEqual(f.products.get(item1), held());
  }
});

test("active, sold, missing or inconsistent products never reach Stripe or claims", async () => {
  for (const rows of [[held()], [{ ...held(), stock: 0 }], [], [{ ...held(), reserved_until: "invalid" }], [{ ...held(), reserved_until: null }]]) {
    const f = setup(rows, started + 29 * 60_000);
    await assert.rejects(f.reserve([item1]));
    assert.deepEqual(f.calls, []);
  }
});

test("another token appearing after Stripe check cannot be replaced", async () => {
  const f = setup();
  f.deps.listSessions = async () => {
    // Even if the competing hold itself has expired, the exact token must match.
    f.products.get(item1)!.reservation_token = otherToken;
    return page("expired");
  };
  await rejectsStatus(f.reserve(), 409);
  assert.equal(f.products.get(item1)?.reservation_token, otherToken);
});

test("changed expiry or a paid stock update between check and claim also blocks", async () => {
  for (const change of [{ reserved_until: new Date(started + 60 * 60_000).toISOString() }, { stock: 0 }]) {
    const f = setup();
    f.deps.listSessions = async () => { Object.assign(f.products.get(item1)!, change); return page("expired"); };
    await rejectsStatus(f.reserve(), 409);
    assert.notEqual(f.products.get(item1)?.reservation_token, newToken);
  }
});

test("two buyers racing an unheld product have exactly one winner", async () => {
  const f = setup([free()]);
  const results = await Promise.allSettled([f.reserve([item1], newToken), f.reserve([item1], otherToken)]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected").length, 1);
  assert.equal(f.products.get(item1)?.reservation_token, newToken);
});

test("multi-item basket checks a shared old token once and claims every item", async () => {
  const f = setup([held(item1), held(item2)]);
  const result = await f.reserve();
  assert.equal(result.rows.length, 2);
  assert.equal(f.calls.filter((call) => call === "list").length, 1);
  assert.ok([...f.products.values()].every((row) => row.reservation_token === newToken));
});

test("all old tokens are checked before any claim in a mixed basket", async () => {
  const f = setup([held(item1), { ...held(item2), reservation_token: otherToken }]);
  let reads = 0;
  f.deps.listSessions = async () => {
    if (++reads === 2) throw new Error("Stripe down on second token");
    return page("expired");
  };
  await rejectsStatus(f.reserve(), 503);
  assert.deepEqual(f.calls, []);
});

test("partial basket race releases only this attempt's claims", async () => {
  const f = setup([free(item1), free(item2)]);
  const claim = f.deps.claimProduct;
  f.deps.claimProduct = async (...args) => {
    if (args[0].id === item2) f.products.get(item2)!.reservation_token = otherToken;
    return claim(...args);
  };
  await rejectsStatus(f.reserve(), 409);
  assert.equal(f.products.get(item1)?.reservation_token, null);
  assert.equal(f.products.get(item2)?.reservation_token, otherToken);
});

test("uncertain database claim is cleaned up; cleanup failure returns 503", async () => {
  for (const cleanupFails of [false, true]) {
    const f = setup([free()]);
    const claim = f.deps.claimProduct;
    f.deps.claimProduct = async (...args) => { await claim(...args); throw new Error("DB response lost"); };
    if (cleanupFails) f.deps.releaseReservation = async () => { throw new Error("DB down"); };
    await rejectsStatus(f.reserve(), 503);
    assert.equal(f.products.get(item1)?.reservation_token, cleanupFails ? newToken : null);
  }
});

test("unknown Stripe create results keep the hold", async () => {
  for (const error of [new Error("timeout"), { type: "StripeConnectionError" }, { type: "StripeAPIError", statusCode: 500 }, { type: "StripeIdempotencyError", statusCode: 400 }, { type: "StripeRateLimitError", statusCode: 429 }]) {
    let releases = 0;
    assert.equal(await releaseAfterCheckoutFailure(error, "started", async () => { releases++; }), false);
    assert.equal(releases, 0);
  }
});

test("definite Stripe refusal and pre-creation failures free the hold", async () => {
  for (const [type, statusCode] of [["StripeInvalidRequestError", 400], ["StripeAuthenticationError", 401], ["StripePermissionError", 403]] as const) {
    let releases = 0;
    assert.equal(await releaseAfterCheckoutFailure({ type, statusCode }, "started", async () => { releases++; }), true);
    assert.equal(releases, 1);
  }
  let releases = 0;
  assert.equal(await releaseAfterCheckoutFailure(new Error("local validation"), "not_started", async () => { releases++; }), true);
  assert.equal(releases, 1);
  assert.equal(await releaseAfterCheckoutFailure({ type: "StripeInvalidRequestError", statusCode: 400 }, "succeeded", async () => { releases++; }), false);
  assert.equal(releases, 1);
});

test("definite-refusal release errors are surfaced", async () => {
  await assert.rejects(releaseAfterCheckoutFailure({ type: "StripeInvalidRequestError", statusCode: 400 }, "started", async () => { throw new Error("DB down"); }));
});

test("production claim adapter sends exact old token/deadline and positive-stock filters", async () => {
  for (const observed of [held(), free()]) {
    const requests: Request[] = [];
    const database = createClient("https://database.test", "dummy-key", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: async (input, init) => {
        requests.push(new Request(input, init));
        return Response.json([{ ...observed, reservation_token: newToken, reserved_until: deadline }]);
      } },
    });
    const result = await claimCheckoutProduct(database, observed, newToken, deadline);
    assert.equal(result?.reservation_token, newToken);
    assert.equal(requests.length, 1);
    const request = requests[0];
    assert.equal(request.method, "PATCH");
    const url = new URL(request.url);
    assert.equal(url.pathname, "/rest/v1/products");
    assert.equal(url.searchParams.get("id"), `eq.${item1}`);
    assert.equal(url.searchParams.get("stock"), "gt.0");
    assert.equal(url.searchParams.get("reservation_token"), observed.reservation_token ? `eq.${oldToken}` : "is.null");
    assert.equal(url.searchParams.get("reserved_until"), observed.reserved_until ? `eq.${deadline}` : "is.null");
    assert.equal(url.searchParams.get("select"), "*");
    const body = await request.json();
    assert.equal(body.reservation_token, newToken);
    assert.equal(body.reserved_until, deadline);
    assert.deepEqual(Object.keys(body).sort(), ["reservation_token", "reserved_until", "updated_at"]);
  }
});

test("production claim adapter distinguishes lost compare-and-set from database error", async () => {
  const database = (status: number, body: unknown) => createClient("https://database.test", "dummy-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async () => Response.json(body, { status }) },
  });
  assert.equal(await claimCheckoutProduct(database(200, []), held(), newToken, deadline), null);
  await assert.rejects(claimCheckoutProduct(database(400, { code: "dummy_error", message: "failed" }), held(), newToken, deadline));
});
