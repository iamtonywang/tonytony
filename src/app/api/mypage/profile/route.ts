import { consume } from "@/lib/phoneProof";
import { createClient } from "@supabase/supabase-js";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerReadonlyClient } from "@/lib/supabase/server-readonly";
import { requireDatabaseTarget } from "@/lib/supabase/target";

const fail = (status: number, message: string) => Response.json({ ok: false, message }, { status });
const unavailable = () => fail(503, "저장 결과를 확인할 수 없습니다. 새로고침 후 회원정보를 확인해 주세요.");
const invalid = () => fail(400, "이름, 휴대전화, 연락 이메일, 주소와 비밀번호를 확인해 주세요.");
const fields = ["password", "revision", "realName", "phone", "contactEmail", "zipcode", "address1", "address2"];

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail(403, "허용되지 않은 요청입니다.");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return fail(415, "잘못된 요청 형식입니다.");
  const member = await getMemberSession();
  if (!member.authenticated) return fail(401, "다시 로그인해 주세요.");
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some(key => key !== "otp" && !fields.includes(key)) ||
      fields.some(key => typeof body[key] !== "string" || body[key].length > 1024)) return invalid();

  const { revision, password } = body;
  const phone = body.phone.trim().replace(/[ -]/g, "");
  const name = body.realName.trim();
  const contact = body.contactEmail.trim();
  const zip = body.zipcode.trim();
  const address1 = body.address1.trim();
  const address2 = body.address2.trim();
  if (!password || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(revision) ||
      !/^010[0-9]{8}$/.test(phone) || name.length > 80 || address1.length > 250 || address2.length > 250 ||
      [name, contact, address1, address2].some(value => /\p{Cc}/u.test(value)) ||
      (contact && (contact.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ||
        /^u_[0-9a-f]+@example\.com$/i.test(contact))) ||
      ((zip || address1 || address2) && (!name || !/^[0-9]{5}$/.test(zip) || !address1))) return invalid();

  try {
    const db = await getSupabaseServerReadonlyClient();
    const { data: { user }, error } = await db.auth.getUser();
    if (error || !user?.id || !user.email) return fail(401, "다시 로그인해 주세요.");
    if (contact.toLowerCase() === user.email.toLowerCase()) return invalid();

    // Never sign in or sign out the browser's cookie-bound client during reauthentication.
    const { url, anonKey } = requireDatabaseTarget();
    if (!url || !anonKey) return unavailable();
    const verifier = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const proof = await verifier.auth.signInWithPassword({ email: user.email, password });
    if (proof.error || !proof.data.session) return fail(403, "현재 비밀번호를 확인해 주세요.");
    const signedOut = await verifier.auth.signOut({ scope: "local" });
    if (signedOut.error) return unavailable();
    if (proof.data.user?.id !== user.id) return fail(403, "회원 확인에 실패했습니다.");

    const invalidOtp = () => fail(400, "휴대전화 인증번호를 확인해 주세요.");
    const verified = !!body.otp && await consume("profile", String(member.userId), phone, body.otp);
    if (body.otp && !verified) return invalidOtp();
    const result = await getSupabaseAdminClient().rpc("save_verified_profile_v1", {
      p_verified: verified,
      p_member: String(member.userId), p_auth: user.id, p_revision: revision,
      p_phone: phone, p_contact: contact || null, p_name: name || null,
      p_zip: zip || null, p_address1: address1 || null, p_address2: address2 || null,
    });
    if (result.error?.code === "23505") return fail(409, "이미 사용 중인 전화번호입니다.");
    if (result.error?.code === "23514") return invalid();
    if (result.error) return unavailable();
    if (result.data === "otp") return invalidOtp();
    if (result.data === "stale") return fail(409, "다른 곳에서 회원정보가 변경됐습니다. 새로고침해 주세요.");
    if (result.data === "denied") return fail(403, "회원 상태를 확인해 주세요.");
    if (result.data === "invalid") return invalid();
    if (result.data !== "saved") return unavailable();
    return Response.json({ ok: true });
  } catch {
    return unavailable();
  }
}
