"use client";

import { useState } from "react";

export default function UnavailablePurchase({ slug }: { slug: string }) {
  const [message, setMessage] = useState("");
  const check = async () => {
    try {
      const key = sessionStorage.getItem("checkout.v1:" + slug);
      if (!key) {
        setMessage("이 탭에 저장된 요청이 없습니다. 마이페이지에서 주문 내역을 확인해 주세요.");
        return;
      }
      const response = await fetch("/api/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status", key }), signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      setMessage(response.ok && result.state === "committed"
        ? "접수된 주문번호 " + result.orderNumber
        : "접수 여부를 확인하지 못했습니다. 마이페이지에서 확인해 주세요.");
    } catch {
      setMessage("조회에 실패했습니다. 다시 시도해 주세요.");
    }
  };
  return (
    <section>
      <p>현재 구매할 수 없는 상품입니다.</p>
      <a href="/mypage?tab=orders">마이페이지 주문 내역 확인 →</a>
      <button type="button" onClick={check}>이전 주문 결과 확인</button>
      <p role="status">{message}</p>
    </section>
  );
}
