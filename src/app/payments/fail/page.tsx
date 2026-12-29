import Link from "next/link";
import { Copy } from "@/lib/language";
import styles from "../status.module.css";

export default function PaymentFailure() {
  return <section className={styles.status}>
    <h1><Copy en="Payment not completed" ko="결제가 완료되지 않았습니다." /></h1>
    <p><Copy en="Check your orders before trying to pay again." ko="다시 결제하기 전에 주문 내역을 확인해 주세요." /></p>
    <Link href="/mypage?tab=orders"><Copy en="View orders" ko="주문 내역 확인" /></Link>
  </section>;
}
