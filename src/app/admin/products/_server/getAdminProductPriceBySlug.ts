import "server-only";
import { getAdminSession } from "@/app/admin/_server/getAdminSession";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function getAdminProductPriceBySlug(slug: string) {
  const member = await getMemberSession();
  if (!member.authenticated || !(await getAdminSession()).isAdmin) return null;
  try {
    const { data, error } = await getSupabaseAdminClient().rpc("admin_price_revision_v1", {
      p_actor: String(member.userId), p_slug: slug, p_expected: null,
      p_base: null, p_discount: null, p_reason: null,
    });
    if (error) return null;
    if (data?.state === "selling") return { state: "selling" as const };
    if (data?.state === "denied") return { state: "denied" as const };
    if (data?.state === "editable" && typeof data.id === "string" && /^[1-9]\d{0,18}$/.test(data.id)
      && Number.isFinite(data.base) && Number.isFinite(data.discount)) {
      return { state: "editable" as const, id: String(data.id), base: Number(data.base), discount: Number(data.discount) };
    }
  } catch { return null; }
  return null;
}
