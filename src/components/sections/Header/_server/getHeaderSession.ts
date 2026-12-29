import "server-only";
import { getAdminSession } from "@/app/admin/_server/getAdminSession";

export async function getHeaderSession() {
  const { authenticated, isAdmin } = await getAdminSession();
  return { isLoggedIn: authenticated, isAdmin };
}
