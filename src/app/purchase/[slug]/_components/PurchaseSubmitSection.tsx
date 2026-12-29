"use client";

import styles from "./PurchasePageClient.module.css";

type Props = {
  isSubmitting: boolean;
  submitMessage: string | null;
  locked: boolean;
  complete: boolean;
  label: string;
  agreeToTerms: boolean;
  onAgreeChange: (value: boolean) => void;
  onSubmitClick: () => void;
};

export default function PurchaseSubmitSection({
  isSubmitting,
  submitMessage,
  locked, complete, label,
  agreeToTerms,
  onAgreeChange,
  onSubmitClick,
}: Props) {
  return (
    <section className={styles.section}>
      <h2 className={styles.title}>주문 확인</h2>
      <p className={styles.submitNote}>
        <a href="/terms" target="_blank" rel="noopener noreferrer">이용약관</a> ·{" "}
        <a href="/terms#returns" target="_blank" rel="noopener noreferrer">취소·반품 안내</a> ·{" "}
        <a href="/privacy" target="_blank" rel="noopener noreferrer">개인정보처리방침</a>
      </p>
      <div>
        <div className={styles.formRow}>
          <label className={`${styles.centeredText} ${styles.termsText}`}>
            <input
              type="checkbox"
              checked={agreeToTerms} disabled={locked || isSubmitting}
              onChange={(e) => onAgreeChange(e.target.checked)}
            />
            이용약관을 확인하고 동의합니다.
          </label>
        </div>
        <button type="button" onClick={onSubmitClick} disabled={isSubmitting || complete}>
          {complete ? "접수 완료" : isSubmitting ? "확인 중..." : label}
        </button>
        {submitMessage ? <p role="status" className={styles.submitNote}>{submitMessage}</p> : null}
      </div>
    </section>
  );
}

