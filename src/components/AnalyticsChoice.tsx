"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { classifySource, consentSource, sourceCookie } from "@/lib/analytics";
import { useLanguage } from "@/lib/language";

export default function AnalyticsChoice() {
  const path = usePathname();
  const ko = useLanguage() === "ko";
  const previous = useRef(path);
  const first = useRef("direct");
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    // Keep only a category in memory until the visitor decides. No cross-tab ID.
    const { channel } = classifySource(new URLSearchParams(location.search), document.referrer);
    first.current = consentSource(document.cookie) ?? (channel === "internal" ? "direct" : channel);
  }, []);
  useEffect(() => {
    if (previous.current === path) return;
    previous.current = path;
    if (!/^\/(?:|why|board|terms|ourwork|privacy|mypage|login|signup|products|(?:products|purchase)\/[a-z0-9-]+)\/?$/.test(path)) return;
    const slug = /^\/products\/([a-z0-9-]+)\/?$/.exec(path)?.[1];
    void fetch("/api/analytics/view", { method:"POST", credentials:"omit", referrerPolicy:"origin",
      headers: { "x-store-view":slug || "page" }, cache:"no-store", signal:AbortSignal.timeout(4000) }).catch(() => {});
  }, [path]);
  if (path.startsWith("/admin")) return null;
  function choose(accept: boolean) {
    try {
      document.cookie = sourceCookie + "=" + (accept ? first.current : "") +
        "; Path=/; Secure; SameSite=Lax; Max-Age=" + (accept ? 1800 : 0);
      const current = !!consentSource(document.cookie);
      setEnabled(current);
      setError(current !== accept);
    } catch { setError(true); }
  }
  return <details style={{ maxWidth: 860, margin:"1rem auto", padding:"0 1rem" }}
    onToggle={event => { if (event.currentTarget.open) setEnabled(!!consentSource(document.cookie)); }}>
    <summary style={{cursor:"pointer"}}>{ko ? "유입 경로 분석 설정 (선택)" : "Optional traffic attribution"}</summary>
    <p>{ko ? "동의하면 30분간 이 브라우저에 유입 채널을 저장합니다. 가입은 채널별 건수만 세고, 주문에는 채널을 연결해 결제·환불 성과를 분석합니다. 거절해도 구매할 수 있습니다." :
      "If you agree, we remember the channel for 30 minutes, count sign-ups by channel and associate the channel with orders to analyse payments and refunds. You can shop without agreeing."}</p>
    <a href="/privacy#storage">{ko ? "보관 및 철회 안내" : "Retention and withdrawal"}</a>
    <p role="status">{error ? (ko ? "쿠키 설정을 확인해 주세요." : "Check your cookie settings.") :
      enabled ? (ko ? "동의함" : "Enabled") : (ko ? "사용 안 함" : "Off")}</p>
    <button type="button" onClick={() => choose(true)}>{ko ? "동의" : "Agree"}</button>{" "}
    <button type="button" onClick={() => choose(false)}>{ko ? "거절 또는 철회" : "Decline or withdraw"}</button>
  </details>;
}
