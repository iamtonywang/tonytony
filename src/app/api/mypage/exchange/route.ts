import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

const reply = (status: number, message: string) => Response.json({ ok: status === 200, message },
  { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(req: Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin || req.headers.get("sec-fetch-site") === "cross-site")
    return reply(403, "판매 사이트에서 다시 시도해 주세요.");
  const member = await getMemberSession();
  if (!member.authenticated) return reply(401, "다시 로그인해 주세요.");
  const body = await req.json().catch(() => null);
  if (!body || typeof body.orderNumber !== "string" || !/^ORD-\d{13}-[0-9A-Z]{6}$/.test(body.orderNumber)
    || !["damage","wrong","other"].includes(body.category) || Object.keys(body).length !== 2)
    return reply(400, "주문과 교환 사유를 확인해 주세요.");
  try {
    const {data,error} = await getSupabaseAdminClient().rpc("exchange_inquiry_v1", {
      actor: String(member.userId), number_text: body.orderNumber, category: body.category,
    });
    if (error) throw Error();
    if (data === "exists") return reply(200, "이미 접수된 교환 문의입니다. 내 문의에서 답변을 확인하세요.");
    if (data === "ok") return reply(200, "교환 문의가 접수됐습니다. 내 문의에서 답변을 확인하세요.");
    if (data === "denied") return reply(403, "주문 상태를 다시 확인해 주세요.");
  } catch { /* A transport failure may follow a committed inquiry. */ }
  return reply(503, "처리 결과를 확인할 수 없습니다. 내 문의를 먼저 확인하세요.");
}
