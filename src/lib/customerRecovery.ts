import "server-only";
import {getMemberSession} from "@/lib/memberSession";
import {getSupabaseAdminClient} from "@/lib/supabase/admin";
import {getSupabaseServerReadonlyClient} from "@/lib/supabase/server-readonly";

type Identity={auth:string;login:string;stamp:string};
export async function recoverySubject(purpose:"find"|"reset"|"change",phone:string,login:string) {
  let auth:string|null=null;
  if(purpose==="change"){
    const member=await getMemberSession();
    if(!member.authenticated) return null;
    const {data,error}=await (await getSupabaseServerReadonlyClient()).auth.getUser();
    if(error || !data.user || !member.loginId) return null;
    auth=data.user.id;
    login=member.loginId;
  }
  const {data,error}=await getSupabaseAdminClient().rpc("customer_identity_v1",{
    p_phone:phone,p_login:purpose==="find"?null:login,p_auth:auth,p_stamp:null
  });
  if(error)throw Error("Identity unavailable");
  const identity:Identity|null=data;
  // Send the same neutral OTP even on a miss. Never expose account eligibility before proof.
  return {identity,binding:JSON.stringify([purpose==="find"?null:login,identity?.stamp??"none"])};
}
