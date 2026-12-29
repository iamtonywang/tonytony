"use client";

import { useLanguage } from "@/lib/language";

import { useEffect, useState } from "react";

type Sdk = (key: string) => {
  payment(args: { customerKey: string }): { requestPayment(input: object): Promise<void> };
};
let loading: Promise<Sdk> | undefined;
function loadToss() {
  if (!loading) loading = new Promise<Sdk>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://js.tosspayments.com/v2/standard";
    script.onload = () => {
      const sdk = (window as Window & { TossPayments?: Sdk }).TossPayments;
      if (sdk) resolve(sdk);
      else reject(Error("sdk_unavailable"));
    };
    script.onerror = () => reject(Error("sdk_load"));
    document.head.appendChild(script);
  });
  return loading.catch(error => {
    loading = undefined;
    throw error;
  });
}

async function prepare(orderId: string) {
  const res = await fetch("/api/payments/prepare", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId }), signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.ok === true && data.orderId === orderId &&
    Number.isSafeInteger(data.amount) && data.amount > 0 &&
    typeof data.clientKey === "string" && data.clientKey && typeof data.customerKey === "string" && data.customerKey
    ? data : null;
}

export default function CardPayment({ orderId, resume = false }: { orderId: string; resume?: boolean }) {
  const ko = useLanguage() === "ko";
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState<string | null>(resume ? null : orderId);
  useEffect(() => {
    if (!resume) return;
    let active = true;
    // A pending order can already have a payment claim. Only the owner-scoped
    // prepare RPC can distinguish an unclaimed order. It never requests approval.
    prepare(orderId).catch(() => null).then(data => {
      if (active) setReady(data ? orderId : null);
    });
    return () => { active = false; };
  }, [orderId, resume]);
  if (ready !== orderId) return <p role="status">{ko ? "결제 상태 확인 중입니다. 다시 결제하지 말고 잠시 후 주문 내역을 확인해 주세요." : "We are checking your payment. Do not pay again. Check your orders shortly."}</p>;
  async function start() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const data = await prepare(orderId).catch(() => null);
      if (!data) {
        setReady(null);
        return;
      }
      const sdk = await loadToss();
      await sdk(data.clientKey).payment({ customerKey: data.customerKey }).requestPayment({
        method: "CARD", amount: { currency: "KRW", value: data.amount },
        orderId, orderName: (ko ? "TONYWANG 상품 구매" : "TONYWANG purchase"),
        successUrl: location.origin + "/payments/success", failUrl: location.origin + "/payments/fail",
      });
    } catch {
      setMessage((ko ? "결제창이 종료되었습니다. 주문 내역을 확인해 주세요." : "The payment window closed. Check your orders."));
    } finally { setBusy(false); }
  }
  return <div><button type="button" disabled={busy} onClick={start}>{ko ? "카드 결제" : "Pay by card"}</button>
    <p role="status">{message}</p></div>;
}
