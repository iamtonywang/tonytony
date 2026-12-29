import { getAdminSession } from "@/app/admin/_server/getAdminSession";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { labels } from "@/app/admin/access/scopes";

const reply = (status: number, state: string) =>
  Response.json({ state }, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(req: Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin || req.headers.get("sec-fetch-site") === "cross-site")
    return reply(403, "denied");
  const member = await getMemberSession();
  const admin = await getAdminSession();
  if (!member.authenticated || !admin.isAdmin || admin.adminRole !== "super_admin") return reply(403, "denied");

  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return reply(400, "invalid");
  const body = await req.json().catch(() => null);
  if (!body || typeof body.target !== "string" || !/^[1-9]\d{0,18}$/.test(body.target)
      || typeof body.scope !== "string" || !Object.hasOwn(labels, body.scope)
      || !["grant", "revoke"].includes(body.change)
      || typeof body.expected !== "string" || !/^[a-f0-9]{64}$/.test(body.expected)
      || typeof body.reason !== "string" || !body.reason.trim() || body.reason.length > 300 || /\p{Cc}/u.test(body.reason))
    return reply(400, "invalid");
  try {
    const { data, error } = await getSupabaseAdminClient().rpc("admin_scope_v1", {
      p_actor: String(member.userId), p_target: body.target, p_scope: body.scope,
      p_change: body.change, p_expected: body.expected, p_reason: body.reason.trim(),
    });
    if (!error) {
      if (data?.state === "saved") return reply(200, "saved");
      if (data?.state === "denied") return reply(403, "denied");
      if (data?.state === "invalid") return reply(400, "invalid");
      if (data?.state === "conflict") return reply(409, "conflict");
    }
  } catch { /* The transaction may have committed. Do not automatically retry. */ }
  return reply(503, "unknown");
}
