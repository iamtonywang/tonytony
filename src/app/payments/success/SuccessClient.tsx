"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export default function SuccessClient() {
  const [message, setMessage] = useState("결제 결과를 확인하고 있습니다.");
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("orderId");
    const paymentKey = params.get("paymentKey");
    const amount = params.get("amount");
    async function verify() {
      if (!orderId || !paymentKey || !amount || !/^[1-9]\d*$/.test(amount)) return "결제 확인 정보가 부족합니다.";
      const result = await fetch("/api/payments/confirm", {
        method: "POST", headers: { "Content-Type": "application/json" }, referrerPolicy: "no-referrer",
        body: JSON.stringify({ orderId, paymentKey, amount: Number(amount) }), signal: AbortSignal.timeout(25000),
      });
      const data = await result.json();
      if (result.ok && data.ok === true && data.orderId === orderId) return "결제가 완료되었습니다.";
      return data.message ?? "결제 결과를 확인할 수 없습니다. 다시 결제하지 마세요.";
    }
    verify().catch(() => "결제 결과 확인이 지연되고 있습니다. 다시 결제하지 마세요.")
      .then(value => { if (active) setMessage(value); });
    return () => { active = false; };
  }, []);
  return <section><h1>결제 확인</h1><p role="status">{message}</p><Link href="/mypage?tab=orders">주문 내역 확인</Link></section>;
}
