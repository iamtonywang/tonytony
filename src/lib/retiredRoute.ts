// Historical records stay in the database. No request body or session is needed.
export function retiredRoute() {
  return Response.json({ ok: false, message: "서비스가 종료되었습니다." }, {
    status: 410,
    headers: { "Cache-Control": "no-store" },
  });
}
