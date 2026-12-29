"use client";

import { releaseConfirmedRequest } from "@/lib/checkoutSession";

import { useLanguage } from "@/lib/language";

import { useCallback, useRef, useState } from "react";
import type { PurchasePageAggregateData } from "../types";
import ProductSummarySection from "./ProductSummarySection";
import ReceiverInfoSection from "./ReceiverInfoSection";
import CardPayment from "./CardPayment";
import BuyerInfoSection from "./BuyerInfoSection";
import AddressSection from "./AddressSection";
import PaymentMethodSection from "./PaymentMethodSection";
import PurchaseSubmitSection from "./PurchaseSubmitSection";
import OrderNoticeSection from "./OrderNoticeSection";
import styles from "./PurchasePageClient.module.css";

function lineAmount(unit: string, quantity: number) {
  const [won, fraction = ""] = unit.split(".");
  const amount = BigInt(won + fraction.padEnd(2, "0")) * BigInt(quantity);
  const decimal = amount % BigInt(100);
  return (amount / BigInt(100)).toLocaleString("ko-KR")
    + (decimal ? "." + String(decimal).padStart(2, "0") : "");
}

type Props = {
  paymentReady: boolean;
  aggregateData: PurchasePageAggregateData;
};

export default function PurchasePageClient({ aggregateData, paymentReady }: Props) {
  const ko = useLanguage() === "ko";
  const unit = ko ? "원" : " KRW";
  const [quantity, setQuantity] = useState<number>(1);
  const [buyerName, setBuyerName] = useState<string>(aggregateData.buyerDefaults?.name ?? "");
  const [buyerPhone, setBuyerPhone] = useState<string>(aggregateData.buyerDefaults?.phone ?? "");
  const [buyerEmail, setBuyerEmail] = useState<string>(aggregateData.buyerDefaults?.email ?? "");
  const [receiver, setReceiver] = useState({
    receiverName: aggregateData.receiverDefaults?.name ?? "",
    receiverPhone: aggregateData.receiverDefaults?.phone ?? "",
    receiverEmail: aggregateData.receiverDefaults?.email ?? "",
  });
  const [zipcode, setZipcode] = useState<string>(aggregateData.addressDefaults?.zipcode ?? "");
  const [address1, setAddress1] = useState<string>(aggregateData.addressDefaults?.address1 ?? "");
  const [address2, setAddress2] = useState<string>(aggregateData.addressDefaults?.address2 ?? "");
  const [paymentMethod, setPaymentMethod] = useState<string>("");
  const [agreeToTerms, setAgreeToTerms] = useState<boolean>(false);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const handleBuyerChange = (field: "buyerName" | "buyerPhone" | "buyerEmail", value: string) => {
    if (field === "buyerName") setBuyerName(value);
    if (field === "buyerPhone") setBuyerPhone(value);
    if (field === "buyerEmail") setBuyerEmail(value);
  };

  const [matched, setMatched] = useState(false);
  const handleAddressLookupResult = useCallback((nextZipcode: string, nextAddress1: string) => {
    if (nextZipcode !== zipcode || nextAddress1 !== address1) setAddress2("");
    setZipcode(nextZipcode);
    setAddress1(nextAddress1);
    setMatched(true);
  }, [zipcode, address1]);

  const handlePaymentChange = (field: "paymentMethod", value: string) => {
    if (field === "paymentMethod") setPaymentMethod(value);
  };

  const busy = useRef(false);
  const confirmed = useRef<{ key: string; input: string } | null>(null);
  const [accepted, setAccepted] = useState<null | {
    discount: string; shipping: string; total: string; currency: string; revision: string;
    terms?: {
      shipping: number; freeAt: number; base: number; extra: number;
      returnFee: number; exchangeFee: number; delivery: string; returns: string; returnAddress: string;
    };
  }>(null);
  const [orderId, setOrderId] = useState("");
  const complete = Boolean(orderId);
  const [uncertain, setUncertain] = useState(false);
  const keySlot = "checkout.v1:" + aggregateData.offer.slug;

  const onSubmitClick = async () => {
    if (busy.current || complete) return;
    busy.current = true;
    setIsSubmitting(true);
    setSubmitMessage(null);
    let checking = uncertain;
    try {
      const previous = sessionStorage.getItem(keySlot);
      if (uncertain && !previous) {
        setSubmitMessage((ko ? "저장된 요청 키가 없습니다. 마이페이지에서 접수 여부를 확인해 주세요." : "No request ID was saved. Check My Page to see whether your order went through."));
        return;
      }
      const key = previous ?? crypto.randomUUID();
      const send = async (request: object) => {
        const res = await fetch("/api/orders", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request), signal: AbortSignal.timeout(20000),
        });
        const result = await res.json();
        if (res.status === 401) {
          setSubmitMessage((ko ? "로그인 후 주문 내역을 확인해 주세요." : "Sign in to view your orders."));
          return null;
        }
        if (!res.ok || result?.ok !== true) {
          setSubmitMessage(ko ? result?.message ?? "주문 결과를 확인할 수 없습니다."
            : res.status === 400 ? "Check your item, quantity, contact details, postal code, address, payment method and agreement to the terms."
            : res.status === 409 ? "The order or sale terms changed. Check your orders and review the updated total."
            : "We could not confirm your order. Check your order history before trying again.");
          return null;
        }
        return result;
      };
      const finish = (number: string) => {
        if (!releaseConfirmedRequest(keySlot, key, number)) throw Error("invalid receipt");
        setOrderId(number);
        setSubmitMessage((ko ? "접수된 주문번호 " : "Order received · ") + number + (ko ? " · 결제 대기" : " · Awaiting payment"));
      };
      // A lost response must be reconciled before a fresh quote, including after reload.
      if (previous) {
        checking = true;
        const prior = await send({ action: "status", key });
        if (!prior) { setUncertain(true); return; }
        if (prior.state === "committed") return finish(prior.orderNumber);
        if (prior.state !== "missing") throw Error("pending");
        setUncertain(false);
        if (uncertain) {
          setAccepted(null);
          setSubmitMessage((ko ? "접수된 주문이 없습니다. 금액을 다시 확인해 주세요." : "No order was received. Check the total again."));
          return;
        }
      }
      checking = false;
      if (!matched) {
        setSubmitMessage((ko ? "우편번호 찾기에서 배송지를 선택한 뒤 금액을 확인해 주세요." : "Use postal code lookup to select a shipping address before checking the total."));
        return;
      }
      const input = {
        ...aggregateData.offer, ...receiver, quantity, buyerName, buyerPhone, buyerEmail,
        zipcode, address1, address2, paymentMethod, agreeToTerms,
      };
      if (accepted && (confirmed.current?.key !== previous || confirmed.current?.input !== JSON.stringify(input))) {
        setAccepted(null);
        setSubmitMessage((ko ? "입력 내용이 변경되었습니다. 금액을 다시 확인해 주세요." : "Your details changed. Check the total again."));
        return;
      }
      if (accepted) {
        checking = true;
        sessionStorage.setItem(keySlot, key);
        setUncertain(true);
      }
      const result = await send(accepted
        ? { action: "submit", key, ...input, accepted }
        : { action: "quote", key, ...input });
      if (!result) {
        setAccepted(null);
        return;
      }
      if (result.state === "committed") return finish(result.orderNumber);
      if (result.state !== "quoted") throw Error("invalid");
      sessionStorage.setItem(keySlot, key);
      confirmed.current = { key, input: JSON.stringify(input) };
      setUncertain(false);
      setAccepted(result.quote);
    } catch {
      setUncertain(checking);
      setAccepted(null);
      setSubmitMessage(checking ? (ko ? "주문 결과를 확인하지 못했습니다. 같은 탭에서 다시 확인해 주세요." : "We could not confirm the order. Check again in this tab.") : (ko ? "견적을 받지 못했습니다. 금액을 다시 확인해 주세요." : "We could not calculate the total. Please check again."));
    } finally {
      busy.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.inner}>
        <div className={styles.headerText}>
          <h1 className={styles.brand}>TONYWANG</h1>
          <p className={styles.sub}>{ko ? "식물세포 유전자 단백질 연구소" : "Plant Cell Genetic Protein Laboratory"}</p>
          <p className={styles.sub}>{ko ? "분자 생명공학" : "Molecular Bio-Bio Technology"}</p>
          <p className={styles.desc}>{ko ? "친구가 되어 주셔서 감사합니다. 늘 행복하시길 바랍니다." : "Hi, I wish you all the best for being my friend"}</p>
        </div>

        <ProductSummarySection
          product={aggregateData.product}
          purchasableStatus={aggregateData.purchasableStatus ?? undefined}
        />

        <fieldset disabled={isSubmitting || !!accepted || complete} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <BuyerInfoSection
          buyerName={buyerName}
          buyerPhone={buyerPhone}
          buyerEmail={buyerEmail}
          onChange={handleBuyerChange}
        />

        <ReceiverInfoSection
          {...receiver}
          onChange={(field, value) => setReceiver(current => ({ ...current, [field]: value }))}
        />
        <AddressSection
          zipcode={zipcode}
          address1={address1}
          address2={address2}
          onDetail={setAddress2}
          matched={matched}
          disabled={isSubmitting || !!accepted || complete}
          onLookupResult={handleAddressLookupResult}
        />

        <section className={styles.section}>
          <h2 className={styles.title}>{ko ? "수량" : "Quantity"}</h2>
          {Number.isInteger(quantity) && quantity > 0 && quantity <= 2147483647 && (
            <p>{ko ? "상품 소계" : "Subtotal"} {lineAmount(aggregateData.offer.unit, quantity)}{unit}</p>
          )}
          <div className={styles.quantityWrap}>
            <input
              type="number"
              min={1}
              step={1}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className={styles.quantityInput}
            />
          </div>
        </section>

        {paymentReady ? <PaymentMethodSection paymentMethod={paymentMethod} onChange={handlePaymentChange} /> : <p role="status">{ko ? "카드 결제 준비 중입니다. 현재 결제할 수 없습니다." : "Card payments are not yet available."}</p>}

        </fieldset>
        {accepted && !complete && (
          <section aria-live="polite" className={styles.section}>
            <p>{ko ? "주문 할인" : "Discount"} {accepted.discount}{unit} · {ko ? "배송비" : "Shipping"} {accepted.shipping}{unit}</p>
            {accepted.terms && (
              <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.65, marginBlock: 12 }}>
                <p>{ko ? "기본 배송비" : "Base shipping"} {accepted.terms.base.toLocaleString("ko-KR")}{unit} · {ko ? "지역 추가비" : "Regional surcharge"} {accepted.terms.extra.toLocaleString("ko-KR")}{unit}</p>
                {accepted.terms.freeAt > 0 && (
                  <p>{ko ? "할인 후 상품 금액이" : "Base shipping is free for discounted subtotals of"} {accepted.terms.freeAt.toLocaleString("ko-KR")}{unit}{ko ? " 이상이면 기본 배송비가 면제됩니다. 지역 추가비는 별도입니다." : " or more. Regional surcharges still apply."}</p>
                )}
                <p>{accepted.terms.delivery}</p>
                <p>{ko ? "반품비" : "Return shipping"} {accepted.terms.returnFee.toLocaleString("ko-KR")}{unit} · {ko ? "교환비" : "Exchange fee"} {accepted.terms.exchangeFee.toLocaleString("ko-KR")}{unit}</p>
                <p>{ko ? "반품지" : "Return address"} {accepted.terms.returnAddress}</p>
                <p>{accepted.terms.returns}</p>
              </div>
            )}
            <strong>{ko ? "최종 결제 예정액" : "Total due"} {accepted.total}{unit}</strong>
            <button type="button" disabled={isSubmitting} onClick={() => setAccepted(null)}>{ko ? "내용 변경" : "Edit order"}</button>
          </section>
        )}
        <PurchaseSubmitSection
          isSubmitting={isSubmitting}
          submitMessage={submitMessage}
          locked={complete || !!accepted}
          complete={complete}
          label={uncertain ? (ko ? "주문 결과 확인" : "Check order status") : accepted ? (ko ? "주문 접수" : "Place order") : (ko ? "최종 금액 확인" : "Check final total")}
          agreeToTerms={agreeToTerms}
          onAgreeChange={(v) => setAgreeToTerms(v)}
          onSubmitClick={onSubmitClick}
        />

        {orderId && <>{paymentReady && <CardPayment orderId={orderId} />}<a href="/mypage?tab=orders">{ko ? "주문 및 결제 상태 확인 →" : "Check order and payment status →"}</a></>}
        <OrderNoticeSection />
      </div>
    </div>
  );
}
