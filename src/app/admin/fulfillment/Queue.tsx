"use client";
import { useLanguage } from "@/lib/language";

import { useRef, useState } from "react";
import Fulfillment, { operation, statusText } from "@/components/Fulfillment";
import styles from "@/components/Fulfillment.module.css";

type Row = { orderNumber: string; orderStatus: string; refundStatus: string | null; orderedAt: string; returnsPending?: boolean };

export default function Queue({initial=""}:{initial?:string}) {
  const lang = useLanguage();
  const ko = lang === "ko";
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<Row[]>([]);
  const [number, setNumber] = useState(initial);
  const [message, setMessage] = useState("");
  const busy = useRef(false);
  async function load(next: number) {
    if (busy.current) return;
    busy.current = true;
    setMessage((ko ? "조회 중…" : "Loading…"));
    try {
      const rows = await operation({ action: "queue", page: next }, lang);
      setItems(rows);
      setPage(next);
      setMessage(rows.length ? "" : (ko ? "대상 주문이 없습니다." : "No matching orders."));
    } catch (e) {
      setItems([]);
      setMessage(e instanceof Error ? e.message : (ko ? "조회 실패" : "Could not load orders."));
    } finally { busy.current = false; }
  }
  return <div className={styles.panel}>
    <form onSubmit={e => { e.preventDefault(); setNumber(String(new FormData(e.currentTarget).get("number")).trim()); }}>
      <label>{ko ? "주문번호" : "Order number"}<input required defaultValue={initial} name="number" pattern="ORD-[0-9]{13}-[A-Z0-9]{6}" /></label><button>{ko ? "주문 선택" : "Select order"}</button>
    </form>
    <button type="button" onClick={() => load(0)}>{ko ? "최근 주문 조회" : "Load recent orders"}</button>
    <p role="status">{message}</p>
    {items.slice(0,20).map(row => <div key={row.orderNumber}>
      <button type="button" onClick={() => setNumber(row.orderNumber)}>{row.orderNumber}</button>
      {row.returnsPending && <strong>{ko ? " · 반송 미완료" : " · Return shipment outstanding"}</strong>}
      {" "}{statusText(row.orderStatus, lang)} · {row.refundStatus ? (ko ? "환불" : "Refunds") + " " + statusText(row.refundStatus, lang) : (ko ? "환불 없음" : "No refund")} · {new Date(row.orderedAt).toLocaleString(ko ? "ko-KR" : "en-US")}
    </div>)}
    {page > 0 && <button type="button" onClick={() => load(page - 1)}>{ko ? "이전" : "Previous"}</button>}
    {items.length > 20 && <button type="button" onClick={() => load(page + 1)}>{ko ? "다음" : "Next"}</button>}
    {number && <><h2>{number}</h2><Fulfillment key={number} orderNumber={number} admin onUpdate={detail => setItems(rows => rows.map(row =>
      row.orderNumber === number ? { ...row, orderStatus: detail.orderStatus, refundStatus: detail.refundStatus, returnsPending: detail.returnsPending } : row))} /></>}
  </div>;
}
