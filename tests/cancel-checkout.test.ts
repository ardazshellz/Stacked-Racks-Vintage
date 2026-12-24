import test from "node:test";
import assert from "node:assert/strict";
import { createCancelCheckoutHandler } from "../lib/server/cancel-checkout.ts";
import { checkoutReturnPath } from "../lib/checkout-session.ts";

const id = "cs_test_0123456789abcdefghijklmnop";
const token = "00000000-0000-4000-8000-000000000001";
type Dependencies = Parameters<typeof createCancelCheckoutHandler>[0];
function setup(status: "open" | "expired" | "complete" = "open", overrides: Partial<Dependencies> = {}) {
  const calls: string[] = [];
  const session = { id, status, metadata: { reservation_token: token } };
  const deps: Dependencies = {
    sameOrigin: () => true,
    withinRateLimit: async () => true,
    retrieveSession: async () => { calls.push("retrieve"); return session; },
    expireSession: async () => { calls.push("expire"); return { ...session, status: "expired" }; },
    releaseReservation: async (ownToken) => { calls.push(`release:${ownToken}`); },
    ...overrides,
  };
  return { handler: createCancelCheckoutHandler(deps), calls, session };
}
function request(body: unknown = { sessionId: id }) {
  return new Request("https://shop.test/api/cancel-checkout", { method: "POST", body: JSON.stringify(body) });
}

test("open checkout expires before releasing only Stripe's metadata token", async () => {
  const { handler, calls } = setup();
  const response = await handler(request({ sessionId: id, reservation_token: "untrusted-browser-token" }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "expired", released: true });
  assert.deepEqual(calls, ["retrieve", "expire", `release:${token}`]);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("complete checkout cannot expire or release stock", async () => {
  const { handler, calls } = setup("complete");
  const response = await handler(request());
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { status: "complete", released: false });
  assert.deepEqual(calls, ["retrieve"]);
});

test("expired checkout can repeat the webhook's token-scoped release", async () => {
  const reservations = new Set([token, "another-buyers-token"]);
  const { handler, calls } = setup("expired", { releaseReservation: async (ownToken) => { reservations.delete(ownToken); } });
  // Simulate the webhook winning the first release.
  reservations.delete(token);
  for (let retry = 0; retry < 2; retry++) assert.equal((await handler(request())).status, 200);
  assert.deepEqual([...reservations], ["another-buyers-token"]);
  assert.deepEqual(calls, ["retrieve", "retrieve"]);
});

test("Stripe retrieval errors never release stock", async () => {
  const { handler, calls } = setup("open", { retrieveSession: async () => { throw new Error("Stripe unavailable"); } });
  assert.equal((await handler(request())).status, 503);
  assert.deepEqual(calls, []);
});

test("Stripe expiry errors never release stock, even if rechecking finds expired", async () => {
  for (const latestStatus of ["open", "expired"] as const) {
    let retrievals = 0;
    const { handler, calls } = setup("open", {
      retrieveSession: async () => ({ id, status: ++retrievals === 1 ? "open" : latestStatus, metadata: { reservation_token: token } }),
      expireSession: async () => { throw new Error("Stripe error"); },
    });
    assert.equal((await handler(request())).status, 503);
    assert.deepEqual(calls, []);
  }
});

test("payment completing between retrieve and expire cannot release stock", async () => {
  let retrievals = 0;
  const { handler, calls } = setup("open", {
    retrieveSession: async () => ({ id, status: ++retrievals === 1 ? "open" : "complete", metadata: { reservation_token: token } }),
    expireSession: async () => { throw new Error("Session is now complete"); },
  });
  const response = await handler(request());
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { status: "complete", released: false });
  assert.deepEqual(calls, []);
});

test("expiry must affirmatively return expired before release", async () => {
  const { handler, calls, session } = setup("open", { expireSession: async () => session });
  assert.equal((await handler(request())).status, 503);
  assert.deepEqual(calls, ["retrieve"]);
});

test("bad ids and malformed bodies never call Stripe or the database", async () => {
  const { handler, calls } = setup();
  for (const bad of [undefined, null, 17, "", "pi_test_12345678901234567890", "cs_test_short", `${id}/extra`, `${id}?x`, `cs_live_${"a".repeat(201)}`]) {
    assert.equal((await handler(request({ sessionId: bad }))).status, 400);
  }
  assert.equal((await handler(new Request("https://shop.test/api/cancel-checkout", { method: "POST", body: "{" }))).status, 400);
  assert.deepEqual(calls, []);
});

test("cross-origin requests and rate limits stop before Stripe", async () => {
  for (const [overrides, status] of [[{ sameOrigin: () => false }, 403], [{ withinRateLimit: async () => false }, 429]] as const) {
    const { handler, calls } = setup("open", overrides);
    assert.equal((await handler(request())).status, status);
    assert.deepEqual(calls, []);
  }
});

test("missing metadata or failed database release never claims success", async () => {
  const missing = setup("expired", { retrieveSession: async () => ({ id, status: "expired", metadata: null }) });
  assert.equal((await missing.handler(request())).status, 503);
  assert.deepEqual(missing.calls, []);
  const failure = setup("expired", { releaseReservation: async () => { throw new Error("Database unavailable"); } });
  const response = await failure.handler(request());
  assert.equal(response.status, 503);
  assert.equal((await response.json()).released, false);
});

test("cancel URLs keep single-item or basket checkout context", () => {
  assert.equal(checkoutReturnPath("a-product", false), "/checkout?item=a-product&order=cancelled");
  assert.equal(checkoutReturnPath("a-product", true), "/checkout?cart=true&order=cancelled");
});

test("only Stripe's definite not-found resets a stored session", async () => {
  const fail = (code: string) => async () => { throw Object.assign(new Error("Stripe"), { code }); };
  const missing = setup("open", { retrieveSession: fail("resource_missing") });
  const response = await missing.handler(request());
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { status: "missing", released: false });
  assert.deepEqual(missing.calls, []);
  assert.equal((await setup("open", { retrieveSession: fail("api_connection_error") }).handler(request())).status, 503);
});
