import "server-only";
import { randomUUID } from "node:crypto";
import { getMemberSession } from "@/lib/memberSession";
import { getAdminSession } from "@/app/admin/_server/getAdminSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Claim = { state: "preflight" | "cancel" | "lookup"; orderId: string; paymentKey: string; amount: number; version: number };
type Evidence = { at: string; reference: string; amount: number; paymentKey: string };
type Gateway = (operation: "lookup" | "cancel", claim: Claim) => Promise<unknown>;

function original(raw: unknown, claim: Claim, merchant: string) {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  if (p.mId !== merchant || p.paymentKey !== claim.paymentKey || p.orderId !== claim.orderId ||
      p.type !== "NORMAL" || !["카드", "CARD"].includes(String(p.method)) ||
      p.totalAmount !== claim.amount || p.currency !== "KRW") return null;
  return p;
}

// Never send a second cancellation after an uncertain outcome. Reconcile the original payment.
export async function reconcileFullRefund(claim: Claim, merchant: string, gateway: Gateway, reserve?: () => Promise<boolean>): Promise<Evidence | null> {
  let p = original(await gateway("lookup", claim), claim, merchant);
  if ((claim.state === "cancel" || claim.state === "preflight") && p?.status === "DONE" && p.balanceAmount === claim.amount &&
      (p.cancels == null || (Array.isArray(p.cancels) && !p.cancels.length))) {
    if (claim.state === "preflight" && !(await reserve?.())) return null;
    try { p = original(await gateway("cancel", claim), claim, merchant); }
    catch { p = original(await gateway("lookup", claim), claim, merchant); }
  }
  if (p?.status !== "CANCELED" || p.balanceAmount !== 0 || !Array.isArray(p.cancels) || p.cancels.length !== 1) return null;
  const c = p.cancels[0];
  if (c?.cancelStatus !== "DONE" || c.cancelAmount !== claim.amount ||
      typeof c.transactionKey !== "string" || !c.transactionKey.trim() ||
      typeof c.canceledAt !== "string" || !Number.isFinite(Date.parse(c.canceledAt))) return null;
  return { at: c.canceledAt, reference: c.transactionKey, paymentKey: claim.paymentKey, amount: claim.amount };
}

function refundConfig(req: Request) {
  const { TOSS_SECRET_KEY: secret, TOSS_MID: merchant } = process.env;
  const origin = "https://www.iamtonywang.com";
  if (process.env.VERCEL_ENV !== "production" || process.env.TOSS_REFUNDS_ENABLED !== "true" ||
      process.env.TOSS_LIVE_ENABLED !== "true" || !secret?.startsWith("live_sk_") || !merchant?.trim() ||
      req.headers.get("origin") !== origin || new URL(req.url).origin !== origin) return null;
  const gateway: Gateway = async (operation, claim) => {
    const cancel = operation === "cancel";
    const url = "https://api.tosspayments.com/v1/payments/" + encodeURIComponent(claim.paymentKey);
    const res = await fetch(url + (cancel ? "/cancel" : ""), {
      method: cancel ? "POST" : "GET", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: "Basic " + Buffer.from(secret + ":").toString("base64"),
        ...(cancel ? { "Content-Type": "application/json", "Idempotency-Key": "refund-" + claim.orderId } : {}),
      },
      body: cancel ? JSON.stringify({ cancelReason: "고객 전액 환불 요청 승인" }) : undefined,
    });
    if (!res.ok) throw Error("provider_unconfirmed");
    return res.json();
  };
  return { merchant, gateway };
}

const memberActions = ["view", "request", "return", "cancel"];
const adminActions = ["queue", "manage", "prepare", "ship", "deliver", "hold", "release", "approve", "reject",
  "accept_return", "collect", "receive", "inspect", "refund", "restock", "r_sendback", "r_sentback",
  "x_collect", "x_receive", "x_inspect", "x_ship", "x_deliver", "x_reject", "x_sendback", "x_sentback"];
const reply = (status: number, message: string, detail?: unknown) => Response.json(
  { ok: status === 200, message, detail }, { status, headers: { "Cache-Control": "private, no-store" } },
);
const pending = () => reply(503, "처리 결과 확인이 필요합니다. 내역을 먼저 조회해 주세요.");

export async function fulfill(req: Request, fixedAction?: string) {
  const origin = req.headers.get("origin");
  if (req.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(req.url).origin))
    return reply(403, "요청 출처를 확인해 주세요.");
  const body = await req.json().catch(() => null);
  const action = fixedAction ?? body?.action;
  const admin = adminActions.includes(action);
  // Route handlers cannot rely on React render memoization. Resolve one actor per request.
  const member = admin ? await getAdminSession() : await getMemberSession();
  if (!member.authenticated) return reply(401, "로그인이 필요합니다.");
  if (!admin && !memberActions.includes(action)) return reply(400, "지원하지 않는 처리입니다.");
  if (admin && (!("isAdmin" in member) || !member.isAdmin)) return reply(403, "업무 권한이 없습니다.");
  if (!("userId" in member) || !member.userId) return reply(403, "업무 권한이 없습니다.");
  if (action === "queue") {
    if (!Number.isSafeInteger(body.page) || body.page < 0 || body.page > 99999) return reply(400, "페이지 번호를 확인해 주세요.");
    try {
      const { data: result, error } = await getSupabaseAdminClient().rpc("direct_fulfillment_v1", {
        p_actor: String(member.userId), p_action: "queue", p_order: "", p_data: { page: body.page },
      });
      if (error) return pending();
      return result?.state === "ok" ? reply(200, "", result.items) : reply(403, "목록 조회 권한이 없습니다.");
    } catch { return pending(); }
  }
  if (!body || typeof body !== "object" || typeof body.orderNumber !== "string" ||
      !/^ORD-\d{13}-[0-9A-Z]{6}$/.test(body.orderNumber) ||
      Object.keys(body).some(k => !["orderNumber", "action", "key", "version", "reason", "carrier", "tracking"].includes(k))) {
    return reply(400, "주문번호와 요청 형식을 확인해 주세요.");
  }
  const reading = action === "view" || action === "manage";
  const data: Record<string, unknown> = {};
  if (!reading) {
    if (!Number.isSafeInteger(body.version) || body.version < 0 || typeof body.key !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.key))
      return reply(400, "최신 내역을 다시 조회해 주세요.");
    Object.assign(data, { key: body.key, version: body.version });
    if (action !== "refund") {
      if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.length > 500)
        return reply(400, "사유 또는 처리 근거를 입력해 주세요.");
      data.reason = body.reason.trim();
    }
    if (["ship","collect","x_ship","x_collect","x_sendback","r_sendback"].includes(action)) {
      if (typeof body.carrier !== "string" || !body.carrier.trim() || body.carrier.length > 60 ||
          typeof body.tracking !== "string" || !body.tracking.trim() || body.tracking.length > 100)
        return reply(400, "택배사와 운송장을 입력해 주세요.");
      data.carrier = body.carrier.trim();
      data.tracking = body.tracking.trim();
    }
  }
  const config = action === "refund" ? refundConfig(req) : null;
  if (action === "refund" && !config) return reply(503, "결제사 환불 연동 준비 중입니다.");
  try {
    const db = getSupabaseAdminClient();
    const call = async (op: string, payload: object) => {
      const { data: result, error } = await db.rpc("direct_fulfillment_v1", {
        p_actor: String(member.userId), p_order: body.orderNumber, p_action: op, p_data: payload,
      });
      if (error || !result) throw Error("unconfirmed");
      return result;
    };
    let result = await call(action, data);
    if (config && (result.state === "preflight" || result.state === "lookup")) {
      if (result.orderId !== body.orderNumber || !Number.isSafeInteger(result.amount) || result.amount <= 0 ||
          typeof result.paymentKey !== "string" || !/^[\w-]{1,200}$/.test(result.paymentKey)) return pending();
      const claim = result as Claim;
      let version = claim.version;
      let reserved = claim.state === "lookup";
      const evidence = await reconcileFullRefund(claim, config.merchant, config.gateway, async () => {
        const locked = await call("refund", { ...data, verifiedKey: claim.paymentKey, verifiedAmount: claim.amount });
        if (locked.state !== "cancel" || locked.version !== version + 1 || locked.orderId !== claim.orderId ||
            locked.paymentKey !== claim.paymentKey || locked.amount !== claim.amount) return false;
        version = locked.version;
        reserved = true;
        return true;
      });
      if (!reserved || !evidence) return pending();
      result = await call("record", { ...evidence, version, key: randomUUID() });
    }
    if (result.state === "denied") return reply(403, "접근 권한 또는 처리 조건을 확인해 주세요.");
    if (result.state !== "ok") return reply(409, "주문 상태가 변경되었습니다. 내역을 다시 조회해 주세요.");
    // "record" is only for the server after provider reconciliation.
    if (reading && Array.isArray(result.actions)) {
      result.actions = result.actions.filter((a:string) => a !== "record");
      if (!result.refundStatus && Array.isArray(result.events) &&
          result.events.some((event:{action:string}) => event.action === "reject")) {
        result.refundStatus = "rejected";
      }
    }
    return reply(200, reading ? "" : "처리 내역이 기록되었습니다.", reading ? result : undefined);
  } catch { return pending(); }
}
