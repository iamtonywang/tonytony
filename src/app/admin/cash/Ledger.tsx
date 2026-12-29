"use client";
import { useEffect, useState, type FormEvent } from "react";
import styles from "../records.module.css";

type Line = { order: string; gross: number; fee: number };
type Batch = { ref: string; reference: string | null; recorded: string; lines: Line[];
  expected: number; received: number | null; gross: number; fee: number; net: number;
  statementGap: number; bankGap: number | null; status: "difference" | "waiting" | "matched" };
type Report = { batches: Batch[]; missing: { order: string; amount: number }[];
  alerts: {order:string; local:string; hint:string|null; observed:string|null; checked_at:string|null; unclaimed:boolean}[];
  issues: { batch: string; reference?: string; recorded: string; result: string;
    amount: number; lines?: {order: string; gross: string; fee: string}[] }[] };
const won = (n: number | null) => n == null ? "미입금" : n.toLocaleString("ko-KR") + "원";
const labels = { difference: "차액 발생", waiting: "미입금", matched: "일치" };
const messages = new Map([["duplicate","이미 등록된 명세·거래 또는 입금입니다."],
  ["mismatch","주문과 PG 승인·취소 금액 또는 상태가 다릅니다."],["missing","지급명세를 먼저 등록하세요."],
  ["denied","권한이 없습니다."],["invalid","입력 형식을 확인하세요."]]);

async function send(body: object) {
  const res = await fetch("/api/admin/cash", { method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify(body), cache:"no-store" });
  const result = await res.json();
  if (!res.ok) throw Error(messages.get(result.state) ?? (res.status === 400 ? messages.get("invalid") : "처리 결과를 확인할 수 없습니다. 목록을 다시 조회하세요."));
  return result.data;
}
export default function Ledger() {
  const [report,setReport] = useState<Report>();
  const [page,setPage] = useState(0);
  const [busy,setBusy] = useState(true);
  const [message,setMessage] = useState("");
  async function load(index: number, notice = "") {
    setBusy(true); setReport(undefined); setMessage(notice);
    try { setReport(await send({operation:"list",page:index})); setPage(index); }
    catch { setMessage(notice + " 조회할 수 없습니다. 권한과 연결을 확인하세요."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(0); }, []);
  async function save(e: FormEvent<HTMLFormElement>, operation: "bank" | "statement") {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    let notice = "기록했습니다.";
    try {
      const lines = operation === "statement" ? String(data.rows).trim().split(/\r?\n/).map(line => {
        const cols = line.trim().split(/[,\t]/).map(x=>x.trim());
        if (cols.length !== 3) throw Error("각 줄에 세 항목을 입력하세요.");
        return {order:cols[0], gross:cols[1], fee:cols[2]};
      }) : undefined;
      await send({ operation, batch:data.batch, amount:data.amount, reference:data.reference, lines });
      form.reset();
    } catch (err) { notice = err instanceof Error ? err.message : "처리 결과 확인 필요"; }
    await load(0,notice);
  }
  const more = report && Object.values(report).some(rows=>rows.length === 20);
  return <main className={styles.main}>
    <h1>회사 입금 대조</h1>
    <p>원화 기준입니다. 명세와 통장 자료를 각각 확인한 뒤 입력하세요. 등록한 원본은 덮어쓰지 않습니다.</p>
    <p>식별번호에는 영문, 숫자, - 또는 _ 만 사용하세요. 계좌번호와 개인정보는 입력하지 마세요.</p>
    <p role="status">{busy ? "처리 중…" : message}</p>
    {report && (["statement","bank"] as const).map(op=><form key={op} className={styles.detail} onSubmit={e=>save(e,op)}>
      <h2>{op==="statement" ? "PG 지급명세" : "회사 통장 입금"}</h2>
      <div className={styles.bar}>
        <label>명세번호 <input name="batch" maxLength={64} required /></label>
        {op==="bank" && <label>은행 거래번호 <input name="reference" maxLength={64} required /></label>}
        <label>{op==="bank" ? "실입금액" : "지급예정액"} <input name="amount" pattern="-?[0-9]+" required /></label>
      </div>
      {op==="statement" && <label>주문번호, 승인액, 수수료 순으로 한 줄에 한 건씩 입력하세요. 취소액과 반환 수수료는 음수입니다. 최대 500건입니다.
        <textarea name="rows" rows={4} style={{width:"100%",marginBlock:12}} placeholder="ORD-123-ABC,10000,300" required /></label>}
      <button disabled={busy}>{op==="bank" ? "입금 기록" : "명세 대조 및 기록"}</button>
    </form>)}
    <div className={styles.bar}>
      <button disabled={busy || !page} onClick={()=>load(page-1)}>이전</button>
      <button disabled={busy} onClick={()=>load(page)}>{page+1}쪽 다시 조회</button>
      <button disabled={busy || !more} onClick={()=>load(page+1)}>다음</button>
    </div>
    {report && <>
      <h2>승인 대기 및 PG 확인 필요</h2>
      <p>통지와 조회 결과가 다르면 토스 원장과 대조하세요. 확인 전 출고 및 중복 환불을 보류하세요.</p>
      {report.alerts.map(row=><article key={row.order}>
        <strong>{row.order} · {row.unclaimed ? "승인 요청 전" : row.local}</strong>
        <p>미확인 통지 {row.hint ?? "없음"} · PG 조회 {row.observed ?? "대기"}
          {row.checked_at && " · " + new Date(row.checked_at).toLocaleString("ko-KR")}</p>
      </article>)}
      <h2>명세 미등록 거래</h2>
      {report.missing.map(row=><p key={row.order+row.amount}>{row.order} · {won(row.amount)}</p>)}
      <h2>입금 내역</h2>
      {report.batches.map(b=><article key={b.ref}>
        <strong>{b.ref} · {labels[b.status]}</strong>
        <p>승인·취소 합계 {won(b.gross)} · 수수료 {won(b.fee)} · 계산액 {won(b.net)}</p>
        <p>지급예정 {won(b.expected)} · 명세 차액 {won(b.statementGap)}</p>
        <p>은행 거래 {b.reference ?? "미등록"} · {won(b.received)} · 입금 차액 {won(b.bankGap)}</p>
        <details><summary>명세 상세</summary>{b.lines.map(l=><p key={l.order+l.gross}>{l.order} · {won(l.gross)} · 수수료 {won(l.fee)}</p>)}</details>
      </article>)}
      <h2>중복 및 불일치 기록</h2>
      {report.issues.map((i,n)=><details key={n}>
        <summary>{new Date(i.recorded).toLocaleString("ko-KR")} · {i.batch} · {messages.get(i.result)}</summary>
        <p>{i.reference ? "은행 거래 " + i.reference : "지급명세"} · {won(i.amount)}</p>
        {i.lines?.map((l,j)=><p key={j}>{l.order} · {won(Number(l.gross))} · 수수료 {won(Number(l.fee))}</p>)}
      </details>)}
    </>}
  </main>;
}
