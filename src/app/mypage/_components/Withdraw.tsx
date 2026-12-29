import { useLanguage } from "@/lib/language";
import { useState, type FormEvent } from "react";
import { memberMessage } from "./memberMessage";
import styles from "./Profile.module.css";

export default function Withdraw({ revision }: { revision: string }) {
  const ko = useLanguage() === "ko";
  const unconfirmed = ko ? "탈퇴 처리 결과를 확인할 수 없습니다. 새로고침 후 고객센터에 문의해 주세요." : "We couldn’t confirm account closure. Refresh the page and contact support.";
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
        body: JSON.stringify({ revision, confirm: !ko && data.get("confirm") === "CLOSE" ? "탈퇴" : data.get("confirm"), password: data.get("password") }),
      });
      const result = await res.json();
      if (!res.ok || !result?.ok) {
        setError(memberMessage(result?.message, ko, unconfirmed));
        return;
      }
      if (result.message) setDone(ko ? result.message : "Your account has been closed. Please contact support to confirm sign-out and removal of sign-in details.");
      else window.location.replace("/");
    } catch {
      setError(unconfirmed);
    } finally {
      setBusy(false);
    }
  }

  if (done) return <div className={styles.editor}><p role="status">{done}</p>
    <button type="button" className={styles.edit} onClick={() => window.location.replace("/")}>{ko ? "홈으로" : "Home"}</button>
  </div>;
  if (!open) return <button type="button" className={styles.edit} onClick={() => setOpen(true)}>{ko ? "회원 탈퇴" : "Close account"}</button>;
  return (
    <form className={styles.editor} onSubmit={submit}>
      <p>{ko ? "탈퇴하면 다시 로그인하거나 기존 주문을 조회할 수 없습니다. 주문번호를 미리 보관해 주세요." : "Save your order numbers first. After closing your account, you cannot sign in or view existing orders."}</p>
      <p>{ko ? "회원 프로필과 연락처를 삭제합니다. 기존 주문·결제·배송 기록, 게시글과 감사 기록은 남습니다. 진행 중인 거래가 있으면 처리 완료 후 탈퇴할 수 있습니다." : "Your profile and contact details will be removed. Existing order, payment, delivery and audit records and posts will remain. Complete all open transactions first."}</p>
      <label>{ko ? "현재 비밀번호" : "Current password"}
        <input type="password" autoComplete="current-password" name="password" maxLength={1024} required />
      </label>
      <label>{ko ? "계속하려면 ‘탈퇴’를 입력하세요. 되돌릴 수 없습니다." : "Type CLOSE to continue. This cannot be undone."}
        <input name="confirm" pattern={ko ? "탈퇴" : "CLOSE"} autoComplete="off" required />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className={styles.buttons}>
        <button type="button" disabled={busy} onClick={() => { setOpen(false); setError(""); }}>{ko ? "취소" : "Cancel"}</button>
        <button type="submit" disabled={busy}>{busy ? ko ? "처리 중…" : "Closing…" : ko ? "회원 탈퇴 확정" : "Confirm account closure"}</button>
      </div>
    </form>
  );
}
