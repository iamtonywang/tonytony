import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { requireDatabaseTarget } from "@/lib/supabase/target";
import { finishWithdrawal } from "@/lib/withdrawCleanup";

const fail = (status: number, message: string) => Response.json({ ok: false, message }, { status });
const unavailable = () => fail(503, "탈퇴 처리 결과를 확인할 수 없습니다. 새로고침 후 고객센터에 문의해 주세요.");

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail(403, "허용되지 않은 요청입니다.");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return fail(415, "잘못된 요청 형식입니다.");
  const member = await getMemberSession();
  if (!member.authenticated) return fail(401, "다시 로그인해 주세요.");
  const body = await request.json().catch(() => null);
  if (!body || Object.keys(body).length !== 3 || body.confirm !== "탈퇴" ||
      typeof body.password !== "string" || !body.password || body.password.length > 1024 ||
      typeof body.revision !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(body.revision))
    return fail(400, "탈퇴 확인 문구와 현재 비밀번호를 확인해 주세요.");

  try {
    const db = await getSupabaseServerClient();
    const { data: { user }, error } = await db.auth.getUser();
    if (error || !user?.id || !user.email) return fail(401, "다시 로그인해 주세요.");
    const { url, anonKey } = requireDatabaseTarget();
    if (!url || !anonKey) return unavailable();
    const verifier = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const proof = await verifier.auth.signInWithPassword({ email: user.email, password: body.password });
    if (proof.error || !proof.data.session) return fail(403, "현재 비밀번호를 확인해 주세요.");
    if ((await verifier.auth.signOut({ scope: "local" })).error) return unavailable();
    if (proof.data.user?.id !== user.id) return fail(403, "회원 확인에 실패했습니다.");

    const admin = getSupabaseAdminClient();
    const result = await admin.rpc("withdraw_member_v1", {
      p_member: String(member.userId), p_auth: user.id, p_revision: body.revision,
    });
    if (result.error) return unavailable();
    if (result.data === "admin") return fail(403, "운영 관리자 계정은 탈퇴할 수 없습니다.");
    if (result.data === "denied") return fail(403, "회원 상태를 확인해 주세요.");
    if (result.data === "stale") return fail(409, "회원정보가 변경되었습니다. 새로고침해 주세요.");
    if (result.data === "pending") return fail(409, "진행 중인 주문·결제·배송·교환·환불을 먼저 마무리해 주세요.");
    if (result.data !== "withdrawn") return unavailable();

    // Membership is already revoked. Deleting auth.users would cascade to public.users.
    // End sessions before rotating credentials, which can invalidate the current token.
    const signedOut = await db.auth.signOut({ scope: "global" }).then(r => !r.error).catch(() => false);
    const rotated = await finishWithdrawal(admin, user.id);
    // Retire this browser's old visitor identifier only after membership closure.
    try {
      (await cookies()).delete("tonytony_visitor_token");
    } catch {
      console.warn("[withdraw] visitor cookie expiry unavailable");
    }
    if (!signedOut || !rotated) {
      console.error("[withdraw] auth cleanup incomplete", { signedOut, rotated });
      return Response.json({ ok: true, message: "회원 탈퇴는 처리됐습니다. 인증 정보 정리 또는 로그아웃 확인이 필요합니다. 고객센터에 문의해 주세요." });
    }
    return Response.json({ ok: true });
  } catch {
    return unavailable();
  }
}
