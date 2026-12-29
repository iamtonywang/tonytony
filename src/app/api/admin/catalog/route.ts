import { getMemberSession } from "@/lib/memberSession";
import { getAdminSession } from "@/app/admin/_server/getAdminSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { liveCardsEnabled } from "@/lib/checkoutAccess";
import { imagePattern, skuPattern, productLabels, policyFields, matchesLabel } from "@/lib/catalogFields";

const reply = (state: string, status = 200, value?: unknown) =>
  Response.json({ state, value }, {status, headers: {"Cache-Control":"private, no-store"}});
export async function POST(req: Request) {
  const url = new URL(req.url);
  if (req.headers.get("origin") !== url.origin || req.headers.get("sec-fetch-site") === "cross-site") return reply("denied",403);
  const member = await getMemberSession();
  if (!member.authenticated || !(await getAdminSession()).isAdmin) return reply("denied",403);
  const raw = await req.text().catch(() => "");
  if (!raw || raw.length > 64000) return reply("invalid",400);
  let body;
  try { body = JSON.parse(raw); } catch { return reply("invalid",400); }
  const {op, sku, arg = {}, memo = "", expected = ""} = body ?? {};
  if (!["read","save","price","in","out","start","stop"].includes(op)
    || typeof sku !== "string" || (op === "list" ? sku !== "" : !skuPattern.test(sku))
    || typeof expected !== "string" || typeof memo !== "string" || !arg || typeof arg !== "object" || Array.isArray(arg)
    || (op === "save" && Object.keys(arg).some(k=>!policyFields.includes(k)))) return reply("invalid",400);
  const pg_ready = liveCardsEnabled(url.host) && process.env.TOSS_REFUNDS_ENABLED === "true" &&
    process.env.TOSS_VERIFIED_MID === process.env.TOSS_MID && url.protocol === "https:";
  try {
    const db = getSupabaseAdminClient();
    const actor = String(member.userId);
    if (op === "start") {
      if (!pg_ready) return reply("payment",409);
      const {data: current,error} = await db.rpc("manage_catalog_v1",{actor,sku,op:"read",arg:{},expected,memo,pg_ready});
      if (error || !current?.editor || current.token !== expected) return reply("conflict",409);
      if (!matchesLabel(sku,current.data)) return reply("conflict",409);
      const path = current.data?.image;
      if (typeof path !== "string" || !imagePattern.test(path)) return reply("image",409);
      const response = await fetch("https://www.iamtonywang.com"+path,{method:"HEAD",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
      if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) return reply("image",409);
    }
    const payload=op==="save"?{...arg,...productLabels[sku]}:arg;
    const {data,error} = await db.rpc("manage_catalog_v1",{actor,sku,op,expected,arg:payload,memo:memo.trim(),pg_ready});
    if (!error && data) {
      if (data.state === "ok" || data.state === "saved") return reply(data.state,200,data);
      if (data.state === "denied") return reply("denied",403);
      if (data.state === "invalid") return reply("invalid",400);
      if (data.state === "conflict") return reply("conflict",409);
    }
  } catch { /* A lost response can follow a successful commit. */ }
  return reply("unknown",503);
}
