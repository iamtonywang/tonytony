import { consume } from "@/lib/phoneProof";
import { NextResponse } from "next/server";
import { beginIdle } from "@/lib/idleSession";
import { noteConversion } from "@/lib/analyticsServer";

import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type SignupRequestBody = {
  login_id?: unknown;
  password?: unknown;
  phone?: unknown;
  otp?: unknown;
};

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function validateBasicPhone(phone: string): boolean {
  return /^010\d{8}$/.test(phone);
}

export async function POST(req: Request) {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    return NextResponse.json(
      { ok: false, message: "잘못된 요청 형식입니다." },
      { status: 415 },
    );
  }

  let body: SignupRequestBody;
  try {
    const parsed = (await req.json()) as SignupRequestBody;
    body = parsed;
  } catch {
    console.error("[signup][400][bad-json]");
    return NextResponse.json(
      { ok: false, message: "잘못된 요청 형식입니다." },
      { status: 400 },
    );
  }

  const loginId = isNonEmptyString(body?.login_id) ? body.login_id.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const phoneRaw = isNonEmptyString(body?.phone) ? body.phone.trim() : "";
  const phone = phoneRaw.replace(/[\s-]/g, "");

  // Basic server-side validation (client format checks only; final shape check stays here).
  const minPasswordLength = 6;
  if (!loginId) {
    console.error("[signup][400][invalid-login-id]");
    return NextResponse.json(
      { ok: false, message: "로그인 ID를 입력해 주세요." },
      { status: 400 },
    );
  }
  if (!password || password.length < minPasswordLength) {
    console.error("[signup][400][invalid-password]");
    return NextResponse.json(
      { ok: false, message: "비밀번호를 올바르게 입력해 주세요." },
      { status: 400 },
    );
  }
  if (!phone || !validateBasicPhone(phone)) {
    console.error("[signup][400][invalid-phone]");
    return NextResponse.json(
      { ok: false, message: "010으로 시작하는 휴대전화 번호 11자리를 입력해 주세요." },
      { status: 400 },
    );
  }

  if (req.headers.get("origin") !== new URL(req.url).origin ||
      !(await consume("signup", loginId, phone, body.otp).catch(() => false))) {
    return NextResponse.json({ ok: false, otpRejected: true, message: "휴대전화 인증번호를 확인해 주세요." }, { status: 400 });
  }
  const supabase = await getSupabaseServerClient();
  const admin = getSupabaseAdminClient();

  // Duplicate checks: service_role only (auth RPC lock)
  const { data: duplicateData, error: duplicateError } = await admin.rpc(
    "check_signup_duplicates",
    {
      p_login_id: loginId,
      p_phone: phone,
    },
  );

  if (duplicateError) {
    console.error(
      "[signup][check_signup_duplicates]",
      duplicateError?.code,
    );
    return NextResponse.json(
      { ok: false, message: "회원가입에 실패했습니다." },
      { status: 500 },
    );
  }

  if (!duplicateData) {
    return NextResponse.json(
      { ok: false, message: "회원가입에 실패했습니다." },
      { status: 500 },
    );
  }

  const duplicateRow = Array.isArray(duplicateData)
    ? duplicateData[0]
    : duplicateData;

  const loginIdExistsRaw = (duplicateRow as { login_id_exists?: unknown })?.login_id_exists;
  const phoneExistsRaw = (duplicateRow as { phone_exists?: unknown })?.phone_exists;

  if (typeof loginIdExistsRaw !== "boolean" || typeof phoneExistsRaw !== "boolean") {
    return NextResponse.json(
      { ok: false, message: "회원가입에 실패했습니다." },
      { status: 500 },
    );
  }

  if (loginIdExistsRaw) {
    return NextResponse.json(
      { ok: false, message: "이미 사용 중인 로그인 ID입니다." },
      { status: 409 },
    );
  }

  if (phoneExistsRaw) {
    return NextResponse.json(
      { ok: false, message: "이미 사용 중인 전화번호입니다." },
      { status: 409 },
    );
  }

  // Build internal email for Auth identifier (no verification step by policy)
  const emailLocal = Buffer.from(loginId, "utf8").toString("hex");
  const email = `u_${emailLocal}@example.com`;

  const ticket = await admin.rpc("prepare_mobile_signup_v1",{p_login: loginId, p_phone: phone});
  if (ticket.error || !ticket.data) return NextResponse.json({ok:false,message:"회원가입에 실패했습니다."},{status:503});
  // Auth and member records commit together via the ticket-scoped trigger.
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, app_metadata: { mobile_ticket: ticket.data },
  });
  if (error && (!error.status || error.status >= 500) || !error && !data.user) {
    return NextResponse.json({ok:false,signupUnconfirmed:true},{status:503});
  }
  if (error || !data.user) return NextResponse.json({ ok: false, message: "회원가입에 실패했습니다." }, { status: 400 });

  const link = await admin.from("users").select("id").eq("auth_user_id",data.user.id)
    .eq("phone",phone).eq("login_id",loginId).eq("user_status","active").single();
  if (link.error || !link.data) {
    console.error("[signup][member-link-unconfirmed]");
    return NextResponse.json({ok:false,signupUnconfirmed:true},{status:503});
  }
  const response = NextResponse.json({ ok: true });
  const {data: signed} = await supabase.auth.signInWithPassword({email, password});
  if (signed.session) beginIdle(response, signed.session.access_token);
  noteConversion(req);
  return response;
}
