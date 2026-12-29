import { cronOrigin } from "@/lib/cronOrigin";
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { reconcileFullRefund } from "@/lib/fulfillment";
import { matches, toss } from "@/lib/tossPayment";
import { retryWithdrawals } from "@/lib/withdrawCleanup";

type Job = {
  orderId: string; paymentKey: string; amount: number; member: string;
  refundActor: string | null; version: number | null;
};
type Target = Pick<Job, "orderId" | "paymentKey"> & { status?: unknown };
type Rpc = (name: string, params: Record<string, unknown>) => Promise<unknown>;
const reply = (status: number, summary?: object) => Response.json({ ok: status === 200, ...summary },
  { status, headers: { "Cache-Control": "private, no-store" } });

function validTarget(value: unknown): value is Target {
  if (!value || typeof value !== "object") return false;
  const t = value as Target;
  return typeof t.orderId === "string" && /^ORD-\d{13}-[A-Z0-9]{6}$/.test(t.orderId)
    && typeof t.paymentKey === "string" && /^[A-Za-z0-9_-]{1,200}$/.test(t.paymentKey);
}

function signed(headers: Headers, bytes: Buffer, key: string) {
  const time = headers.get("tosspayments-webhook-transmission-time");
  const signatures = headers.get("tosspayments-webhook-signature");
  if (!time || !signatures || !Number.isFinite(Date.parse(time)) ||
      Math.abs(Date.now() - Date.parse(time)) > 300000) return false;
  const digest = createHmac("sha256", key).update(bytes).update(":" + time).digest();
  return signatures.split(",").some(entry => {
    const part = entry.trim();
    if (!/^v1:[A-Za-z0-9+/]{43}=$/.test(part)) return false;
    return timingSafeEqual(Buffer.from(part.slice(3), "base64"), digest);
  });
}

async function recover(job: Job, merchant: string, secret: string, rpc: Rpc) {
  if (!validTarget(job) || !Number.isSafeInteger(job.amount) || job.amount <= 0 ||
      typeof job.member !== "string" || !/^[1-9]\d*$/.test(job.member)) return false;
  const { orderId, paymentKey, amount } = job;
  const params = { p_order: orderId, p_key: paymentKey, p_amount: amount };
  const refund = job.refundActor !== null;
  if (refund && process.env.TOSS_REFUNDS_ENABLED !== "true") return false;
  // Fetch once. The webhook is a wake-up signal, never evidence for a transition.
  const raw = await toss(secret, 5000)("lookup", { orderId, paymentKey, amount });
  if (refund) {
    if (typeof job.refundActor !== "string" || !/^[1-9]\d*$/.test(job.refundActor) ||
        job.version === null || !Number.isSafeInteger(job.version) || job.version < 1) return false;
    const evidence = await reconcileFullRefund({ state: "lookup", orderId, amount, paymentKey, version: job.version },
      merchant, async () => raw);
    if (!evidence) return false;
    return await rpc("direct_post_verified_v1", { ...params, p_at: evidence.at, p_ref: evidence.reference }) === "ok";
  }
  if (matches(raw, job, merchant)) {
    return await rpc("direct_post_verified_v1", { ...params, p_at: raw.approvedAt, p_ref: null }) === "paid";
  }
  const p = raw as Record<string, unknown> | null;
  if (!p || p.mId !== merchant || p.orderId !== orderId || p.paymentKey !== paymentKey ||
      p.currency !== "KRW" || p.totalAmount !== amount || p.type !== "NORMAL" ||
      (p.method !== "카드" && p.method !== "CARD") || p.approvedAt !== null ||
      (p.cancels != null && (!Array.isArray(p.cancels) || p.cancels.length)) ||
      (p.status !== "EXPIRED" && p.status !== "ABORTED")) return false;
  return await rpc("direct_payment_recovery_v1", { ...params, p_action: p.status }) === "closed";
}

export async function handleRecovery(req: Request, mode: "webhook" | "scan") {
  const env = process.env;
  const secret = env.TOSS_SECRET_KEY, merchant = env.TOSS_MID;
  if (env.VERCEL_ENV !== "production" ||
      (mode === "scan" ? !cronOrigin(req) : new URL(req.url).origin !== "https://www.iamtonywang.com")) return reply(503);
  const deadline = Date.now() + 42000;
  let cleaned = true;
  if (mode === "scan") {
    if (!env.CRON_SECRET || env.CRON_SECRET.trim().length < 32) return reply(503);
    const token = Buffer.from(req.headers.get("authorization") ?? "");
    const expected = Buffer.from("Bearer " + env.CRON_SECRET);
    if (token.length !== expected.length || !timingSafeEqual(token, expected)) return reply(401);
    cleaned = await retryWithdrawals(req.headers.get("user-agent") === "vercel-cron/1.0");
    if (env.TOSS_LIVE_ENABLED !== "true") return reply(cleaned ? 200 : 503, { cleaned });
  }
  if (env.TOSS_LIVE_ENABLED !== "true" || !secret?.startsWith("live_sk_") || !merchant?.trim()) return reply(503);
  let target: Target | undefined;
  if (mode === "webhook") {
    const key = env.TOSS_WEBHOOK_SECURITY_KEY;
    if (!key || !/^[a-fA-F0-9]{64}$/.test(key)) return reply(503);
    if (Number(req.headers.get("content-length")) > 131072) return reply(413);
    try {
      const bytes = Buffer.from(await req.arrayBuffer());
      if (bytes.length > 131072) return reply(413);
      if (!signed(req.headers, bytes, key)) return reply(401);
      const event = JSON.parse(bytes.toString("utf8"));
      if (event?.eventType !== "PAYMENT_STATUS_CHANGED") return reply(200);
      if (!validTarget(event.data)) return reply(400);
      target = event.data;
    } catch { return reply(400); }
  }
  try {
    const db = getSupabaseAdminClient();
    if (target && typeof target.status === "string" &&
        ["CANCELED", "PARTIAL_CANCELED", "DONE"].includes(target.status)) {
      const flag = await db.rpc("flag_payment_check_v1", {
        p_order: target.orderId, p_key: target.paymentKey, p_status: target.status,
      });
      if (flag.error) throw Error("check queue");
    }
    const rpc: Rpc = async (name, params) => {
      const result = await db.rpc(name, params);
      return result.error ? null : result.data?.state;
    };
    let recovered = 0, checked = 0, backlog = true;
    for (let page = 0; page < 20 && Date.now() < deadline; page++) {
      const { data, error } = await db.rpc("direct_payment_recovery_v1", {
        p_action: target ? "locate" : "scan", p_order: target?.orderId ?? null,
        p_key: target?.paymentKey ?? null, p_amount: null,
      });
      if (error || !Array.isArray(data) || data.length > (target ? 1 : 20)) throw Error("queue");
      if (target && data.length && (data[0].orderId !== target.orderId || data[0].paymentKey !== target.paymentKey))
        throw Error("mismatch");
      for (let i = 0; i < data.length; i += 4) {
        if (Date.now() >= deadline) break;
        const results = await Promise.all(data.slice(i, i + 4).map(job =>
          recover(job, merchant, secret, rpc).catch(() => false)));
        checked += results.length;
        recovered += results.filter(Boolean).length;
      }
      if (Date.now() >= deadline) break;
      if (target || data.length < 20) { backlog = false; break; }
    }
    const pending = checked - recovered;
    const summary = { checked, recovered, pending, backlog };
    if (pending || backlog) console.error("[payments] recovery needs attention", summary);
    return reply(pending || backlog || !cleaned ? 503 : 200, target ? undefined : summary);
  } catch {
    console.error("[payments] recovery queue unavailable");
    return reply(503);
  }
}
