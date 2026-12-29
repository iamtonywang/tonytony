import "server-only";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAdminSession } from "./getAdminSession";

export async function cash(body: object) {
  try {
    const member = await getMemberSession();
    if (!member.authenticated || !(await getAdminSession()).isAdmin) return { state: "denied" };
    const { data, error } = await getSupabaseAdminClient().rpc("company_cash_v1", {
      p_actor: String(member.userId), p_body: body,
    });
    if (!error && data?.state) return data;
  } catch { /* Fail closed even when the migration is unavailable. */ }
  return { state: "unavailable" };
}
