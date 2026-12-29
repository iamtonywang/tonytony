"use client";

import { useLanguage } from "@/lib/language";

import styles from "./PurchasePageClient.module.css";

type Props = {
  receiverName: string;
  receiverPhone: string;
  receiverEmail: string;
  onChange: (field: "receiverName" | "receiverPhone" | "receiverEmail", value: string) => void;
};

export default function ReceiverInfoSection({ receiverName, receiverPhone, receiverEmail, onChange }: Props) {
  const ko = useLanguage() === "ko";
  return (
    <section className={styles.section}>
      <h2 className={styles.title}>{ko ? "수령인 정보" : "Recipient Information"}</h2>
      <div className={styles.formRow}>
        <label className={styles.centeredText}>
          {ko ? "이름" : "Name"}
          <input value={receiverName} onChange={(e) => onChange("receiverName", e.target.value)} />
        </label>
      </div>
      <div className={styles.formRow}>
        <label className={styles.centeredText}>
          {ko ? "전화번호" : "Phone"}
          <input value={receiverPhone} onChange={(e) => onChange("receiverPhone", e.target.value)} />
        </label>
      </div>
      <div className={styles.formRow}>
        <label className={styles.centeredText}>
          {ko ? "이메일" : "Email"}
          <input value={receiverEmail} onChange={(e) => onChange("receiverEmail", e.target.value)} />
        </label>
      </div>
    </section>
  );
}

