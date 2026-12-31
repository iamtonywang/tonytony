import "server-only";
import {randomUUID} from "node:crypto";
import {sendQueued} from "@/lib/otpQueue";
import {events,type Kind} from "@/lib/alerts";
import {sendAlert} from "@/lib/alertTransport";
import {crmConfigured,sendSms} from "@/lib/alertSms";
import {getSupabaseAdminClient} from "@/lib/supabase/admin";

type Job={id:string;token:string;kind:Kind;channel:"email"|"push"|"sms";device?:{endpoint:string;auth:string;p256dh:string}};
function notificationText({channel,kind}:Job) {
  if(channel==="push"){
    if(kind==="order")return {title:"TONYWANG | 신규 주문 접수",body:"새로운 주문이 접수되었습니다"};
    if(kind==="test")return {title:"TONYWANG | 푸시 수신 시험",body:"관리자 알림 시험입니다. 실제 주문이 아닙니다."};
  }
  return {title:"TONYWANG · "+events[kind][1],body:"관리자 알림센터에서 확인하세요. "+events[kind][0]};
}
export async function dispatch(request: Request) {
  const reply=(status:number)=>new Response(null,{status,headers:{"Cache-Control":"no-store"}});
  if(process.env.VERCEL_ENV!=="production" || new URL(request.url).origin!=="https://www.iamtonywang.com") return reply(404);
  const ticket=request.headers.get("x-alert-ticket");
  if(!ticket || !/^[0-9a-f]{64}$/.test(ticket))return reply(403);
  try{
    const db=getSupabaseAdminClient();
    const check=await db.rpc("consume_alert_ticket_v1",{p_ticket:ticket});
    if(check.error)return reply(503);
    if(check.data!==true)return reply(403);
    const batch=await db.rpc("alert_worker_v1",{p_action:"claim",p_data:{limit:10}});
    if(batch.error||!batch.data?.ok||!Array.isArray(batch.data.items))return reply(503);
    const jobs:Job[]=batch.data.items;
    async function deliverSms(job:Job):Promise<"sent"|"failed"|"unconfigured"> {
      if(job.kind!=="order"&&job.kind!=="test")return "failed";
      try {
        if(crmConfigured()){
          const slot=await db.rpc("claim_owner_sms_v1",{p_job:String(job.id)});
          if(slot.error)return "failed";
          if(slot.data!==true){
            const token=process.env.OTP_RELAY_TOKEN;
            if(slot.data!==false || !token || !/^[a-f0-9]{64}$/.test(token) || process.env.OTP_MODE!=="production")return "failed";
            const extra=await db.rpc("claim_extra_sms_v1",{p_job:String(job.id)});
            if(extra.error||extra.data!==true)return "failed";
            const id=randomUUID();
            const body=JSON.stringify({id,at:Date.now(),kind:"owner-order",test:job.kind==="test"});
            return await sendQueued(db,token,id,body)?"sent":"failed";
          }
        }
        return await sendSms(job.kind==="test",String(job.id));
      }catch{return "failed";}
    }
    // SMS leases are never retried automatically, even if acknowledgement fails.
    const outcomes=await Promise.allSettled(jobs.map(async job=>{
      const d=job.device;
      const result=job.channel==="sms"
        ? await deliverSms(job)
        : job.channel==="email"&&job.kind==="order" ? "failed"
        : Object.hasOwn(events,job.kind) ? await sendAlert({
        id:String(job.id),channel:job.channel,test:job.kind==="test",
        urgent:job.kind==="order",
        ...notificationText(job),
        subscription:d?{endpoint:d.endpoint,keys:{auth:d.auth,p256dh:d.p256dh}}:undefined
      }) : "failed";
      const done=await db.rpc("alert_worker_v1",{p_action:"finish",p_data:{id:job.id,token:job.token,
        result:result==="unconfigured"?"failed":result}});
      if(done.error||!done.data?.ok)throw new Error("ack");
    }));
    return reply(outcomes.some(r=>r.status==="rejected")?503:204);
  }catch{return reply(503);}
}
