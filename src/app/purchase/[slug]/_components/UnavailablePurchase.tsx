"use client";

import { releaseConfirmedRequest } from "@/lib/checkoutSession";

import { useLanguage } from "@/lib/language";

import { useState } from "react";
import styles from "@/app/payments/status.module.css";

export default function UnavailablePurchase({ slug }: { slug: string }) {
  const ko = useLanguage() === "ko";
  const [message, setMessage] = useState("");
  const check = async () => {
    try {
      const slot = "checkout.v1:" + slug;
      const key = sessionStorage.getItem(slot);
      if (!key) {
        setMessage((ko ? "이 탭에 저장된 요청이 없습니다. 마이페이지에서 주문 내역을 확인해 주세요." : "No request is saved in this tab. Check your orders on My Page."));
        return;
      }
      const response = await fetch("/api/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status", key }), signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      setMessage(response.ok && result?.ok === true && result.state === "committed" &&
        releaseConfirmedRequest(slot, key, result.orderNumber)
        ? (ko ? "접수된 주문번호 " : "Order received · ") + result.orderNumber
        : (ko ? "접수 여부를 확인하지 못했습니다. 마이페이지에서 확인해 주세요." : "We could not verify your order. Check My Page."));
    } catch {
      setMessage((ko ? "조회에 실패했습니다. 다시 시도해 주세요." : "We could not retrieve the order. Please try again."));
    }
  };
  return (
    <section className={styles.status}>
      <p>{ko ? "현재 구매할 수 없는 상품입니다." : "This item is currently unavailable."}</p>
      <a href="/mypage?tab=orders">{ko ? "마이페이지 주문 내역 확인 →" : "View my orders →"}</a>
      <button type="button" onClick={check}>{ko ? "이전 주문 결과 확인" : "Check a previous order"}</button>
      <p role="status">{message}</p>
    </section>
  );
}
