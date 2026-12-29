import "server-only";
import { cache } from "react";
import { getSupabaseServerReadonlyClient } from "@/lib/supabase/server-readonly";

// Request-local only. Never derive an identity from a client-supplied login ID.
export const getMemberSession = cache(async () => {
  const guest = { authenticated: false, userId: null, loginId: null } as const;
  try {
    const db = await getSupabaseServerReadonlyClient();
    const { data, error } = await db.auth.getUser();
    if (error || !data?.user?.id) return guest;
    const account = data.user as {banned_until?:string|null; deleted_at?:string|null};
    if (account.deleted_at || (account.banned_until && !(Date.parse(account.banned_until) <= Date.now()))) return guest;

    const { data: user, error: lookupError } = await db.from("users")
      .select("id, login_id, user_status")
      .eq("auth_user_id", data.user.id)
      .maybeSingle();
    if (lookupError || user?.user_status !== "active" ||
        !Number.isSafeInteger(user.id) || user.id <= 0 ||
        typeof user.login_id !== "string" || !user.login_id.trim()) return guest;

    return { authenticated: true, userId: user.id as number, loginId: user.login_id as string } as const;
  } catch {
    return guest;
  }
});
