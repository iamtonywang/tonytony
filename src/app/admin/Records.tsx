"use client";
import { useLanguage } from "@/lib/language";
import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import type { Area, Listing } from "./_server/records";
import styles from "./records.module.css";

type Detail = { status: string; login?: string; phoneEnd?: string; number?: string; payment?: string;
  joined?: string; lastLogin?: string; ordered?: string; paid?: string; cancelled?: string;
  requested?: string; approved?: string; rejected?: string; completed?: string;
  amount?: string; currency?: string; subtotal?: string; discount?: string; shipping?: string | null;
  lines?: { name: string; quantity: number; amount: string }[] };
function recordLabels(ko: boolean) {
  const titles = { users: (ko ? "회원" : "Members"), orders: (ko ? "주문" : "Orders"), refunds: (ko ? "환불" : "Refunds") };
  const states: Record<string, string> = { active: (ko ? "활성" : "Active"), inactive: (ko ? "비활성" : "Inactive"), blocked: (ko ? "차단" : "Blocked"), suspended: (ko ? "정지" : "Suspended"),
    pending: (ko ? "대기" : "Pending"), paid: (ko ? "결제 완료" : "Paid"), preparing: (ko ? "배송 준비" : "Preparing shipment"), shipped: (ko ? "배송 중" : "In transit"), completed: (ko ? "완료" : "Completed"),
    requested: (ko ? "요청" : "Requested"), approved: (ko ? "승인" : "Approved"), rejected: (ko ? "거절" : "Rejected"), cancelled: (ko ? "취소" : "Canceled"), refunded: (ko ? "환불 완료" : "Refunded"),
    failed: (ko ? "실패" : "Failed"), success: (ko ? "성공" : "Successful") };
  const label = (s: string) => Object.hasOwn(states, s) ? states[s] : s;
  const date = (s?: string) => s ? new Date(s).toLocaleString(ko ? "ko-KR" : "en-US", { timeZone: "Asia/Seoul" }) : "—";
  const money = (amount?: string | null, currency?: string | null) => amount == null ? "—" :
    Number(amount).toLocaleString(ko ? "ko-KR" : "en-US", { maximumFractionDigits: 2 }) + (currency === "KRW" ? (ko ? "원" : " KRW") : " " + (currency || ""));
  return { titles, label, date, money };
}

async function query(ko: boolean, body: object) {
  const res = await fetch("/api/admin/records", {
    method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(res.status === 403 ? (ko ? "조회 권한이 없습니다." : "You do not have access to these records.") :
    res.status === 404 ? (ko ? "해당 내역을 찾을 수 없습니다." : "Record not found.") : (ko ? "조회에 실패했습니다. 다시 시도해 주세요." : "Could not load records. Please try again."));
  return res.json();
}

function Fields({ area, d }: { area: Area; d: Detail }) {
  const ko = useLanguage() === "ko";
  const {titles, label, date, money} = recordLabels(ko);
  return <div className={styles.detail}>
    <strong>{titles[area]} {ko ? "상세 ·" : "Details ·"} {label(d.status)}</strong>
    {area === "users" ? <>
      <p>{ko ? "아이디" : "Login ID"} {d.login} {ko ? "· 연락처 끝 4자리" : "· Last four phone digits"} {d.phoneEnd || "—"}</p>
      <p>{ko ? "가입" : "Joined"} {date(d.joined)} {ko ? "· 최근 로그인" : "· Last login"} {date(d.lastLogin)}</p>
    </> : <>
      <p>{ko ? "주문번호" : "Order number"} {d.number}</p>
      {d.number && d.shipping!==null && /^ORD-[0-9]{13}-[A-Z0-9]{6}$/.test(d.number) &&
        <Link prefetch={false} href={"/admin/fulfillment?order="+encodeURIComponent(d.number)}>{ko ? "배송·취소·반품 처리 →" : "Manage shipping, cancellations and returns →"}</Link>}
      {area === "orders" ? <>
        {d.shipping === null && <p>{ko ? "이전 주문 · 조회 전용입니다. 기존 결제 및 환불 내역을 대조해 문의를 처리하세요." : "Legacy order. Review the original payment and refund history when handling inquiries. This record is read-only."}</p>}
        <p>{ko ? "주문" : "Orders"} {date(d.ordered)} {ko ? "· 결제 상태" : "· Payment status"} {d.payment && label(d.payment)}</p>
        {d.lines?.map((line, i) => <p key={i}>{line.name} × {line.quantity} · {money(line.amount, d.currency)}</p>)}
        <p>{ko ? "상품 합계" : "Subtotal"} {money(d.subtotal, d.currency)} {ko ? "· 할인" : "· Discount"} {money(d.discount, d.currency)} {ko ? "· 배송비" : "· Shipping"} {money(d.shipping, d.currency)}</p>
        {d.paid && <p>{ko ? "결제" : "Payment"} {date(d.paid)}</p>}
        {d.cancelled && <p>{ko ? "취소" : "Canceled"} {date(d.cancelled)}</p>}
      </> : <>
        <p>{ko ? "환불 요청" : "Refund requested"} {date(d.requested)}</p>
        {d.approved && <p>{ko ? "승인" : "Approved"} {date(d.approved)}</p>}
        {d.rejected && <p>{ko ? "거절" : "Rejected"} {date(d.rejected)}</p>}
      </>}
      {d.completed && <p>{ko ? "완료" : "Completed"} {date(d.completed)}</p>}
      <strong>{area === "orders" ? (ko ? "주문" : "Orders") : (ko ? "환불" : "Refunds")} {ko ? "금액" : "Amount"} {money(d.amount, d.currency)}</strong>
    </>}
  </div>;
}

export default function Records({ area, initial }: { area: Area; initial: Listing | null }) {
  const ko = useLanguage() === "ko";
  const {titles, label, date, money} = recordLabels(ko);
  const [page, setPage] = useState(0);
  const [tick, setTick] = useState(0);
  const [fetched, setList] = useState<Listing | null>(null);
  const [selected, setSelected] = useState<{ id: string; data: Detail } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const fetchList = useEffectEvent((area: Area, page: number) => query(ko, { area, operation: "list", page }));
  const seeded = initial !== null;
  const list = tick === 0 && initial && !notice ? initial : fetched;
  useEffect(() => {
    // The first page already passed the list RPC's permission and audit checks.
    // A later return to page zero must fetch fresh rows, just like Refresh.
    if (seeded && tick === 0) return;
    let live = true;
    fetchList(area, page).then(data => {
      if (live) setList(data);
    }).catch(e => { if (live) setNotice(e.message); });
    return () => { live = false; };
  }, [area, page, tick, seeded]);

  function load(next: number) {
    setList(null); setNotice(""); setSelected(null); setPage(next); setTick(t => t + 1);
  }
  async function show(id: string) {
    setSelected(null);
    if (selected?.id === id) return;
    setBusy(true);
    try { setSelected({ id, data: await query(ko, { area, operation: "detail", id }) }); }
    catch (e) { setList(null); setNotice(e instanceof Error ? e.message : (ko ? "상세 조회 실패" : "Could not load details.")); }
    finally { setBusy(false); }
  }
  return <main data-ready28={list ? area : undefined} className={styles.main}>
    <Link prefetch={false} href="/admin">{ko ? "← 관리자 홈" : "← Dashboard"}</Link>
    <div className={styles.bar}>
      <h1>{titles[area]} {ko ? "조회" : "Records"}</h1>
      <button disabled={busy} onClick={() => load(page)}>{ko ? "새로고침" : "Refresh"}</button>
    </div>
    {area!=="users" && <Link prefetch={false} href="/admin/fulfillment">{ko ? "배송·취소·반품 처리 목록 →" : "Manage shipments, cancellations and returns →"}</Link>}
    <p role="status">{notice || (busy || !list ? (ko ? "조회 중입니다." : "Loading…") : !list.items.length ? (ko ? "표시할 내역이 없습니다." : "No records to display.") :
      (ko ? "한 페이지에 최대 20건 · 한국 시간 기준" : "Up to 20 records per page · Korean Standard Time"))}</p>
    {list?.items.map(row => <article key={row.id}>
      <div className={styles.bar}>
        <div><strong>{row.label}</strong><p>{date(row.at)} · {label(row.status)}</p></div>
        {row.amount !== null && <strong>{money(row.amount, row.currency)}</strong>}
        {list.details && <button disabled={busy} aria-expanded={selected?.id === row.id}
          onClick={() => show(row.id)}>{selected?.id === row.id ? (ko ? "닫기" : "Close") : (ko ? "상세 보기" : "View details")}</button>}
      </div>
      {list.details && selected?.id === row.id && <Fields area={area} d={selected.data} />}
    </article>)}
    <div className={styles.bar}>
      <button disabled={busy || page === 0} onClick={() => load(page-1)}>{ko ? "이전" : "Previous"}</button>
      {page+1}
      <button disabled={busy || !list?.more || page >= 999999} onClick={() => load(page+1)}>{ko ? "다음" : "Next"}</button>
    </div>
  </main>;
}
