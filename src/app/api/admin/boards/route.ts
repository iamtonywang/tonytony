import { boardCall } from "@/app/admin/_server/boardAccess";

const reply = (status: number, body: object = {}) => Response.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});

export async function POST(req: Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin || req.headers.get("sec-fetch-site") === "cross-site")
    return reply(403);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return reply(400);
  const { action, kind, page, id, version, value } = body;
  if (kind !== "inquiry" && kind !== "review") return reply(400);
  let payload: object;
  if (action === "list") {
    if (!Number.isInteger(page) || page < 0 || page > 99999) return reply(400);
    payload = { page };
  } else {
    if (typeof id !== "string" || !/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > BigInt("9223372036854775807"))
      return reply(400);
    if (action === "history") payload = { id };
    else {
      if (action !== "hide" && !(kind === "inquiry" && action === "answer")) return reply(400);
      if (typeof version !== "string" || !/^\d{1,10}$/.test(version) ||
        typeof value !== "string" || !value.trim() || value.length > (action === "answer" ? 4000 : 300))
        return reply(400);
      payload = { id, version, value: value.trim() };
    }
  }
  const result = await boardCall(kind, action, payload);
  if (result.state === "ok") return reply(200, result);
  return reply(result.state === "denied" ? 403 : result.state === "conflict" ? 409 : 503);
}
