import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getMemberSession } from "@/lib/memberSession";

export function boardPost(kind: "inquiry" | "review") {
  return async function POST(req: NextRequest) {
    const respond = (status: number, message: string) => NextResponse.json({ ok: status === 200, message },
      { status, headers: { "Cache-Control": "private, no-store" } });
    if (req.headers.get("origin") !== new URL(req.url).origin || req.headers.get("sec-fetch-site") === "cross-site")
      return respond(403, "사이트에서 다시 시도해 주세요.");
    const member = await getMemberSession();
    if (!member.authenticated) return respond(401, "로그인이 필요합니다.");
    const body = await req.json().catch(() => null);
    const rating = body?.rating ?? null;
    if (body?.orderNumber !== undefined) {
      if (kind !== "inquiry" || typeof body.orderNumber !== "string" || !body.orderNumber.trim() ||
          body.orderNumber.length > 256 || typeof body.content !== "string" ||
          !body.content.trim() || body.content.length > 4000) return respond(400, "주문번호와 내용을 확인해 주세요.");
      try {
        const result = await getSupabaseAdminClient().rpc("legacy_order_inquiry_v1", {
          p_actor: String(member.userId), p_number: body.orderNumber, p_content: body.content.trim(),
        });
        if (result.error) throw Error();
        if (result.data !== "ok") return respond(403, "문의 가능한 이전 주문을 확인해 주세요.");
        return respond(200, "비공개 주문 문의를 등록했습니다.");
      } catch { return respond(503, "등록 결과를 확인할 수 없습니다. 다시 보내기 전에 목록을 확인해 주세요."); }
    }
    if (!body || typeof body.slug !== "string" || !/^[a-z0-9-]{1,64}$/.test(body.slug) ||
        typeof body.content !== "string" || !body.content.trim() || body.content.length > 4000 ||
        (kind === "review" && typeof body.isPrivate !== "boolean") ||
        (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 5)))
      return respond(400, "상품과 본문, 평점을 확인해 주세요.");
    try {
      const { data, error } = await getSupabaseAdminClient().rpc("direct_board_post_v1", {
        p_actor: String(member.userId), p_slug: body.slug, p_kind: kind, p_content: body.content.trim(),
        p_private: kind === "inquiry" || body.isPrivate === true, p_rating: kind === "review" ? rating : null,
      });
      if (error) throw Error();
      if (data === "duplicate") return respond(409, "최근 구매 건에 이미 후기를 작성했습니다.");
      if (data === "ineligible") return respond(403, "후기 작성이 가능한 구매 내역이 없습니다.");
      if (data !== "ok") return respond(403, "회원 상태와 상품을 확인해 주세요.");
      return respond(200, "등록했습니다.");
    } catch { return respond(503, "등록 결과를 확인할 수 없습니다. 다시 보내기 전에 목록을 확인해 주세요."); }
  };
}
