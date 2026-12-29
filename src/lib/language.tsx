"use client";

import { createContext, useContext } from "react";

export type Language = "en" | "ko";
export const LanguageContext = createContext<Language>("en");
export function LanguageProvider({ value, children }: { value: Language; children: React.ReactNode }) {
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export function setLanguage(language: Language, refresh: () => void) {
  if (language !== "ko" && language !== "en") return;
  if (document.documentElement.lang === language) return;
  document.cookie = "store_language=" + language + "; Path=/; Max-Age=31536000; SameSite=Lax" +
    (location.protocol === "https:" ? "; Secure" : "");
  // Refresh server-rendered translations without discarding mounted form state.
  refresh();
}

export function Copy({en, ko}: Record<Language, string>) {
  return useLanguage() === "ko" ? ko : en;
}
