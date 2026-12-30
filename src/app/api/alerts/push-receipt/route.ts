import { verifyPushReceipt } from "@/lib/alertTransport";

const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const url = new URL(req.url);
  if (process.env.VERCEL_ENV !== "production" || url.origin !== "https://www.iamtonywang.com" || url.search)
    return reply(404);
  if (req.headers.get("content-type") !== "text/plain" || !req.body ||
      Number(req.headers.get("content-length")) > 128) return reply(400);
  const reader = req.body.getReader();
  let ticket = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (ticket.length + value.byteLength > 128) {
        void reader.cancel().catch(() => {});
        return reply(400);
      }
      ticket += Buffer.from(value).toString("latin1");
    }
  } catch { return reply(400); }
  const receipt = verifyPushReceipt(ticket);
  if (!receipt) return reply(403);
  // A repeated event with the same nonce is the same observation, not another delivery.
  console.info("[owner-push-test]", receipt.event, receipt.nonce);
  return reply(204);
}
