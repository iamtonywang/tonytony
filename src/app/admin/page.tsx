import NavigationStatus from "./NavigationStatus";
import { getLanguage } from "@/lib/languageServer";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAdminSession } from "./_server/getAdminSession";
import { startDashboardReads } from "./_server/getAdminDashboardSummary";
import { shop } from "./_server/shop";
import styles from "./store.module.css";

export default async function Page() {
  const [language, session] = await Promise.all([getLanguage(), getAdminSession()]);
  if (!session.isAdmin) redirect("/");
  const ko = language === "ko";
  const summary = startDashboardReads();
  const store = shop();
  const loading = ko ? "현황을 불러오는 중입니다." : "Loading store overview…";
  const placeholder = <div className={styles.card} aria-hidden="true">{loading}</div>;
  return <main>
    <h1>{ko ? "쇼핑몰 현황" : "Store overview"}</h1>
    <Suspense fallback={<p role="status">{loading}</p>}>
      <StoreStatus result={store} ko={ko} />
    </Suspense>
    <div className={styles.grid}>
      <Suspense fallback={placeholder}>
        <RecordCard area="orders" result={summary.orders} ko={ko} />
      </Suspense>
      <Suspense fallback={placeholder}>
        <RecordCard area="refunds" result={summary.refunds} ko={ko} />
      </Suspense>
      <Link prefetch={false} href="/admin/fulfillment" className={styles.card}>{ko ? "주문 처리" : "Fulfillment"}<strong>{ko ? "배송·반품 →" : "Shipping & returns →"}</strong><small>{ko ? "주문 선택 및 처리 이력" : "Select an order and view its history"}</small><NavigationStatus /></Link>
      <Suspense fallback={<>{placeholder}{placeholder}</>}>
        <StoreCards result={store} ko={ko} />
      </Suspense>
      <Suspense fallback={placeholder}>
        <RecordCard area="users" result={summary.users} ko={ko} />
      </Suspense>
      <Suspense fallback={placeholder}>
        <VisitCard result={summary.visits} ko={ko} />
      </Suspense>
    </div>
  </main>;
}

type Summary = ReturnType<typeof startDashboardReads>;
type StoreProps = { result: ReturnType<typeof shop>; ko: boolean };

async function StoreStatus({ result, ko }: StoreProps) {
  const store = await result;
  if (!store) return <p role="alert">{ko ? "운영자 권한 또는 연결 상태를 확인하세요." : "Check the store owner permissions and database connection."}</p>;
  return <p>{ko ? "주문 처리 정책" : "Order processing"} {store.ready?(ko ? "준비됨" : "Ready"):(ko ? "확인 필요" : "Needs attention")} {ko ? "· 판매 설정 켜짐" : "· Sales enabled for"} {store.items.filter(i=>i.enabled).length}{ko ? "종" : " products"}</p>;
}

async function RecordCard({ area, result, ko }: {
  area: "orders" | "refunds" | "users";
  result: Summary["orders"];
  ko: boolean;
}) {
  const count = await result;
  if (count === null) return null;
  if (!count) return <p className={styles.card} role="alert">{ko ? "일부 통계를 불러오지 못했습니다." : "Some statistics are unavailable."}</p>;
  if (area === "orders") return <Link prefetch={false} href="/admin/orders" className={styles.card}>{ko ? "주문 내역" : "Orders"}<strong>{count.total}{ko ? "건" : ""}</strong><small>{ko ? "결제 대기" : "Awaiting payment"} {count.pending}{ko ? "건" : ""}</small><NavigationStatus /></Link>;
  if (area === "refunds") return <Link prefetch={false} href="/admin/refunds" className={styles.card}>{ko ? "취소·환불" : "Cancellations & refunds"}<strong>{ko ? "요청" : "Requested"} {count.pending}{ko ? "건" : ""}</strong><small>{ko ? "승인" : "Approved"} {count.approved}{ko ? "건 · 전체" : " · Total"} {count.total}{ko ? "건" : ""}</small><NavigationStatus /></Link>;
  return <Link prefetch={false} href="/admin/users" className={styles.card}>{ko ? "회원" : "Members"}<strong>{count.total}{ko ? "명" : ""}</strong><small>{ko ? "최근 7일 가입" : "Joined in the last 7 days"} {count.recent}{ko ? "명" : ""} · {ko ? "탈퇴 제외" : "Excludes closed accounts"}</small><NavigationStatus /></Link>;
}

async function StoreCards({ result, ko }: StoreProps) {
  const store = await result;
  if (!store) return null;
  const zero = store.items.filter(i => i.qty === 0).length;
  const unknown = store.items.filter(i => i.qty === null).length;
  return <>
    <Link prefetch={false} href="/admin/products" className={styles.card}>{ko ? "상품" : "Products"} {store.items.length}{ko ? "종" : ""}<strong>{ko ? "재고 소진" : "Out of stock"} {zero}{ko ? "종" : ""}</strong><small>{ko ? "재고 미등록" : "Stock not set"} {unknown}{ko ? "종" : ""}</small><NavigationStatus /></Link>
    <Link prefetch={false} href="/admin/cash" className={styles.card}>{ko ? "직접 주문 누적 승인액" : "Payments approved for direct orders"}<strong>{Number(store.approved).toLocaleString(ko ? "ko-KR" : "en-US")}{ko ? "원" : " KRW"}</strong><small>{ko ? "환불 완료" : "Refunded"} {Number(store.refunded).toLocaleString(ko ? "ko-KR" : "en-US")}{ko ? "원 · 입금 대조 →" : " KRW · Reconcile deposits →"}</small><NavigationStatus /></Link>
  </>;
}

async function VisitCard({ result, ko }: { result: Summary["visits"]; ko: boolean }) {
  const visits = await result;
  return <div className={styles.card} id="visits">{ko ? "오늘의 고유 방문 식별자 (KST)" : "Unique visitors today (KST)"}<strong>{visits.totalLabel}</strong><small>{ko ? visits.subLabel : visits.week === undefined ? "Visit statistics unavailable." : "Last 7 days (KST) · " + visits.week}</small><small>{ko ? "회원 계정과 비회원 브라우저를 각각 집계합니다." : "Member accounts and guest browsers are counted separately."}</small></div>;
}
