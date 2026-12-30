"use client";
import { useLanguage } from "@/lib/language";
import { useEffect, useEffectEvent, useState, type FormEvent } from "react";
import styles from "../records.module.css";

type Line = { order: string; gross: number; fee: number };
type Batch = { ref: string; reference: string | null; lines: Line[];
  expected: number; received: number | null; gross: number; fee: number; net: number;
  statementGap: number; bankGap: number | null; status: "difference" | "waiting" | "matched" };
export type Report = { batches: Batch[]; missing: { order: string; amount: number }[];
  alerts: {order:string; local:string; hint:string|null; observed:string|null; checked_at:string|null; unclaimed:boolean}[];
  issues: { batch: string; reference?: string; recorded: string; result: string;
    amount: number; lines?: {order: string; gross: string; fee: string}[] }[] };
function ledgerMessages(ko: boolean) {
  return new Map([["duplicate",(ko ? "이미 등록된 명세·거래 또는 입금입니다." : "This statement, transaction or deposit has already been recorded.")],
    ["mismatch",(ko ? "주문과 PG 승인·취소 금액 또는 상태가 다릅니다." : "The order does not match the payment provider's amount or status.")],["missing",(ko ? "지급명세를 먼저 등록하세요." : "Record the payout statement first.")],
    ["denied",(ko ? "권한이 없습니다." : "Permission denied.")],["invalid",(ko ? "입력 형식을 확인하세요." : "Check the input format.")]]);
}

async function send(ko: boolean, body: object) {
  const messages = ledgerMessages(ko);
  const res = await fetch("/api/admin/cash", { method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify(body), cache:"no-store" });
  const result = await res.json();
  if (!res.ok) throw Error(messages.get(result.state) ?? (res.status === 400 ? messages.get("invalid") : (ko ? "처리 결과를 확인할 수 없습니다. 목록을 다시 조회하세요." : "Could not verify the result. Refresh the list.")));
  return result.data;
}
export default function Ledger({ initial }: { initial: Report | null }) {
  const ko = useLanguage() === "ko";
  const won = (n: number | null) => n == null ? (ko ? "미입금" : "Not received") : n.toLocaleString(ko ? "ko-KR" : "en-US") + (ko ? "원" : " KRW");
  const messages = ledgerMessages(ko);
  const labels = { difference: (ko ? "차액 발생" : "Discrepancy"), waiting: (ko ? "미입금" : "Not received"), matched: (ko ? "일치" : "Matched") };
  const [report,setReport] = useState<Report | undefined>(initial ?? undefined);
  const [seeded] = useState(initial !== null);
  const [page,setPage] = useState(0);
  const [busy,setBusy] = useState(!seeded);
  const [message,setMessage] = useState("");
  async function load(index: number, notice = "") {
    setBusy(true); setReport(undefined); setMessage(notice);
    try { setReport(await send(ko, {operation:"list",page:index})); setPage(index); }
    catch { setMessage(notice + " " + (ko ? "조회할 수 없습니다. 권한과 연결을 확인하세요." : "Could not load records. Check permissions and connectivity.")); }
    finally { setBusy(false); }
  }
  // Changing the language must not remount the two forms or reset pagination.
  const initialLoad = useEffectEvent(() => load(0));
  useEffect(() => { if (!seeded) void initialLoad(); }, [seeded]);
  async function save(e: FormEvent<HTMLFormElement>, operation: "bank" | "statement") {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    let notice = (ko ? "기록했습니다." : "Recorded.");
    try {
      const lines = operation === "statement" ? String(data.rows).trim().split(/\r?\n/).map(line => {
        const cols = line.trim().split(/[,\t]/).map(x=>x.trim());
        if (cols.length !== 3) throw Error((ko ? "각 줄에 세 항목을 입력하세요." : "Enter three fields per line."));
        return {order:cols[0], gross:cols[1], fee:cols[2]};
      }) : undefined;
      await send(ko, { operation, batch:data.batch, amount:data.amount, reference:data.reference, lines });
      form.reset();
    } catch (err) { notice = err instanceof Error ? err.message : (ko ? "처리 결과 확인 필요" : "Check the result."); }
    await load(0,notice);
  }
  const more = report && Object.values(report).some(rows=>rows.length === 20);
  return <main data-ready28={report ? "cash" : undefined} className={styles.main}>
    <h1>{ko ? "회사 입금 대조" : "Reconcile deposits"}</h1>
    <p>{ko ? "원화 기준입니다. 명세와 통장 자료를 각각 확인한 뒤 입력하세요. 등록한 원본은 덮어쓰지 않습니다." : "All amounts are in KRW. Check the statement and bank records separately before entering them. Existing records are preserved."}</p>
    <p>{ko ? "식별번호에는 영문, 숫자, - 또는 _ 만 사용하세요. 계좌번호와 개인정보는 입력하지 마세요." : "Use letters, numbers, hyphens or underscores in references. Never enter account numbers or personal information."}</p>
    <p role="status">{busy ? (ko ? "처리 중…" : "Processing…") : message}</p>
    {report && (["statement","bank"] as const).map(op=><form key={op} className={styles.detail} onSubmit={e=>save(e,op)}>
      <h2>{op==="statement" ? (ko ? "PG 지급명세" : "Provider payout statement") : (ko ? "회사 통장 입금" : "Bank deposit")}</h2>
      <div className={styles.bar}>
        <label>{ko ? "명세번호" : "Statement ID"} <input name="batch" maxLength={64} required /></label>
        {op==="bank" && <label>{ko ? "은행 거래번호" : "Bank transaction ID"} <input name="reference" maxLength={64} required /></label>}
        <label>{op==="bank" ? (ko ? "실입금액" : "Amount received") : (ko ? "지급예정액" : "Expected payout")} <input name="amount" pattern="-?[0-9]+" required /></label>
      </div>
      {op==="statement" && <label>{ko ? "주문번호, 승인액, 수수료 순으로 한 줄에 한 건씩 입력하세요. 취소액과 반환 수수료는 음수입니다. 최대 500건입니다." : "Enter one order number, approved amount and fee per line. Use negative values for cancellations and refunded fees. Maximum 500 rows."}
        <textarea name="rows" rows={4} style={{width:"100%",marginBlock:12}} placeholder="ORD-123-ABC,10000,300" required /></label>}
      <button disabled={busy}>{op==="bank" ? (ko ? "입금 기록" : "Record deposit") : (ko ? "명세 대조 및 기록" : "Reconcile and save statement")}</button>
    </form>)}
    <div className={styles.bar}>
      <button disabled={busy || !page} onClick={()=>load(page-1)}>{ko ? "이전" : "Previous"}</button>
      <button disabled={busy} onClick={()=>load(page)}>{ko ? (page + 1) + "쪽 다시 조회" : "Refresh page " + (page + 1)}</button>
      <button disabled={busy || !more} onClick={()=>load(page+1)}>{ko ? "다음" : "Next"}</button>
    </div>
    {report && <>
      <h2>{ko ? "승인 대기 및 PG 확인 필요" : "Pending approvals and payment checks"}</h2>
      <p>{ko ? "통지와 조회 결과가 다르면 토스 원장과 대조하세요. 확인 전 출고 및 중복 환불을 보류하세요." : "If notifications and lookup results differ, check the Toss ledger. Hold shipments and avoid repeat refunds until verified."}</p>
      {report.alerts.map(row=><article key={row.order}>
        <strong>{row.order} · {row.unclaimed ? (ko ? "승인 요청 전" : "Approval not yet requested") : row.local}</strong>
        <p>{ko ? "미확인 통지" : "Unverified notification"} {row.hint ?? (ko ? "없음" : "None")} {ko ? "· PG 조회" : "· Provider lookup"} {row.observed ?? (ko ? "대기" : "Pending")}
          {row.checked_at && " · " + new Date(row.checked_at).toLocaleString(ko ? "ko-KR" : "en-US", {timeZone:"Asia/Seoul"})}</p>
      </article>)}
      <h2>{ko ? "명세 미등록 거래" : "Transactions without a statement"}</h2>
      {report.missing.map(row=><p key={row.order+row.amount}>{row.order} · {won(row.amount)}</p>)}
      <h2>{ko ? "입금 내역" : "Deposit history"}</h2>
      {report.batches.map(b=><article key={b.ref}>
        <strong>{b.ref} · {labels[b.status]}</strong>
        <p>{ko ? "승인·취소 합계" : "Net approvals"} {won(b.gross)} {ko ? "· 수수료" : "· Fee"} {won(b.fee)} {ko ? "· 계산액" : "· Calculated"} {won(b.net)}</p>
        <p>{ko ? "지급예정" : "Expected payout"} {won(b.expected)} {ko ? "· 명세 차액" : "· Statement difference"} {won(b.statementGap)}</p>
        <p>{ko ? "은행 거래" : "Bank transaction"} {b.reference ?? (ko ? "미등록" : "Not set")} · {won(b.received)} {ko ? "· 입금 차액" : "· Deposit difference"} {won(b.bankGap)}</p>
        <details><summary>{ko ? "명세 상세" : "Statement details"}</summary>{b.lines.map(l=><p key={l.order+l.gross}>{l.order} · {won(l.gross)} {ko ? "· 수수료" : "· Fee"} {won(l.fee)}</p>)}</details>
      </article>)}
      <h2>{ko ? "중복 및 불일치 기록" : "Duplicates and discrepancies"}</h2>
      {report.issues.map((i,n)=><details key={n}>
        <summary>{new Date(i.recorded).toLocaleString(ko ? "ko-KR" : "en-US", {timeZone:"Asia/Seoul"})} · {i.batch} · {messages.get(i.result)}</summary>
        <p>{i.reference ? (ko ? "은행 거래" : "Bank transaction") + " " + i.reference : (ko ? "지급명세" : "Payout statement")} · {won(i.amount)}</p>
        {i.lines?.map((l,j)=><p key={j}>{l.order} · {won(Number(l.gross))} {ko ? "· 수수료" : "· Fee"} {won(Number(l.fee))}</p>)}
      </details>)}
    </>}
  </main>;
}
