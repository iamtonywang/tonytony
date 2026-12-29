"use client";

import { useLanguage } from "@/lib/language";

import styles from "./PurchasePageClient.module.css";

type Props = {
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  onChange: (field: "buyerName" | "buyerPhone" | "buyerEmail", value: string) => void;
};

export default function BuyerInfoSection({ buyerName, buyerPhone, buyerEmail, onChange }: Props) {
  const ko = useLanguage() === "ko";
  return (
    <section className={styles.section}>
      <h2 className={styles.title}>{ko ? "주문자 정보" : "Buyer Information"}</h2>
      <div className={styles.formRow}>
        <label className={styles.centeredText}>
          {ko ? "이름 (선택)" : "Name (optional)"}
          <input value={buyerName} onChange={(e) => onChange("buyerName", e.target.value)} />
        </label>
      </div>
      <div className={styles.formRow}>
        <label className={styles.centeredText}>
          {ko ? "전화번호" : "Phone"}
          <input value={buyerPhone} onChange={(e) => onChange("buyerPhone", e.target.value)} />
        </label>
      </div>
      <div className={styles.formRow}>
        <label className={styles.centeredText}>
          {ko ? "이메일 (선택)" : "Email (optional)"}
          <input value={buyerEmail} onChange={(e) => onChange("buyerEmail", e.target.value)} />
        </label>
      </div>
    </section>
  );
}

