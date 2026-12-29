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

// Each RPC leases at most four eligible closures for two minutes. Never claim
// an extra batch just to count it. A full final batch means more work is possible.
export async function retryWithdrawals(cronAgent: boolean) {
  const run = crypto.randomUUID();
  const record = async (state: string, claimed: number, completed: number) => {
    try {
      const { data, error } = await getSupabaseAdminClient().rpc("store_privacy_run_v1", {
        p_run: run, p_agent: cronAgent, p_state: state, p_claimed: claimed, p_completed: completed,
      }).abortSignal(AbortSignal.timeout(3500));
      if (!error && data === true) return true;
    } catch {
      // A failed journal must not stop the withdrawal and payment queues.
    }
    console.error("[privacy] check run journal and pending queue", { state });
    return false;
  };
  const started = await record("started", 0, 0);

  const seen = new Set<string>();
  const deadline = Date.now() + 8000;
  let completed = 0;
  const result = async (state: "drained" | "limit" | "unavailable") => {
    const summary = { state, claimed: seen.size, completed, unconfirmed: seen.size - completed };
    const ok = state === "drained" && !summary.unconfirmed;
    if (ok) console.info("[withdraw] scheduled scan", summary);
    else console.error("[withdraw] scheduled scan needs attention", summary);
    const recorded = started && await record(state, seen.size, completed);
    return ok && recorded;
  };
  try {
    const admin = getSupabaseAdminClient();
    for (let batch = 0; batch < 3 && Date.now() < deadline; batch++) {
      const { data, error } = await admin.rpc("cleanup_withdrawn_v1", { p_auth: null, p_email: null });
      if (error || !Array.isArray(data) || data.length > 4 || new Set(data).size !== data.length ||
          data.some(id => typeof id !== "string" || seen.has(id) ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)))
        return result("unavailable");
      data.forEach(id => seen.add(id));
      const responses = await Promise.all(data.map(id => finishWithdrawal(admin, id)));
      completed += responses.filter(Boolean).length;
      if (data.length < 4) return result("drained");
    }
    return result("limit");
  } catch {
    return result("unavailable");
  }
}
