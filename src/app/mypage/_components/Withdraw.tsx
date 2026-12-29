import { useState, type FormEvent } from "react";
import styles from "./Profile.module.css";

export default function Withdraw({ revision }: { revision: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    form.reset();
    try {
      const res = await fetch("/api/mypage/withdraw", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ revision, confirm: data.get("confirm"), password: data.get("password") }),
      });
      const result = await res.json();
      if (!res.ok || !result?.ok) {
        setError(result?.message || "탈퇴 처리 결과를 확인할 수 없습니다.");
        return;
      }
      if (result.message) setDone(result.message);
      else window.location.replace("/");
    } catch {
      setError("탈퇴 처리 결과를 확인할 수 없습니다. 새로고침 후 고객센터에 문의해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  if (done) return <div className={styles.editor}><p role="status">{done}</p>
    <button type="button" className={styles.edit} onClick={() => window.location.replace("/")}>홈으로</button>
  </div>;
  if (!open) return <button type="button" className={styles.edit} onClick={() => setOpen(true)}>회원 탈퇴</button>;
  return (
    <form className={styles.editor} onSubmit={submit}>
      <p>탈퇴하면 다시 로그인하거나 기존 주문을 조회할 수 없습니다. 주문번호를 미리 보관해 주세요.</p>
      <p>회원 프로필과 연락처를 삭제합니다. 기존 주문·결제·배송 기록, 게시글과 감사 기록은 남습니다.
        진행 중인 거래가 있으면 처리 완료 후 탈퇴할 수 있습니다.</p>
      <label>현재 비밀번호
        <input type="password" autoComplete="current-password" name="password" maxLength={1024} required />
      </label>
      <label>계속하려면 ‘탈퇴’를 입력하세요. 되돌릴 수 없습니다.
        <input name="confirm" pattern="탈퇴" autoComplete="off" required />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className={styles.buttons}>
        <button type="button" disabled={busy} onClick={() => { setOpen(false); setError(""); }}>취소</button>
        <button type="submit" disabled={busy}>{busy ? "처리 중…" : "회원 탈퇴 확정"}</button>
      </div>
    </form>
  );
}
