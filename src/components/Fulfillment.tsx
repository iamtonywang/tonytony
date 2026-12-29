"use client";

import { useRef, useState } from "react";
import styles from "./Fulfillment.module.css";

const labels: Record<string, string> = {
  cancel: "결제 전 주문 취소", request: "출고 전 전액 취소 요청", return: "전체 반품 신청",
  prepare: "배송 준비", hold: "출고 보류", release: "보류 해제", ship: "택배사 인계", deliver: "배송 완료",
  accept_return: "반품 승인", collect: "회수 접수", receive: "반품 입고", inspect: "검수 기록",
  approve: "전액 환불 승인", reject: "요청 거절", refund: "전액 환불 실행", record: "결제사 환불 확인",
  restock: "판매 가능 재고 복원", pending: "대기", paid: "결제 완료", preparing: "배송 준비 중",
  shipped: "발송", completed: "완료", cancelled: "취소", refunded: "환불 완료", approved: "승인",
  requested: "접수", rejected: "거절", success: "승인 완료",
};

export function statusText(value: string | null) {
  if (!value) return "미확인";
  return labels[value] ?? ({ failed: "실패", ready: "준비 중", unpaid: "미결제", canceled: "취소", confirmed: "확정", card: "카드", processing: "처리 중" } as Record<string,string>)[value] ?? "상태 확인 필요";
}

type Snapshot = {
  version: number; orderStatus: string; paymentStatus: string; refundStatus: string | null;
  product: string; amount: number; quantity: number; actions: string[];
  destination: null | { name: string; phone: string; zip: string; address: string; detail: string | null };
  events: Array<{ action: string; at: string; carrier: string | null; tracking: string | null; reason: string | null }>;
};

export async function operation(body: object) {
  const response = await fetch("/api/fulfillment", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(40000), cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw Error(result.message || "최신 내역을 다시 조회해 주세요.");
  return result.detail;
}

export default function Fulfillment({ orderNumber, admin = false, onUpdate }: { orderNumber: string; admin?: boolean; onUpdate?: (detail: Snapshot) => void }) {
  const [detail, setDetail] = useState<Snapshot | null>(null);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const submission = useRef({ input: "", key: "" });
  const pickup = choice === "ship" || choice === "collect";
  const pending = detail?.events.at(-1)?.action === "refund";
  const title = (name: string) => name === "refund" && pending ? "결제사 결과 재조회" : labels[name] ?? name;
  async function refresh(form?: FormData) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (form && detail && detail.actions.includes(choice)) {
        const body = { orderNumber, action: choice, version: detail.version, reason: form.get("reason"),
          carrier: form.get("carrier"), tracking: form.get("tracking") };
        const input = JSON.stringify(body);
        if (submission.current.input !== input) submission.current = { input, key: crypto.randomUUID() };
        await operation({ ...body, key: submission.current.key });
        setNotice("처리 후 최신 내역입니다.");
      }
      setChoice("");
      const current = await operation({ orderNumber, action: admin ? "manage" : "view" });
      setDetail(current);
      onUpdate?.(current);
    } catch (e) {
      setChoice("");
      setDetail(null);
      setNotice(e instanceof Error ? e.message : "주문 내역을 다시 확인해 주세요.");
    } finally { lock.current = false; setBusy(false); }
  }

  return <section className={styles.panel}>
    <button disabled={busy} type="button" onClick={() => refresh()}>{busy ? "확인 중…" : detail ? "최신 내역 조회" : "취소 · 배송 · 반품 내역"}</button>
    <p role="status">{notice}</p>
    {detail && <>
      <h3>{detail.product} · {detail.quantity}개</h3>
      <p>주문 {statusText(detail.orderStatus)} · 결제 {statusText(detail.paymentStatus)} · {Number(detail.amount).toLocaleString("ko-KR")}원
        {detail.refundStatus && " · 환불 " + statusText(detail.refundStatus)}</p>
      {detail.destination && <address>{detail.destination.name} · {detail.destination.phone}<br />
        ({detail.destination.zip}) {detail.destination.address} {detail.destination.detail}</address>}
      {detail.events.length > 0 && <ol>{detail.events.map((event, i) => <li key={i}>
        <time dateTime={event.at}>{new Date(event.at).toLocaleString("ko-KR")}</time>
        <strong>{event.action === "refund" ? "환불 결과 확인 중" : labels[event.action]}</strong>
        {event.tracking && <span>{event.carrier} · {event.tracking}</span>}
        {event.reason && <span>{event.reason}</span>}
      </li>)}</ol>}
      {pending && <p>전액 환불 결과를 확인하고 있습니다. 중복 요청하지 마세요.</p>}
      {detail.actions.length > 0 ? <form key={choice} onSubmit={e => { e.preventDefault(); void refresh(new FormData(e.currentTarget)); }}>
        <label>처리 선택<select required disabled={busy} value={choice} onChange={e => setChoice(e.target.value)}>
          <option value="">작업을 선택하세요</option>
          {detail.actions.map(a => <option key={a} value={a}>{title(a)}</option>)}
        </select></label>
        {choice && <>
          {pickup && <><label>택배사<input required maxLength={60} name="carrier" /></label>
            <label>운송장 번호<input required maxLength={100} name="tracking" /></label></>}
          {choice !== "refund" && <label>{admin ? "처리 근거 또는 검수 결과" : "요청 사유"}<textarea name="reason" maxLength={500} required /></label>}
          <label><input type="checkbox" required /> 주문 전체에 대한 ‘{title(choice)}’ 처리를 확인합니다.</label>
          <button disabled={busy} type="submit">{title(choice)}</button>
        </>}
      </form> : <p>현재 가능한 추가 처리가 없습니다.</p>}
    </>}
  </section>;
}
