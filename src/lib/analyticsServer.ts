import "server-only";
import { after } from "next/server";
import { analyticsLive, consentSource, viewData } from "@/lib/analytics";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

// This job must never participate in registration, checkout or payment transactions.
export function noteConversion(req: Request, order?: { member: number; key: string }) {
  try {
    if (!analyticsLive() || new URL(req.url).origin !== "https://www.iamtonywang.com") return;
    const channel = consentSource(req.headers.get("cookie") ?? "");
    if (!channel) return;
    const payload = { p_channel: channel, p_member: order ? String(order.member) : null, p_key: order?.key ?? null };
    after(async () => {
      try {
        const { error } = await getSupabaseAdminClient().rpc("analytics_link_v1", payload)
          .abortSignal(AbortSignal.timeout(2500));
        if (error) console.warn("[analytics] conversion unavailable");
      } catch { console.warn("[analytics] conversion unavailable"); }
    });
  } catch { /* Do not change a successful business response. */ }
}

export async function noteView(payload: ReturnType<typeof viewData>) {
  try {
    const { error } = await getSupabaseAdminClient().rpc("analytics_hit_v1", payload)
      .abortSignal(AbortSignal.timeout(2500));
    if (error) console.warn("[analytics] count unavailable");
  } catch { /* Best effort, no request values in logs. */ }
}
