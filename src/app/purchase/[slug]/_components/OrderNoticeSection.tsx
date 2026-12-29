import styles from "./PurchasePageClient.module.css";

export default function OrderNoticeSection() {
  return (
    <section className={styles.section}>
      <h2 className={styles.title}>주문 안내</h2>
      <p className={`${styles.submitNote} ${styles.noticeText}`}>최종 금액과 배송지를 확인한 후 주문을 접수하고 카드 결제를 진행해 주세요. 접수 후 결제 상태는 마이페이지에서 확인할 수 있습니다.</p>
    </section>
  );
}

