import { cash } from "@/app/admin/_server/cash";

const reply = (status: number, body: object = {}) => Response.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});
const ref = (s: unknown) => typeof s === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(s);
const amount = (s: unknown) => typeof s === "string" && /^-?(0|[1-9]\d{0,12})$/.test(s);

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("sec-fetch-site") === "cross-site") return reply(403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(415);
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object") return reply(400);
  const { operation, batch, reference, page, lines } = input;
  let body;
  if (operation === "list" && Number.isInteger(page) && page >= 0 && page <= 999999) {
    body = { operation, page };
  } else if (ref(batch) && amount(input.amount)) {
    if (operation === "bank" && ref(reference)) {
      body = { operation, batch, reference, amount: input.amount };
    } else if (operation === "statement" && Array.isArray(lines) && lines.length && lines.length <= 500) {
      const rows = [];
      for (const row of lines) {
        if (!ref(row?.order) || !amount(row.gross) || !amount(row.fee)) return reply(400);
        rows.push({ order: row.order, gross: row.gross, fee: row.fee });
      }
      body = { operation, batch, amount: input.amount, lines: rows };
    }
  }
  if (!body) return reply(400);
  const result = await cash(body);
  const status = new Map([["ok",200],["invalid",400],["denied",403],["duplicate",409],
    ["mismatch",409],["missing",404]]).get(result.state) ?? 503;
  return reply(status, result);
}
