"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/language";
import styles from "../status.module.css";

export default function SuccessClient() {
  const ko = useLanguage() === "ko";
  type Message = { ko: string; en: string };
  const [message, setMessage] = useState<Message>({ ko: "결제 결과를 확인하고 있습니다.", en: "Checking your payment…" });
  const pending = useRef<Promise<Message> | null>(null);
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("orderId");
    const paymentKey = params.get("paymentKey");
    const amount = params.get("amount");
    async function verify() {
      if (!orderId || !paymentKey || !amount || !/^[1-9]\d*$/.test(amount))
        return { ko: "결제 확인 정보가 부족합니다.", en: "Some information needed to verify payment is missing." };
      const result = await fetch("/api/payments/confirm", {
        method: "POST", headers: { "Content-Type": "application/json" }, referrerPolicy: "no-referrer",
        body: JSON.stringify({ orderId, paymentKey, amount: Number(amount) }), signal: AbortSignal.timeout(25000),
      });
      const data = await result.json();
      if (result.ok && data.ok === true && data.orderId === orderId)
        return { ko: "결제가 완료되었습니다.", en: "Your payment is complete." };
      return {
        ko: typeof data.message === "string" ? data.message : "결제 결과를 확인할 수 없습니다. 다시 결제하지 마세요.",
        en: result.status === 401 ? "Sign in and check your orders before trying to pay again."
          : data.code === "payments_not_ready" ? "Payments are currently unavailable. Check your orders."
          : "We could not verify your payment. Do not pay again. Check your orders.",
      };
    }
    // A language refresh or a replay of this effect must not submit the confirmation twice.
    pending.current ??= verify().catch(() => ({
      ko: "결제 결과 확인이 지연되고 있습니다. 다시 결제하지 마세요.",
      en: "Payment verification is taking longer than expected. Do not pay again.",
    }));
    pending.current.then(value => { if (active) setMessage(value); });
    return () => { active = false; };
  }, []);
  return <section className={styles.status}>
    <h1>{ko ? "결제 확인" : "Payment status"}</h1>
    <p role="status">{ko ? message.ko : message.en}</p>
    <Link href="/mypage?tab=orders">{ko ? "주문 내역 확인" : "View orders"}</Link>
  </section>;
}
