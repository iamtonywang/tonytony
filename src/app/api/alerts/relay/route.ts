import {createHmac,timingSafeEqual} from "node:crypto";
import {getSupabaseAdminClient} from "@/lib/supabase/admin";

export async function POST(request:Request){
 const response=(status:number)=>new Response(null,{status,headers:{"Cache-Control":"no-store"}});
 const token=process.env.OTP_RELAY_TOKEN;
 const mac=request.headers.get("x-relay-status")??"";
 if(process.env.VERCEL_ENV!=="production" || new URL(request.url).origin!=="https://www.iamtonywang.com" ||
   !token || !/^[a-f0-9]{64}$/.test(token) || !/^[a-f0-9]{64}$/.test(mac))return response(403);
 const size=Number(request.headers.get("content-length"));
 if(!Number.isSafeInteger(size)||size<1||size>320)return response(400);
 try{
   const body=await request.text();
   const expected=createHmac("sha256",token).update("health-v1:"+body).digest();
   if(!timingSafeEqual(Buffer.from(mac,"hex"),expected))return response(403);
   const {at,balance,orders,healthy}=JSON.parse(body);
   if(!Number.isSafeInteger(at)||Math.abs(at-Date.now())>120000||typeof orders!=="boolean"||typeof healthy!=="boolean"||
     (healthy?(!Number.isSafeInteger(balance)||balance<0):balance!==null))return response(400);
   const {data,error}=await getSupabaseAdminClient().rpc("sms_heartbeat_v1",{
     p_at:new Date(at).toISOString(),p_available:balance,p_orders:orders,p_healthy:healthy
   });
   return response(error?503:data===true?204:409);
 }catch{return response(503);}
}
