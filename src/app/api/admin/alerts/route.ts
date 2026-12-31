import { getAdminSession } from "@/app/admin/_server/getAdminSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { subscriptionIssue, pushReady, emailReady, emailTestReady } from "@/lib/alertTransport";
import { smsReady } from "@/lib/alertSms";

const reply = (status:number, data: object = {ok:false}) =>
  Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const id = (x:unknown) => typeof x === "string" && /^[1-9]\d{0,18}$/.test(x);
const pushIssues=new Set(["install","unsupported","worker","worker_timeout","blocked","permission",
  "subscription","subscription_timeout","key_change","reset","session","invalid","save","verify","missing"]);
export async function POST(req: Request) {
  const origin = new URL(req.url).origin;
  if (req.headers.get("origin") !== origin || req.headers.get("sec-fetch-site")==="cross-site" ||
      !req.headers.get("content-type")?.startsWith("application/json")) return reply(403);
  const owner = await getAdminSession();
  if (!owner.isAdmin) return reply(403);
  if (Number(req.headers.get("content-length"))>5000) return reply(413);
  const body = await req.json().catch(()=>null);
  if (!body || typeof body.action !== "string") return reply(400);
  const {action} = body;
  let data: Record<string,unknown> = {};
  switch(action) {
    case "diagnose":
      if(!pushIssues.has(body.reason))return reply(400);
      console.warn("[owner-push] client",body.reason);
      return reply(200,{ok:true});
    case "count": break;
    case "list":
      if (body.before !== undefined) {
        if (!id(body.before)) return reply(400);
        data = {before:body.before};
      }
      break;
    case "read":
      if (body.all === true) { data={all:true};break; }
      if (!id(body.id)) return reply(400);
      data={id:body.id};break;
    case "retry":
    case "unsubscribe":
      if (!id(body.id)) return reply(400);
      data={id:body.id};break;
    case "subscribe": {
      const sub = body.subscription;
      const issue=pushReady()?subscriptionIssue(sub):"not_configured";
      if(issue){console.warn("[owner-push] rejected",issue);return reply(400);}
      data={endpoint:sub.endpoint,auth:sub.keys.auth,p256dh:sub.keys.p256dh};break;
    }
    case "test":
      if (!(body.channel==="email" && emailTestReady() || body.channel==="push" && pushReady() ||
            body.channel==="sms" && smsReady())) return reply(400);
      data={channel:body.channel};break;
    case "settings": {
      const keys=["email","sms","push"].filter(k=>Object.hasOwn(body,k));
      const channel=keys[0];
      if(keys.length!==1||typeof body[channel]!=="boolean")return reply(400);
      if(body[channel] && !(channel==="email"?emailReady():channel==="sms"?smsReady():pushReady()))return reply(400);
      data={[channel]:body[channel]};break;
    }
    default:return reply(400);
  }
  try {
    const db=getSupabaseAdminClient();
    const {data:result,error}=await db.rpc("alert_admin_v1",{p_actor:owner.userId,p_action:action,p_data:data});
    if(action==="subscribe" && (error||!result?.ok))
      console.warn("[owner-push] database",error?"rpc":result?.code==="invalid"?"invalid":"unavailable");
    if(error || !result) return reply(503);
    if(!result.ok && result.code==="rate_limited")return reply(429);
    if(!result.ok && result.code==="disabled")return reply(409);
    if(!result.ok) return reply(result.code==="denied"?403:result.code==="missing"?404:result.code==="invalid"?400:503);
    if(action==="count") return reply(200,{ok:true,unread:result.unread});
    if(action!=="list") return reply(200,{ok:true,id:result.id});
    const {items,unread,more,settings,devices,pending,failed}=result;
    // Exchange references are order IDs. Resolve only entries returned by the owner-only inbox.
    type Item={kind:string;ref:string;orderNumber?:string};
    const exchanges:Item[]=(items??[]).filter((item:Item)=>item.kind==="exchange_request" && id(item.ref));
    const [overview,orders]=await Promise.all([
      db.rpc("sms_overview_v1",{p_actor:owner.userId}),
      exchanges.length?db.from("orders").select("ref:id::text,order_number").in("id",exchanges.map(x=>x.ref)):null
    ]);
    for(const item of exchanges){
      const match=orders?.data?.find(row=>row.ref===item.ref);
      if(match && /^ORD-[0-9]{13}-[A-Z0-9]{6}$/.test(match.order_number))item.orderNumber=match.order_number;
    }
    return reply(200,{ok:true,items,unread,more,settings,pending,failed,smsOverview:overview.data??null,
      devices:devices.map(({id,time}:{id:string;time:string})=>({id,time})),
      key:pushReady()?process.env.VAPID_PUBLIC_KEY:null,emailReady:emailReady(),emailTestReady:emailTestReady(),smsReady:smsReady()});
  } catch { return reply(503); }
}
