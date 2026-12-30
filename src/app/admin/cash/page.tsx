import { getLanguage } from "@/lib/languageServer";
import { notFound } from "next/navigation";
import { cash } from "../_server/cash";
import Ledger, { type Report } from "./Ledger";
import { allowInitialList } from "../_server/initial";
import { shop } from "../_server/shop";
import styles from "../store.module.css";

function visibleReport(report: Report): Report {
  return {
    batches: report.batches.map(({ ref, reference, lines, expected, received, gross, fee, net, statementGap, bankGap, status }) => ({
      ref, reference, expected, received, gross, fee, net, statementGap, bankGap, status,
      lines: lines.map(({ order, gross, fee }) => ({ order, gross, fee })),
    })),
    missing: report.missing.map(({ order, amount }) => ({ order, amount })),
    alerts: report.alerts.map(({ order, local, hint, observed, checked_at, unclaimed }) =>
      ({ order, local, hint, observed, checked_at, unclaimed })),
    issues: report.issues.map(({ batch, reference, recorded, result, amount, lines }) => ({
      batch, reference, recorded, result, amount,
      lines: lines?.map(({ order, gross, fee }) => ({ order, gross, fee })),
    })),
  };
}

export default async function Page() {
  const load = await allowInitialList();
  // Both operations check the same active administrator and cash grant in the RPC.
  const [language, access, summary] = await Promise.all([
    getLanguage(), cash(load ? { operation: "list", page: 0 } : { operation: "access" }), shop(),
  ]);
  if (access.state !== "ok") notFound();
  const ko = language === "ko";
  return <>
    <h1>{ko ? "매출·입금" : "Sales & deposits"}</h1>
    {summary && <div className={styles.grid}>
      <div className={styles.card}>{ko ? "직접 주문 누적 승인액" : "Payments approved for direct orders"}<strong>{Number(summary.approved).toLocaleString(ko ? "ko-KR" : "en-US")}{ko ? "원" : " KRW"}</strong></div>
      <div className={styles.card}>{ko ? "환불 완료액" : "Refunds issued"}<strong>{Number(summary.refunded).toLocaleString(ko ? "ko-KR" : "en-US")}{ko ? "원" : " KRW"}</strong></div>
      <div className={styles.card}>{ko ? "승인액에서 환불 차감" : "Payments less refunds"}<strong>{(Number(summary.approved)-Number(summary.refunded)).toLocaleString(ko ? "ko-KR" : "en-US")}{ko ? "원" : " KRW"}</strong><small>{ko ? "결제 수수료 차감 전" : "Before payment processing fees"}</small></div>
    </div>}
    <Ledger initial={load ? visibleReport(access.data) : null} />
  </>;
}
