"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Area } from "./_server/records";
import styles from "./records.module.css";

type Row = { id: string; label: string; at: string; status: string; amount: string | null; currency: string | null };
type Listing = { items: Row[]; more: boolean; details: boolean };
type Detail = { status: string; login?: string; phoneEnd?: string; number?: string; payment?: string;
  joined?: string; lastLogin?: string; ordered?: string; paid?: string; cancelled?: string;
  requested?: string; approved?: string; rejected?: string; completed?: string;
  amount?: string; currency?: string; subtotal?: string; discount?: string; shipping?: string | null;
  lines?: { name: string; quantity: number; amount: string }[] };
const titles = { users: "회원", orders: "주문", refunds: "환불" };
const states: Record<string, string> = { active: "활성", inactive: "비활성", blocked: "차단", suspended: "정지",
  pending: "대기", paid: "결제 완료", preparing: "배송 준비", shipped: "배송 중", completed: "완료",
  requested: "요청", approved: "승인", rejected: "거절", cancelled: "취소", refunded: "환불 완료",
  failed: "실패", success: "성공" };
const label = (s: string) => Object.hasOwn(states, s) ? states[s] : s;
const date = (s?: string) => s ? new Date(s).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "—";
const money = (amount?: string | null, currency?: string | null) => amount == null ? "—" :
  Number(amount).toLocaleString("ko-KR", { maximumFractionDigits: 2 }) + (currency === "KRW" ? "원" : " " + (currency || ""));

async function query(body: object) {
  const res = await fetch("/api/admin/records", {
    method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(res.status === 403 ? "조회 권한이 없습니다." :
    res.status === 404 ? "해당 내역을 찾을 수 없습니다." : "조회에 실패했습니다. 다시 시도해 주세요.");
  return res.json();
}

function Fields({ area, d }: { area: Area; d: Detail }) {
  return <div className={styles.detail}>
    <strong>{titles[area]} 상세 · {label(d.status)}</strong>
    {area === "users" ? <>
      <p>아이디 {d.login} · 연락처 끝 4자리 {d.phoneEnd || "—"}</p>
      <p>가입 {date(d.joined)} · 최근 로그인 {date(d.lastLogin)}</p>
    </> : <>
      <p>주문번호 {d.number}</p>
      {d.number && d.shipping!==null && /^ORD-[0-9]{13}-[A-Z0-9]{6}$/.test(d.number) &&
        <Link href={"/admin/fulfillment?order="+encodeURIComponent(d.number)}>배송·취소·반품 처리 →</Link>}
      {area === "orders" ? <>
        {d.shipping === null && <p>이전 주문 · 조회 전용입니다. 기존 결제 및 환불 내역을 대조해 문의를 처리하세요.</p>}
        <p>주문 {date(d.ordered)} · 결제 상태 {d.payment && label(d.payment)}</p>
        {d.lines?.map((line, i) => <p key={i}>{line.name} × {line.quantity} · {money(line.amount, d.currency)}</p>)}
        <p>상품 합계 {money(d.subtotal, d.currency)} · 할인 {money(d.discount, d.currency)} · 배송비 {money(d.shipping, d.currency)}</p>
        {d.paid && <p>결제 {date(d.paid)}</p>}
        {d.cancelled && <p>취소 {date(d.cancelled)}</p>}
      </> : <>
        <p>환불 요청 {date(d.requested)}</p>
        {d.approved && <p>승인 {date(d.approved)}</p>}
        {d.rejected && <p>거절 {date(d.rejected)}</p>}
      </>}
      {d.completed && <p>완료 {date(d.completed)}</p>}
      <strong>{area === "orders" ? "주문" : "환불"} 금액 {money(d.amount, d.currency)}</strong>
    </>}
  </div>;
}

export default function Records({ area }: { area: Area }) {
  const [page, setPage] = useState(0);
  const [tick, setTick] = useState(0);
  const [list, setList] = useState<Listing | null>(null);
  const [selected, setSelected] = useState<{ id: string; data: Detail } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let live = true;
    query({ area, operation: "list", page }).then(data => {
      if (live) setList(data);
    }).catch(e => { if (live) setNotice(e.message); });
    return () => { live = false; };
  }, [area, page, tick]);

  function load(next: number) {
    setList(null); setNotice(""); setSelected(null); setPage(next); setTick(t => t + 1);
  }
  async function show(id: string) {
    setSelected(null);
    if (selected?.id === id) return;
    setBusy(true);
    try { setSelected({ id, data: await query({ area, operation: "detail", id }) }); }
    catch (e) { setList(null); setNotice(e instanceof Error ? e.message : "상세 조회 실패"); }
    finally { setBusy(false); }
  }
  return <main className={styles.main}>
    <Link href="/admin">← 관리자 홈</Link>
    <div className={styles.bar}>
      <h1>{titles[area]} 조회</h1>
      <button disabled={busy} onClick={() => load(page)}>새로고침</button>
    </div>
    {area!=="users" && <Link href="/admin/fulfillment">배송·취소·반품 처리 목록 →</Link>}
    <p role="status">{notice || (busy || !list ? "조회 중입니다." : !list.items.length ? "표시할 내역이 없습니다." :
      "한 페이지에 최대 20건 · 한국 시간 기준")}</p>
    {list?.items.map(row => <article key={row.id}>
      <div className={styles.bar}>
        <div><strong>{row.label}</strong><p>{date(row.at)} · {label(row.status)}</p></div>
        {row.amount !== null && <strong>{money(row.amount, row.currency)}</strong>}
        {list.details && <button disabled={busy} aria-expanded={selected?.id === row.id}
          onClick={() => show(row.id)}>{selected?.id === row.id ? "닫기" : "상세 보기"}</button>}
      </div>
      {selected?.id === row.id && <Fields area={area} d={selected.data} />}
    </article>)}
    <div className={styles.bar}>
      <button disabled={busy || page === 0} onClick={() => load(page-1)}>이전</button>
      {page+1}
      <button disabled={busy || !list?.more || page >= 999999} onClick={() => load(page+1)}>다음</button>
    </div>
  </main>;
}
