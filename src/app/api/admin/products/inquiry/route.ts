// The unified board is the only administrative write path.
export async function POST() {
  return Response.json({ ok: false, message: "통합 게시판을 이용해 주세요." }, {
    status: 403, headers: { "Cache-Control": "private, no-store" },
  });
}
