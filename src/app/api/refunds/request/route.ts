import { fulfill } from "@/lib/fulfillment";

export async function POST(req: Request) {
  return fulfill(req, "request");
}
