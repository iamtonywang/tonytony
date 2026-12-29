import "server-only";
import { getAdminSession } from "./getAdminSession";

type Action = "price" | "inquiry" | "approve" | "reject" | "complete";

// U10: active administration alone does not assign a write capability.
const grants: Partial<Record<Action, readonly string[]>> = {};

export async function canWrite(action: Action) {
  const { isAdmin, adminRole } = await getAdminSession();
  return isAdmin && adminRole !== null && grants[action]?.includes(adminRole) === true;
}
