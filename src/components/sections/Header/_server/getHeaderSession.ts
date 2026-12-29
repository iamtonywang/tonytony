import "server-only";
import { getMemberSession } from "@/lib/memberSession";

export async function getHeaderSession() {
  const member = await getMemberSession();
  return { isLoggedIn: member.authenticated };
}
