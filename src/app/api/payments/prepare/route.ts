import { handlePayment } from "@/lib/tossPayment";

export async function POST(req: Request) {
  return handlePayment(req, "prepare");
}
