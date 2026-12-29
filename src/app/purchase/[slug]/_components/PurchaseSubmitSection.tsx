"use client";

import { useLanguage } from "@/lib/language";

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
  const ko = useLanguage() === "ko";
  return (
    <section className={styles.section}>
      <h2 className={styles.title}>{ko ? "주문 확인" : "Review your order"}</h2>
      <p className={styles.submitNote}>
        <a href="/terms" target="_blank" rel="noopener noreferrer">{ko ? "이용약관" : "Terms of Use"}</a> ·{" "}
        <a href="/terms#returns" target="_blank" rel="noopener noreferrer">{ko ? "취소·반품 안내" : "Cancellations and returns"}</a> ·{" "}
        <a href="/privacy" target="_blank" rel="noopener noreferrer">{ko ? "개인정보처리방침" : "Privacy Policy"}</a>
      </p>
      <div>
        <div className={styles.formRow}>
          <label className={`${styles.centeredText} ${styles.termsText}`}>
            <input
              type="checkbox"
              checked={agreeToTerms} disabled={locked || isSubmitting}
              onChange={(e) => onAgreeChange(e.target.checked)}
            />
            {ko ? "이용약관을 확인하고 동의합니다." : "I have read and agree to the Terms of Use."}
          </label>
        </div>
        <button type="button" onClick={onSubmitClick} disabled={isSubmitting || complete}>
          {complete ? (ko ? "접수 완료" : "Order received") : isSubmitting ? (ko ? "확인 중..." : "Checking…") : label}
        </button>
        {submitMessage ? <p role="status" className={styles.submitNote}>{submitMessage}</p> : null}
      </div>
    </section>
  );
}

