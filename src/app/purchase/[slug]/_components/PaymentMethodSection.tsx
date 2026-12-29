"use client";

import { useLanguage } from "@/lib/language";

import styles from "./PurchasePageClient.module.css";

type Props = {
  paymentMethod: string;
  onChange: (field: "paymentMethod", value: string) => void;
};

export default function PaymentMethodSection({ paymentMethod, onChange }: Props) {
  const ko = useLanguage() === "ko";
  return (
    <section className={styles.section}>
      <h2 className={styles.title}>{ko ? "결제 수단" : "Payment Method"}</h2>
      <div className={styles.formRow}>
        <div className={styles.paymentWrap}>
          <button
            type="button"
            aria-pressed={paymentMethod === "card"}
            className={`${styles.paymentItem} ${paymentMethod === "card" ? styles.active : ""}`}
            onClick={() => onChange("paymentMethod", "card")}
          >
            {ko ? "카드" : "Card"}
          </button>

        </div>
      </div>
    </section>
  );
}

