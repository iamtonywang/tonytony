import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof getSupabaseAdminClient>;

// Only after a committed membership withdrawal. Never delete the cascading Auth row.
export async function finishWithdrawal(admin: Admin, id: string) {
  try {
    const email = `withdrawn-${crypto.randomUUID()}@example.com`;
    const rotated = await admin.auth.admin.updateUserById(id, {
      email, email_confirm: true,
      password: `Aa1!${crypto.randomUUID()}${crypto.randomUUID().slice(0, 16)}`,
    });
    if (rotated.error || rotated.data.user?.id !== id || rotated.data.user.email !== email) return false;
    const ack = await admin.rpc("cleanup_withdrawn_v1", { p_auth: id, p_email: email });
    return !ack.error && ack.data === true;
  } catch {
    return false;
  }
}

export async function retryWithdrawals() {
  try {
    const admin = getSupabaseAdminClient();
    const { data, error } = await admin.rpc("cleanup_withdrawn_v1", { p_auth: null, p_email: null });
    if (error || !Array.isArray(data) || data.length > 4 ||
        data.some(id => typeof id !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))) return false;
    return (await Promise.all(data.map(id => finishWithdrawal(admin, id)))).every(Boolean);
  } catch {
    return false;
  }
}
