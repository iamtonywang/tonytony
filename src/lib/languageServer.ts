import "server-only";
import { cookies } from "next/headers";
import type { Language } from "./language";

export async function getLanguage(): Promise<Language> {
  return (await cookies()).get("store_language")?.value === "ko" ? "ko" : "en";
}
