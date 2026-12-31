import {recoverySubject} from "@/lib/customerRecovery";
import {issue} from "@/lib/phoneProof";
import {getMemberSession} from "@/lib/memberSession";

export async function POST(req:Request) {
  const fail=(status:number)=>Response.json({ok:false},{status});
  if(req.headers.get("origin")!==new URL(req.url).origin ||
    req.headers.get("content-type")?.split(";")[0]!=="application/json") return fail(403);
  try {
    const body=await req.json().catch(()=>null);
    const phone=typeof body?.phone==="string"?body.phone.replace(/[ -]/g,""):"";
    if(!/^010\d{8}$/.test(phone)) return fail(400);
    if(body.purpose==="find" || body.purpose==="reset" || body.purpose==="change") {
      const login=typeof body.loginId==="string"?body.loginId.trim():"";
      if(body.purpose==="reset" && (!login || login.length>100))return fail(400);
      const who=await recoverySubject(body.purpose,phone,login);
      if(!who) return fail(401);
      return await issue(req,body.purpose,who.binding,phone);
    }
    if(body.purpose==="profile") {
      const member=await getMemberSession();
      if(!member.authenticated) return fail(401);
      return await issue(req,"profile",String(member.userId),phone);
    }
    const id=typeof body.loginId==="string"?body.loginId.trim():"";
    if(body.purpose!=="signup" || !id || id.length>100) return fail(400);
    return await issue(req,"signup",id,phone);
  } catch {return fail(503);}
}
