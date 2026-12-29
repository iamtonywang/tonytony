import { getLanguage } from "@/lib/languageServer";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminSession } from "./_server/getAdminSession";
import { getAdminDashboardSummary } from "./_server/getAdminDashboardSummary";
import { shop } from "./_server/shop";
import styles from "./store.module.css";

export default async function Page() {
  const ko = (await getLanguage()) === "ko";
  if (!(await getAdminSession()).isAdmin) redirect("/");
  const [summary,store]=await Promise.all([getAdminDashboardSummary(),shop()]);
  const zero=store?.items.filter(i=>i.qty===0).length;
  const unknown=store?.items.filter(i=>i.qty===null).length;
  return <main>
    <h1>{ko ? "쇼핑몰 현황" : "Store overview"}</h1>
    {!store ? <p role="alert">{ko ? "운영자 권한 또는 연결 상태를 확인하세요." : "Check the store owner permissions and database connection."}</p> :
      <p>{ko ? "주문 처리 정책" : "Order processing"} {store.ready?(ko ? "준비됨" : "Ready"):(ko ? "확인 필요" : "Needs attention")} {ko ? "· 판매 설정 켜짐" : "· Sales enabled for"} {store.items.filter(i=>i.enabled).length}{ko ? "종" : " products"}</p>}
    <div className={styles.grid}>
      {summary.orders && <Link href="/admin/orders" className={styles.card}>{ko ? "주문 내역" : "Orders"}<strong>{summary.orders.total}{ko ? "건" : ""}</strong><small>{ko ? "결제 대기" : "Awaiting payment"} {summary.orders.pending}{ko ? "건" : ""}</small></Link>}
      {summary.refunds && <Link href="/admin/refunds" className={styles.card}>{ko ? "취소·환불" : "Cancellations & refunds"}<strong>{ko ? "요청" : "Requested"} {summary.refunds.pending}{ko ? "건" : ""}</strong><small>{ko ? "승인" : "Approved"} {summary.refunds.approved}{ko ? "건 · 전체" : " · Total"} {summary.refunds.total}{ko ? "건" : ""}</small></Link>}
      <Link href="/admin/fulfillment" className={styles.card}>{ko ? "주문 처리" : "Fulfillment"}<strong>{ko ? "배송·반품 →" : "Shipping & returns →"}</strong><small>{ko ? "주문 선택 및 처리 이력" : "Select an order and view its history"}</small></Link>
      {store && <Link href="/admin/products" className={styles.card}>{ko ? "상품" : "Products"} {store.items.length}{ko ? "종" : ""}<strong>{ko ? "재고 소진" : "Out of stock"} {zero}{ko ? "종" : ""}</strong><small>{ko ? "재고 미등록" : "Stock not set"} {unknown}{ko ? "종" : ""}</small></Link>}
      {store && <Link href="/admin/cash" className={styles.card}>{ko ? "직접 주문 누적 승인액" : "Payments approved for direct orders"}<strong>{Number(store.approved).toLocaleString(ko ? "ko-KR" : "en-US")}{ko ? "원" : " KRW"}</strong><small>{ko ? "환불 완료" : "Refunded"} {Number(store.refunded).toLocaleString(ko ? "ko-KR" : "en-US")}{ko ? "원 · 입금 대조 →" : " KRW · Reconcile deposits →"}</small></Link>}
      {summary.users && <Link href="/admin/users" className={styles.card}>{ko ? "회원" : "Members"}<strong>{summary.users.total}{ko ? "명" : ""}</strong><small>{ko ? "최근 7일 가입" : "Joined in the last 7 days"} {summary.users.recent}{ko ? "명" : ""}</small></Link>}
      <div className={styles.card} id="visits">{ko ? "오늘의 고유 방문 식별자 (KST)" : "Unique visitors today (KST)"}<strong>{summary.visits.totalLabel}</strong><small>{ko ? summary.visits.subLabel : summary.visits.week === undefined ? "Visit statistics unavailable." : "Last 7 days (KST) · " + summary.visits.week}</small><small>{ko ? "회원 계정과 비회원 브라우저를 각각 집계합니다." : "Member accounts and guest browsers are counted separately."}</small></div>
    </div>
    {[summary.users,summary.orders,summary.refunds].includes(undefined) && <p role="alert">{ko ? "일부 통계를 불러오지 못했습니다." : "Some statistics are unavailable."}</p>}
  </main>;
}
