import "server-only";
import { cache } from "react";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseServerReadonlyClient } from "@/lib/supabase/server-readonly";

export type AdminSession = {
  authenticated: boolean;
  loginId: string | null;
} & (
  | { isAdmin: false; adminRole: null }
  | { isAdmin: true; adminRole: "super_admin"; userId: number }
);

export const getAdminSession = cache(async (): Promise<AdminSession> => {
  const { authenticated, loginId, userId } = await getMemberSession();
  const denied: AdminSession = { authenticated, loginId, isAdmin: false, adminRole: null };
  if (!authenticated) return denied;
  try {
    const db = await getSupabaseServerReadonlyClient();
    // The shared header must not query the staff table for ordinary members.
    const owner = await db.rpc("is_shop_owner_v1");
    if (owner.error || owner.data !== true) return denied;
    const { data, error } = await db.from("admins")
      .select("admin_status, admin_role")
      .eq("user_id", userId)
      .maybeSingle();
    if (error || data?.admin_status !== "active" ||
        data.admin_role !== "super_admin") return denied;
    // Bind staff RPCs to the member verified in this request, including route handlers.
    return { authenticated, loginId, userId, isAdmin: true, adminRole: data.admin_role };
  } catch {
    return denied;
  }
});
