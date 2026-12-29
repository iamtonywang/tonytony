"use client";

import { useRef, useState } from "react";
import Fulfillment, { operation, statusText } from "@/components/Fulfillment";
import styles from "@/components/Fulfillment.module.css";

type Row = { orderNumber: string; orderStatus: string; refundStatus: string | null; orderedAt: string };

export default function Queue({initial=""}:{initial?:string}) {
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<Row[]>([]);
  const [number, setNumber] = useState(initial);
  const [message, setMessage] = useState("");
  const busy = useRef(false);
  async function load(next: number) {
    if (busy.current) return;
    busy.current = true;
    setMessage("조회 중…");
    try {
      const rows = await operation({ action: "queue", page: next });
      setItems(rows);
      setPage(next);
      setMessage(rows.length ? "" : "대상 주문이 없습니다.");
    } catch (e) {
      setItems([]);
      setMessage(e instanceof Error ? e.message : "조회 실패");
    } finally { busy.current = false; }
  }
  return <div className={styles.panel}>
    <form onSubmit={e => { e.preventDefault(); setNumber(String(new FormData(e.currentTarget).get("number")).trim()); }}>
      <label>주문번호<input required defaultValue={initial} name="number" pattern="ORD-[0-9]{13}-[A-Z0-9]{6}" /></label><button>주문 선택</button>
    </form>
    <button type="button" onClick={() => load(0)}>최근 주문 조회</button>
    <p role="status">{message}</p>
    {items.slice(0,20).map(row => <div key={row.orderNumber}>
      <button type="button" onClick={() => setNumber(row.orderNumber)}>{row.orderNumber}</button>
      {" "}{statusText(row.orderStatus)} · {row.refundStatus ? "환불 " + statusText(row.refundStatus) : "환불 없음"} · {new Date(row.orderedAt).toLocaleString("ko-KR")}
    </div>)}
    {page > 0 && <button type="button" onClick={() => load(page - 1)}>이전</button>}
    {items.length > 20 && <button type="button" onClick={() => load(page + 1)}>다음</button>}
    {number && <><h2>{number}</h2><Fulfillment key={number} orderNumber={number} admin onUpdate={detail => setItems(rows => rows.map(row =>
      row.orderNumber === number ? { ...row, orderStatus: detail.orderStatus, refundStatus: detail.refundStatus } : row))} /></>}
  </div>;
}
