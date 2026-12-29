"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Kind } from "../_server/boardAccess";
import styles from "./board.module.css";

type Post = { id: string; version: string; product: string; created: string; status: string;
  content: string | null; answer: string | null; private: boolean; rating: number | null };
type Entry = { action: string; admin: string; at: string; reason: string | null;
  answer: string | null; answerBy: string | null; answeredAt: string | null };
type Listing = { items: Post[]; rights: string[]; more: boolean };
type Action = "answer" | "hide" | "history";
const names = { inquiry: "문의", review: "후기", answer: "답변", hide: "숨김", history: "처리 이력" };
const date = (s: string) => new Date(s).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
async function request(payload: object) {
  const res = await fetch("/api/admin/boards", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(res.status === 403 ? "권한을 확인해 주세요." :
    res.status === 409 ? "다른 관리자가 먼저 처리했습니다. 목록을 다시 확인하세요." :
      "결과를 확인하지 못했습니다. 다시 제출하기 전에 목록과 이력을 확인하세요.");
  return res.json();
}

export default function Moderation({ kinds }: { kinds: Kind[] }) {
  const [kind, setKind] = useState(kinds[0]);
  const [page, setPage] = useState(0);
  const [tick, setTick] = useState(0);
  const [list, setList] = useState<Listing | null>(null);
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<{ id: string; action: Action } | null>(null);
  const [events, setEvents] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);

  function refresh(nextKind: Kind, nextPage: number, message = "") {
    setSelected(null); setEvents([]); setList(null); setNotice(message);
    setKind(nextKind); setPage(nextPage); setTick(t => t + 1);
  }
  useEffect(() => {
    let current = true;
    request({ kind, action: "list", page }).then(data => {
      if (current) setList(data);
    }).catch(() => { if (current) setNotice("목록을 불러올 수 없습니다. 권한과 연결을 확인하세요."); });
    return () => { current = false; };
  }, [kind, page, tick]);

  async function processPost(post: Post, action: Action, value?: string) {
    setBusy(true);
    try {
      const data = await request({ kind, action, id: post.id, version: post.version, value });
      if (action === "history") {
        setSelected({ id: post.id, action }); setEvents(data.items); setNotice("");
      } else refresh(kind, page, action === "answer" ? "답변을 등록했습니다." : "게시글을 숨겼습니다.");
    } catch (error) {
      refresh(kind, page, error instanceof Error ? error.message : "다시 확인해 주세요.");
    } finally { setBusy(false); }
  }

  return <main className={styles.box}>
    <Link href="/admin">← 관리자 홈</Link>
    <h1>통합 게시판 관리</h1>
    <div className={styles.bar}>
      {kinds.map(k => <button key={k} disabled={busy} aria-pressed={kind === k}
        onClick={() => refresh(k, 0)}>{names[k]}</button>)}
      <button disabled={busy} onClick={() => refresh(kind, page)}>새로고침</button>
    </div>
    <p role="status">{notice || (!list ? "목록을 불러오는 중입니다." : "")}</p>
    {list?.items.length === 0 && <p>표시할 게시글이 없습니다.</p>}
    {list?.items.map(post => {
      const hidden = post.status === "hidden";
      const active = selected?.id === post.id ? selected.action : null;
      return <article key={post.id}>
        <strong>{post.product || "상품 미지정"} · {hidden ? "숨김 처리됨" :
          kind === "inquiry" ? post.answer ? "답변 완료" : "답변 대기" : post.private ? "비공개 후기" : "공개 후기"}</strong>
        <p>#{post.id} · {date(post.created)} {post.rating ? " · ★ " + post.rating : ""}</p>
        {post.content && <p>{post.content}</p>}
        {post.answer && <blockquote>답변 · {post.answer}</blockquote>}
        <div className={styles.bar}>
          {(["answer", "hide", "history"] as const).map(action =>
            list.rights.includes(action) && (action === "history" || !hidden) &&
            (action !== "answer" || (kind === "inquiry" && post.status === "active")) &&
            <button key={action} disabled={busy} onClick={() => {
              if (action === "history") void processPost(post, action);
              else { setSelected({ id: post.id, action }); setEvents([]); }
            }}>{names[action]}</button>)}
          {active && <button disabled={busy} onClick={() => { setSelected(null); setEvents([]); }}>닫기</button>}
        </div>
        {active === "history" ? <section>
          {!events.length && <p>기록된 처리가 없습니다.</p>}
          {events.map(e => <blockquote key={e.action}>
            {e.action === "answer" ? "답변" : "숨김"} · 관리자 #{e.admin} · {date(e.at)}
            {e.reason && <p>사유 · {e.reason}</p>}
            {e.answer && <p>답변 · {e.answer} · 관리자 #{e.answerBy} {e.answeredAt && date(e.answeredAt)}</p>}
          </blockquote>)}
        </section> : active && <form key={active} onSubmit={event => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get("value") || "").trim();
          if (value) void processPost(post, active, value);
        }}>
          <label>{active === "answer" ? "작성자에게 전달할 답변" : "내부 기록용 숨김 사유"}
            <textarea name="value" required disabled={busy} maxLength={active === "answer" ? 4000 : 300} />
          </label>
          <button disabled={busy}>{active === "answer" ? "답변 등록" : "숨김 확정"}</button>
        </form>}
      </article>;
    })}
    <div className={styles.bar}>
      <button disabled={busy || !page} onClick={() => refresh(kind, page - 1)}>이전</button>
      {page + 1}
      <button disabled={busy || !list?.more || page >= 99999} onClick={() => refresh(kind, page + 1)}>다음</button>
    </div>
  </main>;
}
