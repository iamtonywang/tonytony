"use client";
import { useLanguage } from "@/lib/language";
import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import type { Kind } from "../_server/boardAccess";
import styles from "./board.module.css";

type Post = { id: string; version: string; product: string; created: string; status: string;
  content: string | null; answer: string | null; private: boolean; rating: number | null };
type Entry = { action: string; admin: string; at: string; reason: string | null;
  answer: string | null; answerBy: string | null; answeredAt: string | null };
export type Listing = { items: Post[]; rights: string[]; more: boolean };
type Action = "answer" | "hide" | "history";
async function request(ko: boolean, payload: object) {
  const res = await fetch("/api/admin/boards", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(res.status === 403 ? (ko ? "권한을 확인해 주세요." : "Check your permissions.") :
    res.status === 409 ? (ko ? "다른 관리자가 먼저 처리했습니다. 목록을 다시 확인하세요." : "This post has already changed. Refresh the list.") :
      (ko ? "결과를 확인하지 못했습니다. 다시 제출하기 전에 목록과 이력을 확인하세요." : "Could not verify the result. Check the list and history before submitting again."));
  return res.json();
}

export default function Moderation({ kinds, initial }: { kinds: Kind[]; initial: Listing | null }) {
  const ko = useLanguage() === "ko";
  const names = { inquiry: (ko ? "문의" : "Inquiries"), review: (ko ? "후기" : "Reviews"), answer: (ko ? "답변" : "Reply"), hide: (ko ? "숨김" : "Hide"), history: (ko ? "처리 이력" : "History") };
  const date = (s: string) => new Date(s).toLocaleString(ko ? "ko-KR" : "en-US", { timeZone: "Asia/Seoul" });
  const [kind, setKind] = useState(kinds[0]);
  const [page, setPage] = useState(0);
  const [tick, setTick] = useState(0);
  const [list, setList] = useState(initial);
  const [seeded] = useState(initial !== null);
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<{ id: string; version: string; action: Action } | null>(null);
  const [events, setEvents] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);

  function refresh(nextKind: Kind, nextPage: number, message = "") {
    setSelected(null); setEvents([]); setList(null); setNotice(message);
    setKind(nextKind); setPage(nextPage); setTick(t => t + 1);
  }
  const fetchList = useEffectEvent((kind: Kind, page: number) => request(ko, { kind, action: "list", page }));
  const listFailed = useEffectEvent(() => setNotice(ko ? "목록을 불러올 수 없습니다. 권한과 연결을 확인하세요." : "Could not load the list. Check permissions and connectivity."));
  useEffect(() => {
    if (seeded && tick === 0) return;
    let current = true;
    fetchList(kind, page).then(data => {
      if (current) setList(data);
    }).catch(() => { if (current) listFailed(); });
    return () => { current = false; };
  }, [kind, page, tick, seeded]);

  async function processPost(post: Post, action: Action, value?: string) {
    setBusy(true);
    try {
      const data = await request(ko, { kind, action, id: post.id, version: post.version, value });
      if (action === "history") {
        setSelected({ id: post.id, version: post.version, action }); setEvents(data.items); setNotice("");
      } else refresh(kind, page, action === "answer" ? (ko ? "답변을 등록했습니다." : "Reply posted.") : (ko ? "게시글을 숨겼습니다." : "Post hidden."));
    } catch (error) {
      refresh(kind, page, error instanceof Error ? error.message : (ko ? "다시 확인해 주세요." : "Please check again."));
    } finally { setBusy(false); }
  }

  return <main data-ready28={list ? "boards" : undefined} className={styles.box}>
    <Link prefetch={false} href="/admin">{ko ? "← 관리자 홈" : "← Dashboard"}</Link>
    <h1>{ko ? "통합 게시판 관리" : "Board management"}</h1>
    <div className={styles.bar}>
      {kinds.map(k => <button key={k} disabled={busy} aria-pressed={kind === k}
        onClick={() => refresh(k, 0)}>{names[k]}</button>)}
      <button disabled={busy} onClick={() => refresh(kind, page)}>{ko ? "새로고침" : "Refresh"}</button>
    </div>
    <p role="status">{notice || (!list ? (ko ? "목록을 불러오는 중입니다." : "Loading posts…") : "")}</p>
    {list?.items.length === 0 && <p>{ko ? "표시할 게시글이 없습니다." : "No posts to display."}</p>}
    {list?.items.map(post => {
      const hidden = post.status === "hidden";
      // Never submit an old draft against a newer server revision.
      const active = selected?.id === post.id && selected.version === post.version ? selected.action : null;
      return <article key={post.id}>
        <strong>{post.product || (ko ? "상품 미지정" : "No product selected")} · {hidden ? (ko ? "숨김 처리됨" : "Hidden") :
          kind === "inquiry" ? post.answer ? (ko ? "답변 완료" : "Answered") : (ko ? "답변 대기" : "Awaiting reply") : post.private ? (ko ? "비공개 후기" : "Private review") : (ko ? "공개 후기" : "Public review")}</strong>
        <p>#{post.id} · {date(post.created)} {post.rating ? " · ★ " + post.rating : ""}</p>
        {post.content && <p>{post.content}</p>}
        {post.answer && <blockquote>{ko ? "답변 ·" : "Reply ·"} {post.answer}</blockquote>}
        <div className={styles.bar}>
          {(["answer", "hide", "history"] as const).map(action =>
            list.rights.includes(action) && (action === "history" || !hidden) &&
            (action !== "answer" || (kind === "inquiry" && post.status === "active")) &&
            <button key={action} disabled={busy} onClick={() => {
              if (action === "history") void processPost(post, action);
              else { setSelected({ id: post.id, version: post.version, action }); setEvents([]); }
            }}>{names[action]}</button>)}
          {active && <button disabled={busy} onClick={() => { setSelected(null); setEvents([]); }}>{ko ? "닫기" : "Close"}</button>}
        </div>
        {active === "history" ? <section>
          {!events.length && <p>{ko ? "기록된 처리가 없습니다." : "No actions recorded."}</p>}
          {events.map(e => <blockquote key={e.action}>
            {e.action === "answer" ? (ko ? "답변" : "Reply") : (ko ? "숨김" : "Hide")} {ko ? "· 관리자 #" : "· Admin #"}{e.admin} · {date(e.at)}
            {e.reason && <p>{ko ? "사유 ·" : "Reason ·"} {e.reason}</p>}
            {e.answer && <p>{ko ? "답변 ·" : "Reply ·"} {e.answer} {ko ? "· 관리자 #" : "· Admin #"}{e.answerBy} {e.answeredAt && date(e.answeredAt)}</p>}
          </blockquote>)}
        </section> : active && <form key={active} onSubmit={event => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get("value") || "").trim();
          if (value) void processPost(post, active, value);
        }}>
          <label>{active === "answer" ? (ko ? "작성자에게 전달할 답변" : "Reply to the author") : (ko ? "내부 기록용 숨김 사유" : "Internal reason for hiding this post")}
            <textarea name="value" required disabled={busy} maxLength={active === "answer" ? 4000 : 300} />
          </label>
          <button disabled={busy}>{active === "answer" ? (ko ? "답변 등록" : "Post reply") : (ko ? "숨김 확정" : "Confirm and hide")}</button>
        </form>}
      </article>;
    })}
    <div className={styles.bar}>
      <button disabled={busy || !page} onClick={() => refresh(kind, page - 1)}>{ko ? "이전" : "Previous"}</button>
      {page + 1}
      <button disabled={busy || !list?.more || page >= 99999} onClick={() => refresh(kind, page + 1)}>{ko ? "다음" : "Next"}</button>
    </div>
  </main>;
}
