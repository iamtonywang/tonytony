import "server-only";
import { getSupabaseServerReadonlyClient } from "@/lib/supabase/server-readonly";
import { records, type Area } from "./records";

async function counts(area: Area) {
  const { state, data } = await records(area, "summary");
  if (state === "denied") return null;
  const valid = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  if (state !== "ok" || !valid(data?.total) ||
      !valid(area === "users" ? data.recent : data.pending) ||
      (area === "refunds" && !valid(data.approved))) return undefined;
  return { total: Number(data.total), recent: data.recent as number | undefined,
    pending: data.pending as number | undefined, approved: data.approved as number | undefined };
}

async function visits() {
  try {
    const db = await getSupabaseServerReadonlyClient();
    const { data, error } = await db.rpc("admin_dashboard_site_visit_stats");
    if (!error && Number.isSafeInteger(data?.todayVisitors) && Number.isSafeInteger(data?.last7DaysUniqueVisitors) &&
        data.todayVisitors >= 0 && data.last7DaysUniqueVisitors >= data.todayVisitors)
      return { totalLabel: String(data.todayVisitors), week: Number(data.last7DaysUniqueVisitors), subLabel: "최근 7일 고유 식별자 " + data.last7DaysUniqueVisitors + "개 (KST)" };
  } catch { /* The other counters have independent permissions. */ }
  return { totalLabel: "—", subLabel: "방문 통계를 불러오지 못했습니다." };
}

// Start all four reads after the page has authenticated the owner. Each result
// can be rendered independently without repeating an audited summary request.
export function startDashboardReads() {
  return { visits: visits(), users: counts("users"), orders: counts("orders"), refunds: counts("refunds") };
}

export async function getAdminDashboardSummary() {
  const reads = startDashboardReads();
  const [traffic, users, orders, refunds] = await Promise.all([
    reads.visits, reads.users, reads.orders, reads.refunds,
  ]);
  const alerts = orders && refunds ? {
    totalPendingCount: orders.pending! + refunds.pending!,
    breakdownLabel: "주문 대기 " + orders.pending + " · 환불 요청 " + refunds.pending,
  } : null;
  return { visits: traffic, users, orders, refunds, alerts };
}
