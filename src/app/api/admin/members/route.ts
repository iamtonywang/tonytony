import { getAdminSession } from "@/app/admin/_server/getAdminSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { finishWithdrawal } from "@/lib/withdrawCleanup";

function reply(status:number,data:unknown={ok:false}) {
  return Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
}
export async function POST(req: Request) {
  if(req.headers.get("origin")!==new URL(req.url).origin ||
    req.headers.get("content-type")?.split(";")[0]!=="application/json" ||
    Number(req.headers.get("content-length"))>4096)return reply(403);
  const actor=await getAdminSession();
  if(!actor.isAdmin)return reply(403);
  const body=await req.json().catch(()=>null);
  if(!body||!["search","detail","phone","logout","block","restore","withdraw"].includes(body.action)
    ||(body.action!=="search"&&!/^[1-9]\d{0,17}$/.test(body.id)))return reply(400);
  try{
    const admin=getSupabaseAdminClient();
    const {data,error}=await admin.rpc("member_console_v1",{p_actor:String(actor.userId),p_action:body.action,p_data:body});
    if(error)return reply(503);
    if(!data)return reply(403);
    if(data.error)return reply(409,{pending:data.error==="pending"});
    if(body.action==="withdraw"){
      if(data.ok!==true||!data.cleanup)return reply(503);
      const done=await finishWithdrawal(admin,data.cleanup);
      return reply(200,{ok:true,queued:!done});
    }
    return reply(200,data);
  }catch{return reply(503);}
}
