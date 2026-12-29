import { handleRecovery } from "@/lib/paymentRecovery";

export const maxDuration = 60;

export async function GET(req: Request) {
  return handleRecovery(req, "scan");
}
