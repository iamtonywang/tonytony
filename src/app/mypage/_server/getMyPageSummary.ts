import { getSupabaseServerReadonlyClient } from "@/lib/supabase/server-readonly";
import { getMemberSession } from "@/lib/memberSession";
import type { MyPageSummary } from "../types";

// 마이페이지 상위 1회 최소 조회만 담당, 목록/무거운 데이터는 하위 섹션 개별 fetch 전제
export async function getMyPageSummary(): Promise<MyPageSummary | null> {
	const member = await getMemberSession();
	if (!member.authenticated || !member.loginId) {
		return null;
	}

	const supabase = await getSupabaseServerReadonlyClient();

	// users
	const { data: usersRows } = await supabase
		.from("users")
		.select("id, login_id, phone, contact_email, profile_revision")
		.eq("id", member.userId)
		.limit(1);
	const userRow = Array.isArray(usersRows) && usersRows.length === 1
		? usersRows[0]
		: null;

	if (!userRow || typeof userRow.id !== "number") {
		return null;
	}

	// user_profiles
	const { data: profileRows, error } = await supabase
		.from("user_profiles")
		.select("real_name,zipcode,address1,address2")
		.eq("user_id", userRow.id)
		.limit(1);
	const profile = Array.isArray(profileRows) && profileRows.length === 1
		? profileRows[0]
		: null;

	const summary: MyPageSummary = {
		loginId: (userRow.login_id ?? null),
		realName: (profile?.real_name ?? null),
		phone: (userRow.phone ?? null),
		contactEmail: userRow.contact_email ?? null,
		zipcode: profile?.zipcode ?? null,
		address1: profile?.address1 ?? null,
		address2: profile?.address2 ?? null,
		// A failed read must never allow overwriting an existing address with blanks.
		revision: error || !Array.isArray(profileRows) ? null : userRow.profile_revision ?? null,
	};
	return summary;
}
