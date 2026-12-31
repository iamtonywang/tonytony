"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/language";
import { accountLink, boardPath } from "@/lib/productReturn";
import styles from "./board.module.css";

type Kind = "review" | "inquiry";
type Product = { slug: string; product_name: string };
type Result = { products: Product[]; previous?: string[]; more: boolean; signedIn: boolean; items: {
  reference?:string; products: Product; created_at: string; content: string; answer_content?: string;
  answered_at?: string; rating?: number; is_private?: boolean;
}[] };

function inquiryText(text:string) {
  const match=/^\[교환 문의\] (파손·불량|다른 상품 수령|기타 교환 상담) · 교환 가능 여부와 절차를 안내해 주세요\.$/.exec(text);
  if (!match) return text;
  const reason=match[1]==="파손·불량"?"Damaged or defective item":match[1]==="다른 상품 수령"?"Wrong item received":"Other";
  return "Exchange request · "+reason+". Please advise on eligibility and the exchange process.";
}

const messages = {
  empty: ["Enter a message.", "내용을 입력해 주세요."],
  check: ["Check your selection and message.", "선택한 항목과 내용을 확인해 주세요."],
  session: ["Your session has ended. Sign in again.", "다시 로그인해 주세요."],
  denied: ["Check your account and product selection.", "회원 상태와 상품을 확인해 주세요."],
  previous: ["Check that the previous order is eligible for an inquiry.", "문의 가능한 이전 주문을 확인해 주세요."],
  ineligible: ["We couldn’t find an eligible purchase of this product on your account.", "해당 상품의 후기 작성이 가능한 구매 내역이 없습니다."],
  duplicate: ["You already reviewed your latest purchase of this product.", "이 상품의 최근 구매 건에 이미 후기를 작성했습니다."],
  review: ["Your review has been posted.", "구매 후기를 등록했습니다."],
  inquiry: ["Your private inquiry has been sent.", "비공개 문의를 등록했습니다."],
  unknown: ["We couldn’t confirm your submission. Check the list before submitting again.", "등록 결과를 확인할 수 없습니다. 다시 보내기 전에 목록을 확인해 주세요."],
} as const;

export default function Board({ initial, readOnlyPreview = false }: { initial: Kind; readOnlyPreview?: boolean }) {
  const ko = useLanguage() === "ko";
  const search = useSearchParams();
  const active: Kind = !search ? initial : boardPath(search.toString()) === "/board" ? "review" : "inquiry";
  const [visitedBoth, setVisitedBoth] = useState(false);
  return <div className={styles.board}>
    <h1>{ko ? "게시판" : "Board"}</h1>
    <p className={styles.notice}>
      <strong>{ko ? "안내" : "Notice"}</strong>
      <span>{ko ? "해당 상품을 구매한 회원만 후기를 작성할 수 있습니다. 구매 전 문의는 ‘내 문의’를 이용해 주세요."
        : "Only customers who purchased a product can write a review for it. For questions before buying, use My inquiries."}</span>
    </p>
    <nav aria-label={ko ? "게시판 선택" : "Board sections"}>
      {(["review","inquiry"] as const).map(kind =>
        <button key={kind} type="button" aria-pressed={active === kind} onClick={() => {
          if (kind === active) return;
          setVisitedBoth(true);
          // Keep drafts mounted and share the selected tab with the header login link.
          window.history.replaceState(null, "", kind === "inquiry" ? "/board?tab=inquiry" : "/board");
        }}>
          {kind === "review" ? ko ? "구매 후기" : "Reviews" : ko ? "내 문의" : "My inquiries"}
        </button>)}
    </nav>
    {readOnlyPreview ? <section>
      <div className={styles.tools}>
        <button type="button" className={styles.write} disabled>
          {active === "review" ? ko ? "구매 후기 작성" : "Write a review" : ko ? "비공개 문의 작성" : "Write a private inquiry"}
        </button>
      </div>
      <p className={styles.empty}>{ko ? "미리보기에서는 실제 게시글 조회와 작성을 지원하지 않습니다." : "Read-only preview. Live posts and submissions are unavailable."}</p>
    </section> : (["review","inquiry"] as const).map(kind => (visitedBoth || kind === active) &&
      <section key={kind} hidden={kind !== active}><List kind={kind} ko={ko} /></section>)}
  </div>;
}

function List({ kind, ko }: { kind: Kind; ko: boolean }) {
  const inquiry = kind === "inquiry";
  const title = inquiry ? ko ? "비공개 문의 작성" : "Write a private inquiry" : ko ? "구매 후기 작성" : "Write a review";
  const date = (s: string) => new Date(s).toLocaleDateString(ko ? "ko-KR" : "en-US", {timeZone:"Asia/Seoul"});
  const [result, setResult] = useState<Result>();
  const [failed, setFailed] = useState(false);
  const [slug, setSlug] = useState("");
  const [order, setOrder] = useState("");
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState<keyof typeof messages>();
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const lock = useRef(false);
  const [draft, setDraft] = useState({ product: "", content: "", rating: "", secret: true });
  const refresh = (next: number) => {
    setResult(undefined); setFailed(false); setPage(next); setReload(n => n+1);
  };

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ kind, slug, page: String(page) });
    fetch("/api/products/board?" + params, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok || !body.ok) throw Error();
        if (!controller.signal.aborted) setResult(body);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [kind, slug, page, reload]);

  async function save() {
    if (lock.current) return;
    if (!draft.content.trim()) { setNotice("empty"); return; }
    lock.current = true; setBusy(true); setNotice(undefined);
    try {
      const response = await fetch("/api/products/" + kind, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: draft.product, orderNumber: order || undefined, content: draft.content,
          isPrivate: inquiry || draft.secret, rating: draft.rating ? Number(draft.rating) : null }),
      });
      const body = await response.json();
      if (!response.ok || !body.ok) {
        if (response.status === 400) setNotice("check");
        else if (response.status === 401) setNotice("session");
        else if (response.status === 409) setNotice("duplicate");
        else if (response.status === 403) setNotice(order ? "previous" :
          body.message === "후기 작성이 가능한 구매 내역이 없습니다." ? "ineligible" : "denied");
        else setNotice("unknown");
        return;
      }
      setNotice(kind);
      setWriting(false);
      setDraft({ ...draft, content: "", rating: "", secret: true });
      setSlug(order ? "" : draft.product); setOrder(""); refresh(0);
    } catch { setNotice("unknown"); }
    finally { setBusy(false); lock.current = false; }
  }

  const options = result?.products.map(p => <option key={p.slug} value={p.slug}>{p.product_name}</option>);
  const login = accountLink("/login", inquiry ? "/board?tab=inquiry" : "/board");
  return <>
    {notice && <p role="status" className={styles.message}>{messages[notice][ko ? 1 : 0]}
      {notice === "session" && <Link href={login}>{ko ? " 로그인" : " Sign in"}</Link>}
    </p>}
    {!result ? <div className={styles.empty} role="status">
      {failed ? ko ? "목록을 불러오지 못했습니다." : "Unable to load posts." : ko ? "불러오는 중…" : "Loading…"}
      {failed && <button onClick={() => refresh(page)}>{ko ? "다시 조회" : "Try again"}</button>}
    </div> : <>
      <div className={styles.tools}>
        {(!inquiry || result.signedIn) && <div className={styles.filter}>
          <select aria-label={ko ? "상품 필터" : "Filter by product"} disabled={busy} value={slug}
            onChange={e => { setSlug(e.target.value); refresh(0); }}>
            <option value="">{ko ? "전체 상품" : "All products"}</option>{options}
          </select>
          <button disabled={busy} onClick={() => refresh(page)}>{ko ? "새로고침" : "Refresh"}</button>
        </div>}
        {result.signedIn ?
          <button type="button" className={styles.write} disabled={busy} aria-expanded={writing}
            onClick={() => {
              if (!writing && slug && !draft.product) setDraft({...draft, product:slug});
              setWriting(!writing); setNotice(undefined);
            }}>{writing ? ko ? "작성 닫기" : "Close editor" : title}</button> :
          <Link className={styles.write} href={login}>{title} · {ko ? "로그인" : "Sign in"}</Link>}
      </div>
      {result.signedIn && writing && <form onSubmit={e => { e.preventDefault(); void save(); }}>
        <fieldset disabled={busy}>
          <legend>{title}</legend>
          {inquiry && !!result.previous?.length && <label>{ko ? "이전 주문번호" : "Previous order"}
            <select value={order} onChange={e => setOrder(e.target.value)}>
              <option value="">{ko ? "일반 상품 문의" : "General product inquiry"}</option>
              {result.previous.map(number => <option key={number} value={number}>{number}</option>)}
            </select>
          </label>}
          {!order && <label>{ko ? "상품" : "Product"}<select required value={draft.product} onChange={e => setDraft({...draft, product: e.target.value})}>
            <option value="">{ko ? "상품 선택" : "Select a product"}</option>{options}</select></label>}
          {!inquiry && <label>{ko ? "평점" : "Rating"}<select value={draft.rating} onChange={e => setDraft({...draft, rating: e.target.value})}>
            <option value="">{ko ? "선택 안 함" : "No rating"}</option>{[5,4,3,2,1].map(n => <option key={n} value={n}>{n}{ko ? "점" : " / 5"}</option>)}</select></label>}
          <label>{ko ? "내용" : "Message"}<textarea required maxLength={4000} rows={6} value={draft.content}
            onChange={e => setDraft({...draft, content: e.target.value})} placeholder={ko ? "개인정보는 입력하지 마세요." : "Please leave out personal information."} /></label>
          {inquiry ? <small>{ko ? "문의와 답변은 본인과 담당 관리자만 확인합니다." : "Only you and the store owner can see this conversation."}</small> :
            <><small>{ko ? "후기는 해당 상품의 가장 최근 후기 작성 가능 구매 건에 한 번만 등록할 수 있습니다." : "You can review only the most recent eligible purchase of this product, once."}</small>
            <label><input type="checkbox" checked={draft.secret} onChange={e => setDraft({...draft, secret: e.target.checked})} />
              {ko ? " 비공개 후기 (해제하면 전체 공개)" : " Private review (uncheck to make it public)"}</label></>}
          <button type="submit" className={styles.write}>{busy ? ko ? "등록 중…" : "Sending…" : inquiry ? ko ? "문의 등록" : "Send inquiry" : ko ? "후기 등록" : "Post review"}</button>
        </fieldset>
      </form>}
      {!result.items.length && <p className={styles.empty}>{inquiry ?
        result.signedIn ? ko ? "문의가 없습니다." : "You haven’t sent any inquiries." : ko ? "로그인 후 본인의 문의와 답변을 확인하세요." : "Sign in to see your inquiries and replies."
        : ko ? "등록된 후기가 없습니다." : "No reviews yet."}</p>}
      {result.items.map((row,i) => <article key={i}>
        <small>{date(row.created_at)} · {inquiry || row.is_private ? ko ? "비공개" : "Private" : ko ? "공개" : "Public"}
          {row.rating && " · " + row.rating + (ko ? "점" : " / 5")}</small>
        <h2>{row.products.slug ? row.products.product_name : ko ? "이전 상품 문의" : "Previous order inquiry"}</h2>
        {inquiry && row.reference && <small>{ko?"문의":"Inquiry"} #{row.reference}</small>}
        <p translate="no">{inquiry && !ko ? inquiryText(row.content) : row.content}</p>
        {inquiry && (row.answer_content ? <blockquote>{ko ? "답변" : "Reply"} {row.answered_at && date(row.answered_at)}
          <p translate="no">{row.answer_content}</p></blockquote> : <small>{ko ? "답변 대기" : "Awaiting reply"}</small>)}
      </article>)}
      {(page > 0 || result.more) && <div className={styles.tools}>
        <button disabled={busy || !page} onClick={() => refresh(page-1)}>{ko ? "이전" : "Previous"}</button>{page+1}
        <button disabled={busy || !result.more} onClick={() => refresh(page+1)}>{ko ? "다음" : "Next"}</button></div>}
    </>}
  </>;
}
