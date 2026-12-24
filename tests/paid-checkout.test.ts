import test from "node:test";
import assert from "node:assert/strict";
import { processPaidCheckout, processExpiredCheckout, STOCK_CONFLICT_MESSAGE, type PaidCheckoutServices } from "../lib/server/paid-checkout.ts";

type Order = { id: string; notes: string };
function setup(count = 1) {
  const state = { stock: count, order: null as Order | null, inserts: 0, audit: 0, email: 0, errors: 0, completions: 0 };
  const calls: string[] = [];
  const deps: PaidCheckoutServices<Order> = {
    completeStock: async () => {
      calls.push("stock"); state.completions++;
      const completed = state.stock;
      state.stock = 0;
      return completed;
    },
    findOrder: async () => { calls.push("find"); return state.order; },
    insertOrder: async (conflict) => {
      calls.push("insert");
      if (state.order) throw { code: "23505" };
      state.inserts++;
      state.order = { id: "SR-DUMMY0000001", notes: conflict ? STOCK_CONFLICT_MESSAGE : "" };
      return state.order;
    },
    recordConflict: async () => { calls.push("audit"); state.audit++; },
    sendConflictEmail: async () => { calls.push("email"); state.email++; },
    reportAlarmError: () => { state.errors++; },
  };
  return { state, calls, deps, run: (expected = count) => processPaidCheckout(expected, deps) };
}

test("paid twice: stock is completed before order lookup on every delivery, order inserted once", async () => {
  const f = setup();
  assert.equal((await f.run()).status, 200);
  assert.equal((await f.run()).status, 200);
  assert.deepEqual(f.calls, ["stock", "find", "insert", "stock", "find"]);
  assert.deepEqual(f.state, { stock: 0, order: { id: "SR-DUMMY0000001", notes: "" }, inserts: 1, audit: 0, email: 0, errors: 0, completions: 2 });
});

test("two paid deliveries race insert: loser fetches winner and both succeed", async () => {
  const f = setup();
  const results = await Promise.all([f.run(), f.run()]);
  assert.ok(results.every((result) => result.status === 200));
  assert.equal(results.filter((result) => result.status === 200 && result.inserted).length, 1);
  assert.equal(f.state.inserts, 1);
  assert.equal(f.state.completions, 2);
  assert.equal(f.calls.filter((call) => call === "insert").length, 2);
  assert.equal(f.calls.filter((call) => call === "find").length, 3);
  assert.equal(f.state.audit, 0);
});

test("stock error returns 500 before any order work, then retry completes", async () => {
  const f = setup();
  const complete = f.deps.completeStock;
  f.deps.completeStock = async () => { throw new Error("stock RPC failed"); };
  assert.equal((await f.run()).status, 500);
  assert.equal(f.state.inserts, 0);
  assert.deepEqual(f.calls, []);
  f.deps.completeStock = complete;
  assert.equal((await f.run()).status, 200);
  assert.equal(f.state.stock, 0);
  assert.equal(f.state.inserts, 1);
});

test("saved order with unfinished stock is repaired on retry", async () => {
  const f = setup();
  f.state.order = { id: "SR-DUMMY0000001", notes: "existing note" };
  assert.equal((await f.run()).status, 200);
  assert.equal(f.state.stock, 0);
  assert.equal(f.state.inserts, 0);
  assert.equal(f.state.audit, 0);
  assert.equal(f.state.order.notes, "existing note");
  assert.deepEqual(f.calls, ["stock", "find"]);
});

test("saved order still returns 500 when stock fails", async () => {
  const f = setup();
  f.state.order = { id: "SR-DUMMY0000001", notes: "" };
  f.deps.completeStock = async () => { throw new Error("DB down"); };
  assert.equal((await f.run()).status, 500);
  assert.deepEqual(f.calls, []);
});

test("short completion raises one conflict audit and one email; repeated delivery raises none", async () => {
  const f = setup(0);
  assert.equal((await f.run(1)).status, 200);
  assert.equal((await f.run(1)).status, 200);
  assert.equal(f.state.audit, 1);
  assert.equal(f.state.email, 1);
  assert.equal(f.state.order?.notes, STOCK_CONFLICT_MESSAGE);
  assert.equal(f.state.completions, 2);
});

test("concurrent conflict deliveries raise exactly one alarm", async () => {
  const f = setup(0);
  const results = await Promise.all([f.run(2), f.run(2)]);
  assert.ok(results.every((result) => result.status === 200));
  assert.equal(f.state.inserts, 1);
  assert.equal(f.state.audit, 1);
  assert.equal(f.state.email, 1);
  await f.run(2);
  assert.equal(f.state.audit, 1);
  assert.equal(f.state.email, 1);
});

test("a concurrent zero-count delivery winning insertion conservatively raises an alarm", async () => {
  const f = setup();
  let resume!: () => void;
  const pause = new Promise<void>((resolve) => { resume = resolve; });
  const complete = f.deps.completeStock;
  let first = true;
  f.deps.completeStock = async () => {
    const completed = await complete();
    if (first) { first = false; await pause; }
    return completed;
  };
  const slow = f.run();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal((await f.run()).status, 200);
  resume();
  assert.equal((await slow).status, 200);
  assert.equal(f.state.audit, 1);
  assert.equal(f.state.email, 1);
});

test("email and audit failures cannot lose a paid order or suppress the other alarm attempt", async () => {
  for (const failing of ["email", "audit"] as const) {
    const f = setup(0);
    if (failing === "email") f.deps.sendConflictEmail = async () => { throw new Error("SMTP down"); };
    else f.deps.recordConflict = async () => { throw new Error("audit DB down"); };
    assert.equal((await f.run(1)).status, 200);
    assert.equal(f.state.inserts, 1);
    assert.equal(f.state.errors, 1);
    assert.equal(f.state.order?.notes, STOCK_CONFLICT_MESSAGE);
    assert.equal(f.state[failing === "email" ? "audit" : "email"], 1);
    await f.run(1);
    assert.equal(f.state.errors, 1);
  }
});

test("stock completed then insert failure: retry preserves paid order and raises conservative alarm", async () => {
  const f = setup();
  const insert = f.deps.insertOrder;
  f.deps.insertOrder = async () => { throw new Error("DB insert failed"); };
  assert.equal((await f.run()).status, 500);
  assert.equal(f.state.stock, 0);
  assert.equal(f.state.order, null);
  f.deps.insertOrder = insert;
  assert.equal((await f.run()).status, 200);
  assert.equal(f.state.audit, 1);
  assert.equal(f.state.email, 1);
});

test("unrelated unique conflict without this session's order returns 500", async () => {
  const f = setup();
  f.deps.insertOrder = async () => { throw { code: "23505" }; };
  assert.equal((await f.run()).status, 500);
  assert.equal(f.state.order, null);
  assert.equal(f.state.audit, 0);
});

test("order lookup error and invalid stock counts cannot insert orders", async () => {
  for (const count of [-1, 0.5, NaN]) {
    const f = setup();
    f.deps.completeStock = async () => count;
    assert.equal((await f.run()).status, 500);
    assert.equal(f.state.inserts, 0);
  }
  const f = setup();
  f.deps.findOrder = async () => { throw new Error("lookup failed"); };
  assert.equal((await f.run()).status, 500);
  assert.equal(f.state.inserts, 0);
});

test("multi-item paid basket compares completed count to every bought item", async () => {
  const full = setup(3);
  assert.equal((await full.run(3)).status, 200);
  assert.equal(full.state.audit, 0);
  const partial = setup(2);
  assert.equal((await partial.run(3)).status, 200);
  assert.equal(partial.state.audit, 1);
  assert.equal(partial.state.email, 1);
});

test("no-token legacy stock path runs on every delivery without count alarms", async () => {
  const f = setup();
  f.deps.completeStock = async () => { f.state.stock = 0; f.state.completions++; return null; };
  await f.run();
  await f.run();
  assert.equal(f.state.completions, 2);
  assert.equal(f.state.stock, 0);
  assert.equal(f.state.inserts, 1);
  assert.equal(f.state.audit, 0);
});

test("expired release error returns 500 with no audit/email; retry releases before notification", async () => {
  const calls: string[] = [];
  const token = "00000000-0000-4000-8000-000000000001";
  let fail = true;
  const deps = {
    releaseReservation: async (value: string) => { assert.equal(value, token); calls.push("release"); if (fail) throw new Error("RPC failed"); },
    notifyAbandoned: async () => { calls.push("audit", "email"); },
  };
  assert.equal((await processExpiredCheckout(token, deps)).status, 500);
  assert.deepEqual(calls, ["release"]);
  fail = false;
  assert.deepEqual(await processExpiredCheckout(token, deps), { status: 200, reservationReleased: true });
  assert.deepEqual(calls, ["release", "release", "audit", "email"]);
});

test("legacy expired checkout has no release and keeps abandonment handling", async () => {
  const calls: string[] = [];
  const result = await processExpiredCheckout(undefined, {
    releaseReservation: async () => { calls.push("release"); },
    notifyAbandoned: async () => { calls.push("notify"); },
  });
  assert.deepEqual(result, { status: 200, reservationReleased: false });
  assert.deepEqual(calls, ["notify"]);
});
