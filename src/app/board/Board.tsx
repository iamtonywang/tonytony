"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import styles from "./board.module.css";

type Kind = "review" | "inquiry";
type Product = { slug: string; product_name: string };
type Result = { products: Product[]; previous: string[]; more: boolean; signedIn: boolean; items: {
  products: Product; created_at: string; content: string; answer_content?: string;
  answered_at?: string; rating?: number; is_private?: boolean;
}[] };
const date = (s: string) => new Date(s).toLocaleDateString("ko-KR");

export default function Board({ initial, admin = false }: { initial: Kind; admin?: boolean }) {
  const [active, setActive] = useState<Kind>(initial);
  return <div className={styles.board}>
    <small>TONYWANG</small>
    <h1>{admin ? "게시판 관리" : "게시판"}</h1>
    <nav aria-label="게시판 선택">{(["review","inquiry"] as const).map(k =>
      <button key={k} type="button" aria-pressed={active === k} onClick={() => setActive(k)}>
        {k === "review" ? "구매 후기" : admin ? "고객 문의" : "내 문의"}
      </button>)}</nav>
    {(["review","inquiry"] as const).map(k => <section key={k} hidden={k !== active}>
      <List kind={k} admin={admin} />
    </section>)}
  </div>;
}

function List({ kind, admin }: { kind: Kind; admin: boolean }) {
  const inquiry = kind === "inquiry";
  const [result, setResult] = useState<Result>();
  const [failed, setFailed] = useState(false);
  const [slug, setSlug] = useState("");
  const [order, setOrder] = useState("");
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [draft, setDraft] = useState({ product: "", content: "", rating: "", secret: true });
  const refresh = (next: number) => {
    setResult(undefined); setFailed(false); setPage(next); setReload(n => n+1);
  };

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ kind, slug, page: String(page), admin: admin ? "1" : "0" });
    fetch("/api/products/board?" + params, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok || !body.ok) throw Error();
        if (!controller.signal.aborted) setResult(body);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [kind, slug, page, reload, admin]);

  async function save() {
    if (lock.current) return;
    if (!draft.content.trim()) { setNotice("내용을 입력해 주세요."); return; }
    lock.current = true; setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/products/" + kind, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: draft.product, orderNumber: order || undefined, content: draft.content,
          isPrivate: inquiry || draft.secret, rating: draft.rating ? Number(draft.rating) : null }),
      });
      const body = await response.json();
      setNotice(body.message);
      if (!response.ok || !body.ok) return;
      setDraft({ ...draft, content: "", rating: "", secret: true });
      setSlug(order ? "" : draft.product); setOrder(""); refresh(0);
    } catch { setNotice("결과를 확인할 수 없습니다. 다시 보내기 전에 목록을 확인해 주세요."); }
    finally { setBusy(false); lock.current = false; }
  }
  const options = result?.products.map(p => <option key={p.slug} value={p.slug}>{p.product_name}</option>);
  return <>
    <p role="status">{notice}</p>
    {!result ? <p role="status">{failed ? "목록을 불러오지 못했습니다." : "불러오는 중…"}
      {failed && <button onClick={() => refresh(page)}>다시 조회</button>}</p> :
      <>
        {!result.signedIn && <p><Link style={{textDecoration:"underline"}} href="/login">로그인</Link> 후 {inquiry ? "본인의 문의와 답변을 확인하세요." : "구매 후기를 작성할 수 있습니다."}</p>}
        {(!inquiry || result.signedIn) && <>
          <div className={styles.tools}>
            <select aria-label="상품 필터" disabled={busy} value={slug} onChange={e => { setSlug(e.target.value); refresh(0); }}>
              <option value="">전체 상품</option>{options}
            </select>
            <button disabled={busy} onClick={() => refresh(page)}>새로고침</button>
          </div>
          {!admin && result.signedIn && <details>
            <summary>{inquiry ? "비공개 문의 작성" : "구매 후기 작성"}</summary>
            <form onSubmit={e => { e.preventDefault(); void save(); }}>
              <fieldset disabled={busy}>
                {inquiry && !!result.previous?.length && <label>이전 주문번호
                  <select value={order} onChange={e => setOrder(e.target.value)}>
                    <option value="">일반 상품 문의</option>
                    {result.previous.map(number => <option key={number} value={number}>{number}</option>)}
                  </select>
                </label>}
                {!order && <label>상품<select required value={draft.product} onChange={e => setDraft({...draft, product: e.target.value})}>
                  <option value="">상품 선택</option>{options}</select></label>}
                {!inquiry && <label>평점<select value={draft.rating} onChange={e => setDraft({...draft, rating: e.target.value})}>
                  <option value="">선택 안 함</option>{[5,4,3,2,1].map(n => <option key={n} value={n}>{n}점</option>)}</select></label>}
                <label>내용<textarea required maxLength={4000} rows={5} value={draft.content}
                  onChange={e => setDraft({...draft, content: e.target.value})} placeholder="개인정보는 입력하지 마세요." /></label>
                {inquiry ? <small>문의와 답변은 본인과 담당 관리자만 확인합니다.</small> :
                  <label><input type="checkbox" checked={draft.secret} onChange={e => setDraft({...draft, secret: e.target.checked})} /> 비공개 후기 (해제하면 전체 공개)</label>}
                <button type="submit">{busy ? "등록 중…" : "등록"}</button>
              </fieldset>
            </form>
          </details>}
          {!result.items.length && <p>{inquiry ? "문의가 없습니다." : "등록된 후기가 없습니다."}</p>}
          {result.items.map((row,i) => <article key={i}>
            <small>{date(row.created_at)} · {inquiry || row.is_private ? "비공개" : "공개"} {row.rating && " · " + row.rating + "점"}</small>
            <h2>{row.products.product_name}</h2>
            <p>{row.content}</p>
            {inquiry && (row.answer_content ? <blockquote>답변 {row.answered_at && date(row.answered_at)}<p>{row.answer_content}</p></blockquote> : <small>답변 대기</small>)}
          </article>)}
          {(page > 0 || result.more) && <div className={styles.tools}>
            <button disabled={busy || !page} onClick={() => refresh(page-1)}>이전</button>{page+1}
            <button disabled={busy || !result.more} onClick={() => refresh(page+1)}>다음</button></div>}
        </>}
      </>}
  </>;
}
