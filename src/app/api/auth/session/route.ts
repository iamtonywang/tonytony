import { getMemberSession } from "@/lib/memberSession";

export async function GET() {
  const { authenticated } = await getMemberSession();
  return Response.json({ authenticated }, { headers: { "Cache-Control": "private, no-store" } });
}
