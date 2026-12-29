import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminSession } from "./_server/getAdminSession";
import { getAdminDashboardSummary } from "./_server/getAdminDashboardSummary";
import { shop } from "./_server/shop";
import styles from "./store.module.css";

export default async function Page() {
  if (!(await getAdminSession()).isAdmin) redirect("/");
  const [summary,store]=await Promise.all([getAdminDashboardSummary(),shop()]);
  const zero=store?.items.filter(i=>i.qty===0).length;
  const unknown=store?.items.filter(i=>i.qty===null).length;
  return <main>
    <h1>쇼핑몰 현황</h1>
    {!store ? <p role="alert">운영자 권한 또는 연결 상태를 확인하세요.</p> :
      <p>주문 처리 정책 {store.ready?"준비됨":"확인 필요"} · 판매 설정 켜짐 {store.items.filter(i=>i.enabled).length}종</p>}
    <div className={styles.grid}>
      {summary.orders && <Link href="/admin/orders" className={styles.card}>주문 내역<strong>{summary.orders.total}건</strong><small>결제 대기 {summary.orders.pending}건</small></Link>}
      {summary.refunds && <Link href="/admin/refunds" className={styles.card}>취소·환불<strong>요청 {summary.refunds.pending}건</strong><small>승인 {summary.refunds.approved}건 · 전체 {summary.refunds.total}건</small></Link>}
      <Link href="/admin/fulfillment" className={styles.card}>주문 처리<strong>배송·반품 →</strong><small>주문 선택 및 처리 이력</small></Link>
      {store && <Link href="/admin/products" className={styles.card}>상품 {store.items.length}종<strong>재고 소진 {zero}종</strong><small>재고 미등록 {unknown}종</small></Link>}
      {store && <Link href="/admin/cash" className={styles.card}>직접 주문 누적 승인액<strong>{Number(store.approved).toLocaleString("ko-KR")}원</strong><small>환불 완료 {Number(store.refunded).toLocaleString("ko-KR")}원 · 입금 대조 →</small></Link>}
      {summary.users && <Link href="/admin/users" className={styles.card}>회원<strong>{summary.users.total}명</strong><small>최근 7일 가입 {summary.users.recent}명</small></Link>}
      <div className={styles.card} id="visits">오늘의 고유 방문 식별자 (KST)<strong>{summary.visits.totalLabel}</strong><small>{summary.visits.subLabel}</small><small>회원 계정과 비회원 브라우저를 각각 집계합니다.</small></div>
    </div>
    {[summary.users,summary.orders,summary.refunds].includes(undefined) && <p role="alert">일부 통계를 불러오지 못했습니다.</p>}
  </main>;
}
