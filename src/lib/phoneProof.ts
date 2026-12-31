import {sendQueued} from "@/lib/otpQueue";
import {sendOtp} from "@/lib/otpTransport";
import { getSupabaseServerReadonlyClient } from "@/lib/supabase/server-readonly";
import {createHmac, randomInt, randomUUID} from "node:crypto";
import {isIP} from "node:net";
import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {getSupabaseAdminClient} from "@/lib/supabase/admin";

type Purpose = "signup" | "profile" | "find" | "reset" | "change";
async function boundSubject(purpose:Purpose,subject:string) {
  if(purpose!=="profile" && purpose!=="change") return subject;
  const {data,error}=await (await getSupabaseServerReadonlyClient()).auth.getClaims();
  const id=data?.claims?.session_id;
  if(error || typeof id!=="string" || !id) throw Error("Session unavailable");
  return subject+":"+id;
}
function keys(purpose: Purpose, subject: string, phone: string, id: string, code: string, ip="") {
  const secret=process.env.OTP_HASH_SECRET;
  if(!secret || !/^[a-f0-9]{64}$/.test(secret) || secret===process.env.OTP_RELAY_TOKEN) throw Error("OTP unavailable");
  const mac=(...parts:string[])=>createHmac("sha256",secret).update(JSON.stringify(parts)).digest("hex");
  return {for_profile:purpose==="profile" || purpose==="change",challenge:id,mobile_key:mac("phone",phone),address_key:mac("ip",ip),
    context_key:mac("context",purpose,subject),digest_key:mac("otp",id,code)};
}
export async function consume(purpose:Purpose,subject:string,phone:string,code:unknown) {
  if(typeof code!=="string" || !/^\d{6}$/.test(code)) return false;
  const id=(await cookies()).get("mobile_"+purpose)?.value;
  if(!id || !/^[a-f0-9-]{36}$/.test(id)) return false;
  const {data,error}=await getSupabaseAdminClient().rpc("mobile_gate_v1",{op:"consume",...keys(purpose,await boundSubject(purpose,subject),phone,id,code)});
  return !error && data===true;
}
export async function issue(req:Request,purpose:Purpose,subject:string,phone:string) {
  const {OTP_MODE:mode, OTP_PILOT_PHONE:allowed, VERCEL_ENV:stage}=process.env;
  const pilot=mode==="pilot" && stage!=="production" && phone===allowed;
  const live=mode==="production" && stage==="production" && allowed===undefined;
  if(!pilot && !live) throw Error("OTP scope unavailable");
  const ip=req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim();
  const url=process.env.OTP_RELAY_URL, token=process.env.OTP_RELAY_TOKEN;
  if(!ip || !isIP(ip) || (pilot && (!url || !/^https:\/\/[a-z0-9.-]+(:8443)?\/v1\/otp$/.test(url))) ||
    !token || !/^[a-f0-9]{64}$/.test(token)) throw Error("OTP unavailable");
  const id=randomUUID(),code=randomInt(1000000).toString().padStart(6,"0");
  const db=getSupabaseAdminClient();
  const args=keys(purpose,await boundSubject(purpose,subject),phone,id,code,ip);
  const gate=await db.rpc("mobile_gate_v1",{op:"issue",...args});
  if(gate.error) throw Error("OTP database");
  if(gate.data!==true) return NextResponse.json({ok:false},{status:429});
  const body=JSON.stringify({id,at:Date.now(),to:phone,code});
  const accepted=live ? await sendQueued(db,token,id,body) : await sendOtp(url!,body,createHmac("sha256",token).update(body).digest("hex"));
  if(!accepted) throw Error("OTP unavailable");
  const sent=await db.rpc("mobile_gate_v1",{op:"sent",...args});
  if(sent.error || sent.data!==true) throw Error("OTP expired");
  const res=NextResponse.json({ok:true});
  res.cookies.set("mobile_"+purpose,id,{path:"/api",secure:new URL(req.url).protocol==="https:",httpOnly:true,sameSite:"strict",maxAge:180});
  return res;
}
