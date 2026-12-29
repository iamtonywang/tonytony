import { getAdminSession } from "@/app/admin/_server/getAdminSession";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

const reply = (status: number, state: string) =>
  Response.json({ ok: status === 200, state }, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(req: Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin || req.headers.get("sec-fetch-site") === "cross-site")
    return reply(403, "denied");
  const member = await getMemberSession();
  if (!member.authenticated || !(await getAdminSession()).isAdmin) return reply(403, "denied");

  const body = await req.json().catch(() => null);
  if (!body || typeof body.slug !== "string" || !/^[a-z0-9-]{1,64}$/.test(body.slug) ||
      typeof body.expected !== "string" || !/^[1-9]\d{0,18}$/.test(body.expected) ||
      typeof body.priceAmount !== "string" || !/^[1-9]\d{0,9}$/.test(body.priceAmount) ||
      typeof body.discountAmount !== "string" || !/^(0|[1-9]\d{0,9})$/.test(body.discountAmount) ||
      Number(body.discountAmount) >= Number(body.priceAmount) ||
      typeof body.reason !== "string" || !body.reason.trim() || body.reason.length > 300)
    return reply(400, "invalid");
  try {
    const { data, error } = await getSupabaseAdminClient().rpc("admin_price_revision_v1", {
      p_actor: String(member.userId), p_slug: body.slug, p_expected: body.expected,
      p_base: body.priceAmount, p_discount: body.discountAmount, p_reason: body.reason.trim(),
    });
    if (!error) {
      if (data?.state === "saved") return reply(200, "saved");
      if (data?.state === "denied") return reply(403, "denied");
      if (data?.state === "invalid") return reply(400, "invalid");
      if (["conflict", "selling", "unavailable"].includes(data?.state)) return reply(409, data.state);
    }
  } catch { /* A lost response may follow a committed transaction. */ }
  return reply(503, "unknown");
}
