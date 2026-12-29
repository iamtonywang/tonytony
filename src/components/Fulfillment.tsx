"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { carrierPage } from "@/lib/carriers";
import styles from "./Fulfillment.module.css";

const labels: Record<string, string> = {
  x_collect:"교환 회수 접수", x_receive:"교환품 입고", x_inspect:"교환 검수 통과",
  x_ship:"동일 상품 재발송", x_deliver:"교환품 배송 완료", x_reject:"교환 거절",
  x_sendback:"교환 거절 및 원상품 반송", x_sentback:"원상품 반송 배송 완료",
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
  deliveryTerms?: null | { base:number; extra:number; returnFee:number; exchangeFee:number; delivery:string; returns:string; returnAddress:string };
  exchangeStatus?: string|null; exchangeReference?: string|null;
  destination: null | { name: string; phone: string; zip: string; address: string; detail: string | null };
  events: Array<{ action: string; at: string; carrier: string | null; tracking: string | null; reason: string | null }>;
};

const guidance: Record<string,string> = {
  x_collect:"교환 회수가 접수됐습니다. 회수 운송장을 확인하세요.",
  x_receive:"교환품이 입고됐습니다. 검수 전입니다.",
  x_inspect:"검수가 끝났습니다. 교환품 발송 전입니다.",
  x_ship:"교환품이 발송됐습니다. 새 운송장을 확인하세요.",
  x_deliver:"교환품 배송이 완료됐습니다.",
  x_sendback:"교환이 거절되어 원상품을 반송했습니다. 반송 운송장을 확인하세요.",
  x_sentback:"원상품 반송 배송이 완료됐습니다. 교환 거절 사유는 비공개 문의와 답변을 확인하세요.",
  x_reject:"교환이 거절됐습니다. 비공개 문의와 답변을 확인하세요. 환불을 원하시면 별도로 반품을 신청하세요.",
  request:"출고 전 취소 요청을 확인하고 있습니다.",
  return:"반품 신청이 접수됐습니다. 회수 안내를 기다려 주세요.",
  accept_return:"반품이 승인됐습니다. 회수 접수 전입니다.",
  collect:"회수가 접수됐습니다. 회수 운송장을 확인하세요.",
  receive:"반품이 입고됐습니다. 검수 전입니다.",
  inspect:"검수 내역이 등록됐습니다. 환불 결정을 기다려 주세요.",
  approve:"전액 환불이 승인됐습니다. 결제사 환불 전입니다.",
  reject:"요청이 거절됐습니다. 사유가 궁금하시면 통합 게시판에서 비공개 문의를 남겨 주세요.",
  hold:"출고가 보류됐습니다.",
};

function Exchange({detail,orderNumber,busy}: {detail:Snapshot; orderNumber:string; busy:boolean}) {
  const [state,setState] = useState<"ready"|"sending"|"sent">("ready");
  const [status,setStatus] = useState("");
  const lock = useRef(false);
  const pending = state === "sending";
  const inbox = <Link href="/board?tab=inquiry" style={{textDecoration:"underline"}}>내 문의 · 답변</Link>;
  if (detail.exchangeStatus || state === "sent") return <p role="status">
    {detail.exchangeStatus === "answered" ? "교환 문의 답변 완료" :
      detail.exchangeStatus === "hidden" ? "교환 문의 비공개 처리" : "교환 문의 접수"}
    {detail.exchangeReference && " #"+detail.exchangeReference} · {inbox}</p>;
  if (!["shipped","completed"].includes(detail.orderStatus) || detail.paymentStatus !== "success" ||
      (detail.refundStatus && detail.refundStatus !== "rejected")) return null;
  async function submit(category: string) {
    if (lock.current) return;
    lock.current=true; setState("sending"); setStatus("");
    try {
      const response=await fetch("/api/mypage/exchange",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({category,orderNumber}),signal:AbortSignal.timeout(15000)});
      const result=await response.json();
      if (response.ok && result.ok) {setState("sent");return;}
      setStatus(result.message || "주문 상태를 확인해 주세요.");
    } catch { setStatus("접수 결과를 확인할 수 없습니다. 내 문의를 먼저 확인하세요."); }
    finally {lock.current=false;}
    setState("ready");
  }
  return <details className={styles.exchange}><summary>교환 문의 접수</summary>
    <p>주문당 한 번 비공개로 접수됩니다. 교환 가능 여부와 회수 방법은 답변에서 확인하세요. 문의만으로 반품이나 환불이 진행되지는 않습니다.</p>
    <form onSubmit={e=>{e.preventDefault();void submit(String(new FormData(e.currentTarget).get("category")));}}>
      <label>교환 사유<select name="category" required disabled={busy||pending}>
        <option value="">선택하세요</option><option value="damage">파손·불량</option>
        <option value="wrong">다른 상품 수령</option><option value="other">기타 교환 상담</option>
      </select></label>
      <button type="submit" disabled={busy||pending}>{pending?"접수 중…":"비공개 문의 보내기"}</button>
      {status && <p role="status">{status} {inbox}</p>}
    </form></details>;
}

function Tracking({tracking,carrier,collection}:{tracking:string;carrier:string|null;collection:boolean}) {
  const [notice,notify]=useState("");
  const page=carrierPage(carrier);
  return <div className={styles.tracking}>
    <span>{collection?"회수":"배송"} 운송장 · {carrier || "택배사 미등록"} · {tracking}</span>
    <button type="button" onClick={async()=>{
      try {await navigator.clipboard.writeText(tracking);notify("복사했습니다.");}
      catch {notify("번호를 길게 누르거나 선택해서 복사해 주세요.");}
    }}>번호 복사</button>
    {page ? <a href={page} target="_blank" rel="noopener noreferrer" style={{textDecoration:"underline"}}>택배사 공식 조회 ↗</a>
      : <small>택배사 공식 사이트에서 번호를 입력해 확인하세요.</small>}
    <small role="status">{notice}</small>
  </div>;
}

const won=(amount:number)=>amount.toLocaleString("ko-KR")+"원";
export function ReceiptTerms({terms}:{terms:Snapshot["deliveryTerms"]}) {
  if (!terms) return null;
  return <details className={styles.policy}>
    <summary>주문 당시 배송·교환·반품 조건</summary>
    <div>배송비 {won(terms.base+terms.extra)} (기본 {won(terms.base)} · 지역 추가 {won(terms.extra)})</div>
    <div>{terms.delivery}</div>
    <div>교환비 {won(terms.exchangeFee)} · 반품비 {won(terms.returnFee)}</div>
    <div>{terms.returns}</div>
    <div>회수지 · {terms.returnAddress}</div>
  </details>;
}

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
  const pickup = ["ship","collect","x_ship","x_collect","x_sendback"].includes(choice);
  const pending = detail?.events.at(-1)?.action === "refund";
  const help = guidance[detail?.events.at(-1)?.action ?? ""];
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
      {!admin && help && <p>{help}</p>}
      <ReceiptTerms terms={detail.deliveryTerms} />
      {admin && detail.exchangeReference && <p>교환 문의 #{detail.exchangeReference} · {detail.exchangeStatus==="answered"?"답변 완료":detail.exchangeStatus==="hidden"?"숨김":"답변 대기"}</p>}
      {detail.events.length > 0 && <ol>{detail.events.map((event, i) => <li key={i}>
        <time dateTime={event.at}>{new Date(event.at).toLocaleString("ko-KR")}</time>
        <strong>{event.action === "refund" ? "환불 결과 확인 중" : labels[event.action]}</strong>
        {event.tracking && <Tracking carrier={event.carrier} tracking={event.tracking} collection={event.action==="collect" || event.action==="x_collect"} />}
        {event.reason && <span>{event.reason}</span>}
      </li>)}</ol>}
      {pending && <p>전액 환불 결과를 확인하고 있습니다. 중복 요청하지 마세요.</p>}
      {detail.actions.length > 0 ? <form key={choice} onSubmit={e => { e.preventDefault(); void refresh(new FormData(e.currentTarget)); }}>
        <label>처리 선택<select required disabled={busy} value={choice} onChange={e => setChoice(e.target.value)}>
          <option value="">작업을 선택하세요</option>
          {detail.actions.map(a => <option key={a} value={a}>{title(a)}</option>)}
        </select></label>
        {choice && <>
          {choice==="x_receive" && <p>회수품은 판매 가능 재고에 자동으로 추가되지 않습니다.</p>}
          {choice==="x_reject" && <p>회수 여부를 확인하고 고객에게 처리 방법을 안내하세요. 교환 거절만으로 재고나 환불 내역이 바뀌지 않습니다.</p>}
          {choice==="x_ship" && <p>새 운송장으로 동일 상품 {detail.quantity}개를 발송하고 재고에서 차감합니다.</p>}
          {choice==="x_sendback" && <p>회수한 원상품을 고객에게 반송합니다. 교환 거절 사유를 안내하고 새 반송 운송장을 입력하세요. 재고와 결제 금액은 유지됩니다.</p>}
          {pickup && <><label>택배사<input required maxLength={60} name="carrier" /></label>
            <label>운송장 번호<input required maxLength={100} name="tracking" /></label></>}
          {choice !== "refund" && <label>{admin ? "처리 근거 또는 검수 결과" : "요청 사유"}<textarea name="reason" maxLength={500} required /></label>}
          <label><input type="checkbox" required /> 주문 전체에 대한 ‘{title(choice)}’ 처리를 확인합니다.</label>
          <button disabled={busy} type="submit">{title(choice)}</button>
        </>}
      </form> : <p>현재 가능한 추가 처리가 없습니다.</p>}
      {!admin && <Exchange orderNumber={orderNumber} detail={detail} busy={busy}/>}
    </>}
  </section>;
}
