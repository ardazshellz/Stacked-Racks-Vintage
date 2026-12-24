import { validCheckoutSessionId } from "../checkout-session.ts";

type Session = {
  id: string;
  status: "open" | "complete" | "expired" | null;
  metadata: { reservation_token?: string } | null;
};

type Dependencies = {
  sameOrigin: (req: Request) => boolean;
  withinRateLimit: (req: Request) => Promise<boolean>;
  retrieveSession: (id: string) => Promise<Session>;
  expireSession: (id: string) => Promise<Session>;
  releaseReservation: (token: string) => Promise<void>;
};

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

const complete = () => json({ status: "complete", released: false }, 409);
const missing = () => json({ status: "missing", released: false }, 404);
const unavailable = () => json({ released: false, error: "We could not close the previous payment safely. Please retry before paying again." }, 503);

// The route and mocked tests run this same handler; only external services are injected.
export function createCancelCheckoutHandler(deps: Dependencies) {
  return async function POST(req: Request): Promise<Response> {
    if (!deps.sameOrigin(req)) return json({ released: false, error: "Invalid request" }, 403);
    let sessionId: unknown;
    try {
      const body = await req.json();
      sessionId = body?.sessionId;
    } catch {
      return json({ released: false, error: "Invalid request" }, 400);
    }
    if (!validCheckoutSessionId(sessionId)) return json({ released: false, error: "Invalid checkout session" }, 400);

    try {
      if (!(await deps.withinRateLimit(req))) return json({ released: false, error: "Please wait before retrying." }, 429);
      let session: Session;
      try {
        session = await deps.retrieveSession(sessionId);
      } catch (error) {
        // Only Stripe's definite "no such session" lets the browser forget the id. Outages do not.
        if ((error as { code?: string } | null)?.code === "resource_missing") return missing();
        throw error;
      }
      if (session.id !== sessionId) return unavailable();
      if (session.status === "complete") return complete();
      if (session.status === "open") {
        try {
          session = await deps.expireSession(sessionId);
        } catch {
          // Payment may have won the race. An expiry error NEVER authorizes release.
          const latest = await deps.retrieveSession(sessionId);
          return latest.id === sessionId && latest.status === "complete" ? complete() : unavailable();
        }
      }
      if (session.id !== sessionId) return unavailable();
      if (session.status === "complete") return complete();
      if (session.status !== "expired") return unavailable();

      const token = session.metadata?.reservation_token;
      if (!token || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return unavailable();
      // Same token-scoped, repeatable RPC as checkout.session.expired. Browser tokens are ignored.
      await deps.releaseReservation(token);
      return json({ status: "expired", released: true });
    } catch {
      return unavailable();
    }
  };
}
