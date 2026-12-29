import "server-only";
import { cache } from "react";
import { getAdminSession } from "./getAdminSession";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Shop = {ready:boolean; approved:string; refunded:string;
  items:{slug:string;name:string;price:number|null;qty:number|null;enabled:boolean}[]};

export const shop = cache(async ():Promise<Shop|null>=>{
  const member=await getMemberSession();
  if(!member.authenticated || (await getAdminSession()).adminRole!=="super_admin") return null;
  try {
    const {data,error}=await getSupabaseAdminClient().rpc("shop_summary_v1",{actor:String(member.userId)});
    return !error && Array.isArray(data?.items) ? data : null;
  } catch { return null; }
});
