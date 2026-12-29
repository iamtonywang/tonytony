import "server-only";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAdminSession } from "./getAdminSession";

export type Kind = "inquiry" | "review";
export async function boardCall(kind: Kind, action: string, payload: object) {
  const member = await getMemberSession();
  if (!member.authenticated || !(await getAdminSession()).isAdmin) return { state: "denied" };
  try {
    const { data, error } = await getSupabaseAdminClient().rpc("admin_board_v1", {
      p_actor: String(member.userId), p_kind: kind, p_action: action, p_data: payload,
    });
    if (!error && data) return data;
  } catch { /* Never retry a write on an uncertain response. */ }
  return { state: "unknown" };
}

export async function boardKinds() {
  const allowed: Kind[] = [];
  for (const kind of ["inquiry", "review"] as const) {
    if ((await boardCall(kind, "access", {})).state === "ok") allowed.push(kind);
  }
  return allowed;
}
