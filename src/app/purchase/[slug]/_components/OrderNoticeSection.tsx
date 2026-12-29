"use client";

import { useLanguage } from "@/lib/language";

import styles from "./PurchasePageClient.module.css";

export default function OrderNoticeSection() {
  const ko = useLanguage() === "ko";
  return (
    <section className={styles.section}>
      <h2 className={styles.title}>{ko ? "주문 안내" : "How to order"}</h2>
      <p className={`${styles.submitNote} ${styles.noticeText}`}>{ko ? "최종 금액과 배송지를 확인한 후 주문을 접수하고 카드 결제를 진행해 주세요. 접수 후 결제 상태는 마이페이지에서 확인할 수 있습니다." : "Check the total and shipping address before submitting your order. Then pay by card. You can check your payment status on My Page."}</p>
    </section>
  );
}

