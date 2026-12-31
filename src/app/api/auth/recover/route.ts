import {createClient} from "@supabase/supabase-js";
import {getSupabaseAdminClient} from "@/lib/supabase/admin";
import {getSupabaseServerClient} from "@/lib/supabase/server";
import {requireDatabaseTarget} from "@/lib/supabase/target";
import {recoverySubject} from "@/lib/customerRecovery";
import {consume} from "@/lib/phoneProof";

export async function POST(req:Request){
  let changeAttempted=false;
  const reply=(status:number,login?:string)=>Response.json({
    ok:status===200,login,
    ...(status!==200 && changeAttempted ? {changeUnconfirmed:true} : {})
  },{status,headers:{"Cache-Control":"private, no-store"}});
  if(req.headers.get("origin")!==new URL(req.url).origin || req.headers.get("sec-fetch-site")==="cross-site" ||
    req.headers.get("content-type")?.split(";")[0]!=="application/json" || Number(req.headers.get("content-length"))>4096)return reply(403);
  try {
    const body=await req.json().catch(()=>null);
    const purpose=body?.purpose;
    if(!["find","reset","change"].includes(purpose))return reply(400);
    const phone=typeof body.phone==="string"?body.phone.replace(/[ -]/g,""):"";
    const login=typeof body.loginId==="string"?body.loginId.trim():"";
    const password=body.password;
    if(!/^010\d{8}$/.test(phone) || (purpose==="reset" && (!login||login.length>100)) ||
      (purpose!=="find" && (typeof password!=="string" || password.trim().length<10 || Buffer.byteLength(password)>72)) ||
      (purpose==="change" && (!body.current || typeof body.current!=="string" || body.current.length>1024 || body.current===password)))return reply(400);
    const who=await recoverySubject(purpose,phone,login);
    if(!who || !await consume(purpose,who.binding,phone,body.otp) || !who.identity)return reply(400);
    const {auth,stamp,login:id}=who.identity;
    if(purpose==="find")return reply(200,id);
    const db=getSupabaseAdminClient();
    if(purpose==="change"){
      const {url,anonKey}=requireDatabaseTarget();
      if(!url || !anonKey)return reply(503);
      const user=await db.auth.admin.getUserById(auth);
      const email=user.data.user?.email;
      if(user.error || !email)return reply(400);
      const verifier=createClient(url,anonKey,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
      const proof=await verifier.auth.signInWithPassword({email,password:body.current});
      if(proof.error || !proof.data.session)return reply(400);
      const closed=await verifier.auth.signOut({scope:"local"});
      if(closed.error || proof.data.user?.id!==auth)return reply(400);
    }
    const args={p_phone:phone,p_login:id,p_auth:auth};
    const permit=await db.rpc("customer_identity_v1",{...args,p_stamp:stamp});
    if(permit.error || permit.data?.auth!==auth || !permit.data.ticket)return reply(400);
    changeAttempted=true;
    const updated=await db.auth.admin.updateUserById(auth,{password,app_metadata:{shop_change:permit.data.ticket}});
    if(updated.error || updated.data.user?.id!==auth)return reply(503);
    const check=await db.rpc("customer_identity_v1",{...args,p_stamp:null});
    if(check.error || check.data?.auth!==auth || check.data.stamp===stamp)return reply(503);
    if(purpose==="change")await (await getSupabaseServerClient()).auth.signOut({scope:"local"});
    return reply(200);
  }catch{return reply(503);}
}
