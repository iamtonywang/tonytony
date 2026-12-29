import { notFound } from "next/navigation";
import { cash } from "../_server/cash";
import Ledger from "./Ledger";
import { shop } from "../_server/shop";
import styles from "../store.module.css";

export default async function Page() {
  if ((await cash({ operation: "access" })).state !== "ok") notFound();
  const summary=await shop();
  return <>
    <h1>매출·입금</h1>
    {summary && <div className={styles.grid}>
      <div className={styles.card}>직접 주문 누적 승인액<strong>{Number(summary.approved).toLocaleString("ko-KR")}원</strong></div>
      <div className={styles.card}>환불 완료액<strong>{Number(summary.refunded).toLocaleString("ko-KR")}원</strong></div>
      <div className={styles.card}>승인액에서 환불 차감<strong>{(Number(summary.approved)-Number(summary.refunded)).toLocaleString("ko-KR")}원</strong><small>결제 수수료 차감 전</small></div>
    </div>}
    <Ledger />
  </>;
}
