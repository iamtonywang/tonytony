import "server-only";
import { createHmac } from "node:crypto";
import { getMemberSession } from "@/lib/memberSession";
import { liveCardsEnabled } from "@/lib/checkoutAccess";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Intent = { orderId: string; paymentKey: string; amount: number };
type Gateway = (action: "confirm" | "lookup", intent: Intent) => Promise<unknown>;
type Transition = (action: "claim" | "record", approvedAt?: string) => Promise<string>;

export function matches(result: unknown, expected: Intent, merchant: string): result is { approvedAt: string } {
  if (!result || typeof result !== "object") return false;
  const p = result as Record<string, unknown>;
  return p.mId === merchant && p.orderId === expected.orderId && p.paymentKey === expected.paymentKey
    && p.currency === "KRW" && p.totalAmount === expected.amount && p.balanceAmount === expected.amount
    && p.status === "DONE" && p.type === "NORMAL" && (p.method === "카드" || p.method === "CARD")
    && (p.cancels == null || (Array.isArray(p.cancels) && !p.cancels.length))
    && typeof p.approvedAt === "string" && Number.isFinite(Date.parse(p.approvedAt));
}

// A claim survives transport failure. An uncertain result is never a second authorization.
export async function settle(intent: Intent, merchant: string, transition: Transition, gateway: Gateway) {
  const state = await transition("claim");
  if (state === "paid" || state === "denied") return state;
  if (state !== "confirm" && state !== "lookup") return "unknown";
  let result: unknown;
  try {
    result = await gateway(state, intent);
  } catch {
    if (state !== "confirm") return "unknown";
    result = await gateway("lookup", intent);
  }
  if (!matches(result, intent, merchant)) return "unknown";
  return (await transition("record", result.approvedAt)) === "paid" ? "paid" : "unknown";
}

function configuration(req: Request) {
  const { TOSS_CLIENT_KEY: client, TOSS_SECRET_KEY: secret, TOSS_MID: merchant } = process.env;
  const origin = "https://www.iamtonywang.com";
  if (process.env.TOSS_LIVE_ENABLED !== "true" || process.env.VERCEL_ENV !== "production"
      || req.headers.get("origin") !== origin || new URL(req.url).origin !== origin ||
      !client?.startsWith("live_ck_") || !secret?.startsWith("live_sk_") || !merchant?.trim()) return null;
  return { client, secret, merchant };
}

export function toss(secret: string, timeout = 10000): Gateway {
  return async (action, intent) => {
    const confirm = action === "confirm";
    const path = confirm ? "confirm" : encodeURIComponent(intent.paymentKey);
    const response = await fetch("https://api.tosspayments.com/v1/payments/" + path, {
      method: confirm ? "POST" : "GET", redirect: "error", cache: "no-store",
      signal: AbortSignal.timeout(timeout),
      headers: {
        Authorization: "Basic " + Buffer.from(secret + ":").toString("base64"),
        ...(confirm ? { "Content-Type": "application/json", "Idempotency-Key": intent.orderId } : {}),
      },
      body: confirm ? JSON.stringify(intent) : undefined,
    });
    if (!response.ok) throw Error("provider_unconfirmed");
    return response.json();
  };
}

export async function handlePayment(req: Request, mode: "prepare" | "confirm") {
  const json = (value: object, status: number) => Response.json(value, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
  const uncertain = () => json({ ok: false, code: "verification_pending", message: "결제 결과를 확인하고 있습니다. 다시 결제하지 마세요." }, 503);
  const config = configuration(req);
  // Both endpoints can start a new payment. A claim can authorize even without
  // a prior prepare call. Existing payments are reconciled separately by lookup.
  if (!config || !liveCardsEnabled(new URL(req.url).host)) {
    if (config && mode === "confirm") return uncertain();
    return json({ ok: false, code: "payments_not_ready", message: "결제 서비스 준비 중입니다." }, 503);
  }
  const actor = await getMemberSession();
  if (!actor.authenticated) return json({ ok: false, message: "로그인이 필요합니다." }, 401);
  const body = await req.json().catch(() => null);
  const { orderId, paymentKey, amount } = body ?? {};
  const prepare = mode === "prepare";
  if (typeof orderId !== "string" || !/^ORD-\d{13}-[A-Z0-9]{6}$/.test(orderId)
    || (!prepare && (!Number.isSafeInteger(amount) || amount <= 0 || typeof paymentKey !== "string"
      || !/^[A-Za-z0-9_-]{1,200}$/.test(paymentKey)))) return json({ ok: false }, 400);
  try {
    const db = getSupabaseAdminClient();
    const transition = async (action: "prepare" | "claim" | "record", approvedAt?: string) => {
      const { data, error } = await db.rpc("direct_payment_v1", {
        p_member: String(actor.userId), p_order: orderId, p_action: action,
        p_approved_at: approvedAt ?? null, p_amount: prepare ? null : amount, p_key: prepare ? null : paymentKey,
      });
      if (error || !data) throw Error("unconfirmed");
      return data;
    };
    if (prepare) {
      const data = await transition("prepare");
      if (data.state !== "ready" || data.orderId !== orderId || data.currency !== "KRW" ||
          !Number.isSafeInteger(data.amount) || data.amount <= 0) return json({ ok: false }, 409);
      const customerKey = createHmac("sha256", config.secret).update("customer/" + actor.userId).digest("hex");
      return json({ ok: true, orderId, amount: data.amount, clientKey: config.client, customerKey }, 200);
    }
    const state = await settle({ orderId, paymentKey, amount }, config.merchant,
      async (action, approvedAt) => (await transition(action, approvedAt)).state, toss(config.secret));
    if (state === "paid") return json({ ok: true, orderId }, 200);
    if (state === "denied") return json({ ok: false, message: "주문 내역을 확인해 주세요." }, 409);
    return uncertain();
  } catch {
    return uncertain();
  }
}
