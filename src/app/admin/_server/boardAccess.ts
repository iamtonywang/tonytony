import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAdminSession } from "./getAdminSession";

export type Kind = "inquiry" | "review";
export async function boardCall(kind: Kind, action: string, payload: object) {
  const member = await getAdminSession();
  if (!member.isAdmin) return { state: "denied" };
  try {
    const { data, error } = await getSupabaseAdminClient().rpc("admin_board_v1", {
      p_actor: String(member.userId), p_kind: kind, p_action: action, p_data: payload,
    });
    if (!error && data) return data;
  } catch { /* Never retry a write on an uncertain response. */ }
  return { state: "unknown" };
}

export async function boardKinds() {
  const kinds: Kind[] = ["inquiry", "review"];
  const checks = await Promise.all(kinds.map(kind => boardCall(kind, "access", {})));
  return kinds.filter((_, index) => checks[index].state === "ok");
}
