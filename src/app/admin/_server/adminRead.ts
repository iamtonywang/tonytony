import "server-only";
import { getAdminSession } from "./getAdminSession";

type SensitiveRead = "users" | "orders" | "refunds" | "privateBoard";

// U10: dashboard entry grants no access to individual customer records.
const grants: Partial<Record<SensitiveRead, readonly string[]>> = {};

export async function canRead(action: SensitiveRead) {
  const { isAdmin, adminRole } = await getAdminSession();
  return isAdmin && adminRole !== null && grants[action]?.includes(adminRole) === true;
}
