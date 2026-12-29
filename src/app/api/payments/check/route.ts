import { cronOrigin } from "@/lib/cronOrigin";
import { timingSafeEqual } from "node:crypto";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;
type Job = { ticket:string; orderId:string; paymentKey:string|null; amount:number };
const reply = (status:number, checked = 0) => Response.json({checked}, {status, headers:{"Cache-Control":"no-store"}});

// Observe the gateway independently of checkout. Never approve, cancel or release stock here.
async function observe(job:Job, secret:string, merchant:string) {
  const res = await fetch("https://api.tosspayments.com/v1/payments/orders/"+encodeURIComponent(job.orderId), {
    headers:{ Authorization:"Basic "+Buffer.from(secret+":").toString("base64") },
    signal:AbortSignal.timeout(4000), redirect:"error", cache:"no-store",
  });
  if (!res.ok) return "UNKNOWN";
  const p = await res.json();
  if (!p || p.orderId!==job.orderId || p.mId!==merchant || !p.paymentKey ||
      (job.paymentKey && p.paymentKey!==job.paymentKey) || p.currency!=="KRW" ||
      p.totalAmount!==job.amount || p.type!=="NORMAL" ||
      !["DONE","CANCELED","PARTIAL_CANCELED","EXPIRED","ABORTED"].includes(p.status) ||
      (p.status==="DONE" && (p.balanceAmount!==job.amount || p.cancels?.length)) ||
      (p.status==="CANCELED" && p.balanceAmount!==0)) return "INVALID";
  return p.status as string;
}

export async function GET(req:Request) {
  const {CRON_SECRET:token,TOSS_MID:merchant,TOSS_SECRET_KEY:secret} = process.env;
  if (process.env.VERCEL_ENV!=="production" || process.env.TOSS_LIVE_ENABLED!=="true" ||
      !cronOrigin(req) ||
      !token || token.trim().length<32 || !merchant?.trim() || !secret?.startsWith("live_sk_")) return reply(503);
  const actual=Buffer.from(req.headers.get("authorization")??""), expected=Buffer.from("Bearer "+token);
  if (actual.length!==expected.length || !timingSafeEqual(actual,expected)) return reply(401);
  const deadline=Date.now()+40000;
  let checked=0;
  try {
    const db=getSupabaseAdminClient();
    while (Date.now()<deadline && checked<400) {
      const {data,error}=await db.rpc("check_pg_v1",{p_ticket:null,p_result:null});
      if (error || !Array.isArray(data) || data.length>8) return reply(503,checked);
      await Promise.all(data.map(async (job:Job)=>{
        const result=await observe(job,secret,merchant).catch(()=>"UNKNOWN");
        const saved=await db.rpc("check_pg_v1",{p_ticket:job.ticket,p_result:result});
        if(saved.error || saved.data!==true) throw Error();
        checked++;
      }));
      if(data.length<8) return reply(200,checked);
    }
    console.warn("PG 확인 한도 도달. 잔여 거래 확인 필요",checked);
    return reply(503,checked);
  } catch { return reply(503,checked); }
}
