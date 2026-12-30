import "server-only";
import { headers } from "next/headers";

// Only optimize in-app navigations. Authorization stays in the session and RPC checks.
// Direct loads, speculative fetches and unknown contexts use the existing POST flow.
export async function allowInitialList(): Promise<boolean> {
  const h = await headers();
  return h.get("x-store-admin-navigation") === "1" &&
    h.get("sec-fetch-site") === "same-origin" && h.get("sec-fetch-dest") === "empty";
}
