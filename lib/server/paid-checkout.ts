export const STOCK_CONFLICT_MESSAGE = "Check this order: the item may already be sold";

export type PaidCheckoutServices<Order> = {
  // null means the legacy (no reservation token) stock path.
  completeStock: () => Promise<number | null>;
  findOrder: () => Promise<Order | null>;
  insertOrder: (stockConflict: boolean) => Promise<Order>;
  recordConflict: (order: Order, completed: number) => Promise<void>;
  sendConflictEmail: (order: Order) => Promise<void>;
  reportAlarmError: (error: unknown) => void;
};

export async function processPaidCheckout<Order>(expectedItems: number, deps: PaidCheckoutServices<Order>): Promise<
  { status: 200; order: Order; inserted: boolean } | { status: 500; error: string }
> {
  try {
    // Never put this behind order existence: a previous delivery may have saved
    // the order before stock completed. A failed completion must be retried.
    const completed = await deps.completeStock();
    if (completed !== null && (!Number.isInteger(completed) || completed < 0)) throw new Error("Invalid stock completion count");
    const existing = await deps.findOrder();
    if (existing) return { status: 200, order: existing, inserted: false };

    const conflict = completed !== null && completed < expectedItems;
    let order: Order;
    try {
      // The adapter also saves a conflict note with the order itself, so a crash
      // before the separate audit/email cannot erase the warning from the order.
      order = await deps.insertOrder(conflict);
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== "23505") throw error;
      // Only a winner for THIS session is acceptable; another unique/PK clash fails.
      const winner = await deps.findOrder();
      if (!winner) throw error;
      return { status: 200, order: winner, inserted: false };
    }

    // Exactly one insert winner may attempt the alarm. Retries/concurrent losers
    // still complete stock, but never raise another alarm.
    if (conflict) {
      try { await deps.recordConflict(order, completed!); }
      catch (error) { deps.reportAlarmError(error); }
      try { await deps.sendConflictEmail(order); }
      catch (error) { deps.reportAlarmError(error); }
    }
    return { status: 200, order, inserted: true };
  } catch {
    return { status: 500, error: "Could not complete stock or save order" };
  }
}

export async function processExpiredCheckout(token: string | undefined, deps: {
  releaseReservation: (token: string) => Promise<void>;
  notifyAbandoned: () => Promise<void>;
}): Promise<{ status: 200; reservationReleased: boolean } | { status: 500; error: string }> {
  try {
    if (token) await deps.releaseReservation(token);
    await deps.notifyAbandoned();
    return { status: 200, reservationReleased: Boolean(token) };
  } catch {
    return { status: 500, error: "Could not process expired checkout" };
  }
}
