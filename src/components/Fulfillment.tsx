"use client";
import {refusalLabels,refusalText} from "@/lib/refusal";

import { useLanguage, type Language } from "@/lib/language";
import { useRef, useState } from "react";
import Link from "next/link";
import { carrierPage } from "@/lib/carriers";
import styles from "./Fulfillment.module.css";

const labelsKo: Record<string, string> = {
  r_sendback:"반품 거절 상품 반송", r_sentback:"반품 거절 상품 배송 완료",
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

const labelsEn: Record<string, string> = {
  r_sendback:"Ship declined return back", r_sentback:"Confirm delivery of declined return",
  x_collect:"Schedule exchange pickup", x_receive:"Receive exchange item", x_inspect:"Approve exchange inspection",
  x_ship:"Ship replacement", x_deliver:"Confirm replacement delivery", x_reject:"Decline exchange",
  x_sendback:"Decline exchange and send original item back", x_sentback:"Confirm delivery of original item",
  cancel:"Cancel unpaid order", request:"Request full cancellation before shipment", return:"Request a full return",
  prepare:"Prepare for shipment", hold:"Hold shipment", release:"Release hold", ship:"Hand over to carrier", deliver:"Confirm delivery",
  accept_return:"Approve return", collect:"Schedule pickup", receive:"Receive return", inspect:"Record inspection",
  approve:"Approve full refund", reject:"Decline request", refund:"Issue full refund", record:"Verify refund with provider",
  restock:"Restock saleable items", pending:"Pending", paid:"Paid", preparing:"Preparing for shipment",
  shipped:"Shipped", completed:"Completed", cancelled:"Cancelled", refunded:"Refunded", approved:"Approved",
  requested:"Requested", rejected:"Declined", success:"Successful", failed:"Failed", ready:"Preparing", unpaid:"Unpaid",
  canceled:"Cancelled", confirmed:"Confirmed", card:"Card", processing:"Processing",
};

export function statusText(value: string | null, lang: Language = "en") {
  if (lang === "en") return value ? labelsEn[value] ?? "Check status" : "Unknown";
  if (!value) return "미확인";
  return labelsKo[value] ?? ({ failed: "실패", ready: "준비 중", unpaid: "미결제", canceled: "취소", confirmed: "확정", card: "카드", processing: "처리 중" } as Record<string,string>)[value] ?? "상태 확인 필요";
}

type Snapshot = {
  version: number; orderStatus: string; paymentStatus: string; refundStatus: string | null;
  product: string; amount: number; quantity: number; actions: string[];
  deliveryTerms?: null | { base:number; extra:number; returnFee:number; exchangeFee:number; delivery:string; returns:string; returnAddress:string };
  exchangeStatus?: string|null; exchangeReference?: string|null;
  returnsPending?: boolean;
  destination: null | { name: string; phone: string; zip: string; address: string; detail: string | null };
  events: Array<{ action: string; at: string; carrier: string | null; tracking: string | null; reason: string | null }>;
};

const guidanceKo: Record<string,string> = {
  r_sentback:"반품이 거절된 상품의 반송 배송이 완료됐습니다.",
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

const guidanceEn: Record<string,string> = {
  r_sentback:"The declined return was delivered back to you.",
  x_collect:"Exchange pickup scheduled. Check the pickup tracking number.",
  x_receive:"We received your item for exchange and will inspect it.",
  x_inspect:"Inspection complete. Your replacement is awaiting shipment.",
  x_ship:"Your replacement has shipped. Check the new tracking number.",
  x_deliver:"Your replacement was delivered.",
  x_sendback:"We declined your exchange and sent your original item back. Check the tracking number.",
  x_sentback:"Your original item was delivered back to you. See My inquiries for the reason.",
  x_reject:"Your exchange was declined. See My inquiries for details. To request a refund, submit a separate return request.",
  request:"We are reviewing your cancellation request before shipment.",
  return:"Return request received. Please wait for pickup instructions.",
  accept_return:"Return approved. Pickup has not yet been scheduled.",
  collect:"Pickup scheduled. Check the pickup tracking number.",
  receive:"We received your return and will inspect it.",
  inspect:"Inspection recorded. A refund decision is pending.",
  approve:"Full refund approved. Waiting for the payment provider.",
  reject:"Your request was declined. Send a private inquiry on the board for more information.",
  hold:"Shipment is on hold.",
};

function Exchange({detail,orderNumber,busy}: {detail:Snapshot; orderNumber:string; busy:boolean}) {
  const ko = useLanguage() === "ko";
  const [state,setState] = useState<"ready"|"sending"|"sent">("ready");
  const [status,setStatus] = useState("");
  const lock = useRef(false);
  const pending = state === "sending";
  const inbox = <Link href="/board?tab=inquiry" style={{textDecoration:"underline"}}>{ko ? "내 문의 · 답변" : "My inquiries and replies"}</Link>;
  if (detail.exchangeStatus || state === "sent") return <p role="status">
    {detail.exchangeStatus === "answered" ? (ko ? "교환 문의 답변 완료" : "Exchange inquiry answered") :
      detail.exchangeStatus === "hidden" ? (ko ? "교환 문의 비공개 처리" : "Exchange inquiry hidden") : (ko ? "교환 문의 접수" : "Exchange inquiry received")}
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
      setStatus(ko ? result.message || "주문 상태를 확인해 주세요." :
        response.status === 401 ? "Please sign in again." :
        response.status === 503 ? "Unable to confirm submission. Check My inquiries before trying again." : "Check your order and exchange reason.");
    } catch { setStatus(ko ? "접수 결과를 확인할 수 없습니다. 내 문의를 먼저 확인하세요." : "Unable to confirm submission. Check My inquiries first."); }
    finally {lock.current=false;}
    setState("ready");
  }
  return <details className={styles.exchange}><summary>{ko ? "교환 문의 접수" : "Request an exchange"}</summary>
    <p>{ko ? "주문당 한 번 비공개로 접수됩니다. 교환 가능 여부와 회수 방법은 답변에서 확인하세요. 문의만으로 반품이나 환불이 진행되지는 않습니다." : "Send one private exchange inquiry per order. Check the reply for eligibility and pickup instructions. This does not start a return or refund."}</p>
    <form onSubmit={e=>{e.preventDefault();void submit(String(new FormData(e.currentTarget).get("category")));}}>
      <label>{ko ? "교환 사유" : "Reason for exchange"}<select name="category" required disabled={busy||pending}>
        <option value="">{ko ? "선택하세요" : "Select a reason"}</option><option value="damage">{ko ? "파손·불량" : "Damaged or defective"}</option>
        <option value="wrong">{ko ? "다른 상품 수령" : "Wrong item received"}</option><option value="other">{ko ? "기타 교환 상담" : "Other exchange question"}</option>
      </select></label>
      <button type="submit" disabled={busy||pending}>{pending ? ko ? "접수 중…" : "Sending…" : ko ? "비공개 문의 보내기" : "Send private inquiry"}</button>
      {status && <p role="status">{status} {inbox}</p>}
    </form></details>;
}

function Tracking({tracking,carrier,collection}:{tracking:string;carrier:string|null;collection:boolean}) {
  const ko = useLanguage() === "ko";
  const [notice,notify]=useState("");
  const page=carrierPage(carrier);
  return <div className={styles.tracking}>
    <span>{collection ? ko ? "회수 운송장" : "Pickup tracking" : ko ? "배송 운송장" : "Delivery tracking"} · {carrier || (ko ? "택배사 미등록" : "Carrier not listed")} · {tracking}</span>
    <button type="button" onClick={async()=>{
      try {await navigator.clipboard.writeText(tracking);notify(ko ? "복사했습니다." : "Copied.");}
      catch {notify(ko ? "번호를 길게 누르거나 선택해서 복사해 주세요." : "Select or press and hold the number to copy it.");}
    }}>{ko ? "번호 복사" : "Copy number"}</button>
    {page ? <a href={page} target="_blank" rel="noopener noreferrer" style={{textDecoration:"underline"}}>{ko ? "택배사 공식 조회 ↗" : "Track on carrier website ↗"}</a>
      : <small>{ko ? "택배사 공식 사이트에서 번호를 입력해 확인하세요." : "Enter the tracking number on the carrier’s website."}</small>}
    <small role="status">{notice}</small>
  </div>;
}

export function ReceiptTerms({terms,lang="ko"}:{terms:Snapshot["deliveryTerms"];lang?:Language}) {
  const ko = lang === "ko";
  const won = (amount:number) => amount.toLocaleString(ko ? "ko-KR" : "en-US") + (ko ? "원" : " KRW");
  if (!terms) return null;
  return <details className={styles.policy}>
    <summary>{ko ? "주문 당시 배송·교환·반품 조건" : "Shipping, exchange and return terms at checkout"}</summary>
    <div>{ko ? "배송비" : "Shipping"} {won(terms.base+terms.extra)} ({ko ? "기본" : "Base"} {won(terms.base)} · {ko ? "지역 추가" : "Area surcharge"} {won(terms.extra)})</div>
    <div>{terms.delivery}</div>
    <div>{ko ? "교환비" : "Exchange fee"} {won(terms.exchangeFee)} · {ko ? "반품비" : "Return fee"} {won(terms.returnFee)}</div>
    <div>{terms.returns}</div>
    <div>{ko ? "회수지" : "Return address"} · {terms.returnAddress}</div>
  </details>;
}

const errorEn = new Map([
  ["처리 결과 확인이 필요합니다. 내역을 먼저 조회해 주세요.", "Unable to confirm the result. Check the order before trying again."],
  ["로그인이 필요합니다.", "Please sign in."],
  ["요청 출처를 확인해 주세요.", "Try again from the store website."],
  ["지원하지 않는 처리입니다.", "Unsupported action."],
  ["업무 권한이 없습니다.", "You don't have permission to perform this action."],
  ["페이지 번호를 확인해 주세요.", "Check the page number."],
  ["목록 조회 권한이 없습니다.", "You don't have permission to view this list."],
  ["주문번호와 요청 형식을 확인해 주세요.", "Check the order number and request details."],
  ["최신 내역을 다시 조회해 주세요.", "Refresh the order details."],
  ["사유 또는 처리 근거를 입력해 주세요.", "Enter a reason for this action."],
  ["택배사와 운송장을 입력해 주세요.", "Enter a carrier and tracking number."],
  ["결제사 환불 연동 준비 중입니다.", "Refunds through the payment provider are not yet available."],
  ["접근 권한 또는 처리 조건을 확인해 주세요.", "Check your permissions and the current order status."],
  ["주문 상태가 변경되었습니다. 내역을 다시 조회해 주세요.", "The order status has changed. Refresh the order details."],
]);

export async function operation(body: object, lang: Language = "en") {
  const response = await fetch("/api/fulfillment", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(40000), cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw Error(lang === "ko" ? result.message || "최신 내역을 다시 조회해 주세요." : errorEn.get(result.message) ?? "Refresh the order details before trying again.");
  return result.detail;
}

export default function Fulfillment({ orderNumber, admin = false, onUpdate }: { orderNumber: string; admin?: boolean; onUpdate?: (detail: Snapshot) => void }) {
  const lang = useLanguage();
  const ko = lang === "ko";
  const labels = ko ? labelsKo : labelsEn;
  const guidance = ko ? guidanceKo : guidanceEn;
  const [detail, setDetail] = useState<Snapshot | null>(null);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const submission = useRef({ input: "", key: "" });
  const pickup = ["ship","collect","x_ship","x_collect","x_sendback","r_sendback"].includes(choice);
  const pending = detail?.events.at(-1)?.action === "refund";
  const help = guidance[detail?.events.at(-1)?.action ?? ""];
  const title = (name: string) => name === "refund" && pending ? (ko ? "결제사 결과 재조회" : "Recheck refund with provider") : labels[name] ?? name;
  async function refresh(form?: FormData) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (form && detail && detail.actions.includes(choice)) {
        const body = { orderNumber, action: choice, version: detail.version, reason: choice==="reject" ? "[customer:"+form.get("category")+"] "+form.get("reason") : form.get("reason"),
          carrier: form.get("carrier"), tracking: form.get("tracking") };
        const input = JSON.stringify(body);
        if (submission.current.input !== input) submission.current = { input, key: crypto.randomUUID() };
        await operation({ ...body, key: submission.current.key }, lang);
        setNotice(ko ? "처리 후 최신 내역입니다." : "Order details updated.");
      }
      setChoice("");
      const current = await operation({ orderNumber, action: admin ? "manage" : "view" }, lang);
      setDetail(current);
      onUpdate?.(current);
    } catch (e) {
      setChoice("");
      setDetail(null);
      setNotice(e instanceof Error ? e.message : ko ? "주문 내역을 다시 확인해 주세요." : "Check the order details again.");
    } finally { lock.current = false; setBusy(false); }
  }

  return <section className={styles.panel}>
    <button disabled={busy} type="button" onClick={() => refresh()}>{busy ? ko ? "확인 중…" : "Checking…" : detail ? ko ? "최신 내역 조회" : "Refresh order details" : ko ? "취소 · 배송 · 반품 내역" : "Cancellations, shipping and returns"}</button>
    <p role="status">{notice}</p>
    {detail && <>
      <h3>{detail.product} · {ko ? detail.quantity+"개" : "Qty "+detail.quantity}</h3>
      <p>{ko ? "주문" : "Order"} {statusText(detail.orderStatus, lang)} · {ko ? "결제" : "Payment"} {statusText(detail.paymentStatus, lang)} · {Number(detail.amount).toLocaleString(ko ? "ko-KR" : "en-US")}{ko ? "원" : " KRW"}
        {detail.refundStatus && (ko ? " · 환불 " : " · Refund ") + statusText(detail.refundStatus, lang)}</p>
      {detail.destination && <address>{detail.destination.name} · {detail.destination.phone}<br />
        ({detail.destination.zip}) {detail.destination.address} {detail.destination.detail}</address>}
      {detail.returnsPending ? <p role="status">
        {detail.events.at(-1)?.action === "r_sendback"
          ? ko ? "반품이 거절된 상품을 반송 중입니다. 아래 운송장을 확인하세요." : "The declined return is on its way back. See tracking below."
          : ko ? "검수 후 반품이 거절되어 상품 반송을 기다리고 있습니다." : "The return was declined after inspection. The item is awaiting shipment back."}
        {ko ? " 반송 완료 전에는 반품·교환을 다시 신청할 수 없습니다." : "New returns and exchanges are unavailable until delivery."}
      </p> : !admin && help && <p>{help}</p>}
      <ReceiptTerms lang={lang} terms={detail.deliveryTerms} />
      {admin && detail.exchangeReference && <p>{ko ? "교환 문의" : "Exchange inquiry"} #{detail.exchangeReference} · {detail.exchangeStatus==="answered" ? ko ? "답변 완료" : "Answered" : detail.exchangeStatus==="hidden" ? ko ? "숨김" : "Hidden" : ko ? "답변 대기" : "Awaiting reply"}</p>}
      {detail.events.length > 0 && <ol>{detail.events.map((event, i) => <li key={i}>
        <time dateTime={event.at}>{new Date(event.at).toLocaleString(ko ? "ko-KR" : "en-US", {timeZone:"Asia/Seoul"})}</time>
        <strong>{event.action === "refund" ? (ko ? "환불 결과 확인 중" : "Checking refund status") : labels[event.action]}</strong>
        {event.tracking && <Tracking carrier={event.carrier} tracking={event.tracking} collection={event.action==="collect" || event.action==="x_collect"} />}
        {event.reason && <span>{event.action==="reject"?refusalText(event.reason,ko):event.reason}</span>}
      </li>)}</ol>}
      {pending && <p>{ko ? "전액 환불 결과를 확인하고 있습니다. 중복 요청하지 마세요." : "We are verifying your full refund. Do not submit another request."}</p>}
      {detail.actions.length > 0 ? <form key={choice} onSubmit={e => { e.preventDefault(); void refresh(new FormData(e.currentTarget)); }}>
        <label>{ko ? "처리 선택" : "Action"}<select required disabled={busy} value={choice} onChange={e => setChoice(e.target.value)}>
          <option value="">{ko ? "작업을 선택하세요" : "Select an action"}</option>
          {detail.actions.map(a => <option key={a} value={a}>{title(a)}</option>)}
        </select></label>
        {choice && <>
          {choice==="r_sendback" && <p>{ko ? "반송 이력을 확인하고 실제 인계한 새 운송장을 등록하세요. 재고와 결제 금액은 유지됩니다." : "Check prior shipments and enter the new tracking number after handover. Stock and payment will stay unchanged."}</p>}
          {choice==="reject" && detail.events.at(-1)?.action==="inspect" && <p>{ko ? "거절 후 원상품 반송과 배송 완료를 별도로 기록해야 합니다." : "After declining, record the shipment back and confirm its delivery."}</p>}
          {choice==="x_receive" && <p>{ko ? "회수품은 판매 가능 재고에 자동으로 추가되지 않습니다." : "Received items are not automatically returned to saleable stock."}</p>}
          {choice==="x_reject" && <p>{ko ? "회수 여부를 확인하고 고객에게 처리 방법을 안내하세요. 교환 거절만으로 재고나 환불 내역이 바뀌지 않습니다." : "Check pickup status and advise the customer. Declining an exchange does not change stock or refund records."}</p>}
          {choice==="x_ship" && <p>{ko ? "새 운송장으로 동일 상품 "+detail.quantity+"개를 발송하고 재고에서 차감합니다." : "Ship the same product with a new tracking number. Stock will decrease by "+detail.quantity+"."}</p>}
          {choice==="x_sendback" && <p>{ko ? "회수한 원상품을 고객에게 반송합니다. 교환 거절 사유를 안내하고 새 반송 운송장을 입력하세요. 재고와 결제 금액은 유지됩니다." : "Send the original item back to the customer. Explain why you declined the exchange and enter a new tracking number. Stock and payment amounts will stay the same."}</p>}
          {pickup && <><label>{ko ? "택배사" : "Carrier"}<input required maxLength={60} name="carrier" /></label>
            <label>{ko ? "운송장 번호" : "Tracking number"}<input required maxLength={100} name="tracking" /></label></>}
          {choice==="reject" && <label>{ko?"고객에게 표시할 거절 사유":"Reason visible to customer"}<select name="category" required defaultValue=""><option value="">{ko?"선택":"Select"}</option>
            {Object.entries(refusalLabels).map(([key,names])=><option key={key} value={key}>{names[ko?1:0]}</option>)}
          </select></label>}
          {choice !== "refund" && <label>{admin ? ko ? "처리 근거 또는 검수 결과" : "Reason or inspection result" : ko ? "요청 사유" : "Reason for request"}<textarea name="reason" maxLength={choice==="reject"?470:500} required /></label>}
          <label><input type="checkbox" required /> {ko ? "주문 전체에 대한 ‘"+title(choice)+"’ 처리를 확인합니다." : "I confirm “"+title(choice)+"” for the entire order."}</label>
          <button disabled={busy} type="submit">{title(choice)}</button>
        </>}
      </form> : <p>{ko ? "현재 가능한 추가 처리가 없습니다." : "No further actions are available right now."}</p>}
      {!admin && !detail.returnsPending && <Exchange orderNumber={orderNumber} detail={detail} busy={busy}/>}
    </>}
  </section>;
}
