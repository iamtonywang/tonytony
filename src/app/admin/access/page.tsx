import { redirect } from "next/navigation";
import { getAdminSession } from "@/app/admin/_server/getAdminSession";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import AccessForm from "./AccessForm";

export default async function AccessPage() {
  const admin = await getAdminSession();
  const member = await getMemberSession();
  if (!member.authenticated || !admin.isAdmin || admin.adminRole !== "super_admin") redirect("/admin");
  const result = await getSupabaseAdminClient().rpc("admin_scope_v1", {
    p_actor: String(member.userId), p_target: null, p_scope: null,
    p_change: "list", p_expected: null, p_reason: null,
  });
  const data = result.data;
  if (result.error || data?.state !== "ok" || !Array.isArray(data.staff))
    return <p>업무 권한을 확인할 수 없습니다. 계정 상태와 연결을 확인해 주세요.</p>;
  return (
    <main style={{ maxWidth: 680, margin: "36px auto" }}>
      <h1>업무 권한 관리</h1>
      <p style={{ marginBlock: 16 }}>본인 권한은 변경할 수 없습니다. 확인된 담당자에게 필요한 업무만 한 건씩 부여하세요. 변경 사유가 기록됩니다.</p>
      <AccessForm staff={data.staff} self={data.self} />
    </main>
  );
}
