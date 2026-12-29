import { handleRecovery } from "@/lib/paymentRecovery";

export async function POST(req: Request) {
  return handleRecovery(req, "webhook");
}
