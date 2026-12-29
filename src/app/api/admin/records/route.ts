import { records } from "@/app/admin/_server/records";

const reply = (status: number, body: object = {}) => Response.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("sec-fetch-site") === "cross-site") return reply(403);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return reply(400);
  const { area, operation, page, id } = body;
  if (area !== "users" && area !== "orders" && area !== "refunds") return reply(400);
  let param: string;
  if (operation === "list") {
    if (!Number.isInteger(page) || page < 0 || page > 999999) return reply(400);
    param = String(page);
  } else if (operation === "detail") {
    if (typeof id !== "string" || !/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > BigInt("9223372036854775807"))
      return reply(400);
    param = id;
  } else return reply(400);
  const result = await records(area, operation, param);
  if (result.state === "ok" && result.data) return reply(200, result.data);
  return reply(result.state === "denied" ? 403 : result.state === "missing" ? 404 : 503);
}
