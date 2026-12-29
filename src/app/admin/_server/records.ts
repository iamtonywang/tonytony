import "server-only";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAdminSession } from "./getAdminSession";

export type Area = "users" | "orders" | "refunds";
export async function records(area: Area, operation: "access" | "summary" | "list" | "detail", param = "") {
  const member = await getMemberSession();
  if (!member.authenticated || !(await getAdminSession()).isAdmin) return { state: "denied" };
  try {
    const { data, error } = await getSupabaseAdminClient().rpc("admin_records_v1", {
      p_actor: String(member.userId), p_area: area, p_operation: operation, p_param: param,
    });
    if (!error && data && ["ok", "denied", "missing"].includes(data.state)) return data;
  } catch { /* Do not use a member-scoped fallback for staff totals. */ }
  return { state: "unavailable" };
}
