import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

import { getSupabaseServerReadonlyClient } from "@/lib/supabase/server-readonly";
import { getMemberSession } from "@/lib/memberSession";

type OrderItem = {
  products: string[];
  direct: boolean;
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  finalAmount: number | string;
  orderedAt: string;
  refundExists: boolean;
  refundStatus: string | null;
  paymentMethod: string | null;
};

export async function GET() {
  const member = await getMemberSession();
  if (!member.authenticated || !member.loginId) {
    return NextResponse.json({ ok: false, items: [], message: "Unauthorized" }, { status: 401 });
  }

  const supabase = await getSupabaseServerReadonlyClient();

  const userId = member.userId;

  // 본인 주문 목록 (최신순)
  const { data: orderRows, error: orderErr } = await supabase
    .from("orders")
    .select("id::text, shipping_amount, order_number, order_status, payment_status, final_amount, ordered_at")
    .eq("user_id", userId)
    .order("ordered_at", { ascending: false });

  if (orderErr || !orderRows) {
    return NextResponse.json({ ok: false, items: [], message: "orders_fetch_failed" }, { status: 500 });
  }

  const orders = Array.isArray(orderRows) ? (orderRows as Array<{
    id: string;
    shipping_amount: string | number | null;
    order_number: string;
    order_status: string;
    payment_status: string;
    final_amount: number | string;
    ordered_at: string;
  }>) : [];

  if (orders.length === 0) {
    return NextResponse.json({ ok: true, items: [], message: null }, { status: 200 });
  }

  const orderIds = orders.map((o) => o.id);

  const { data: lines, error: lineError } = await getSupabaseAdminClient().from("order_items")
    .select("order_id::text,product_name_snapshot,quantity,orders!inner(user_id)")
    .eq("orders.user_id", userId).in("order_id", orderIds);
  if (lineError || !lines) return NextResponse.json({ ok: false, items: [] }, { status: 503 });

  // 결제 정보: payment_method (nullable)
  const { data: paymentRows, error: paymentError } = await getSupabaseAdminClient()
    .from("payments")
    .select("order_id::text, payment_method, orders!inner(user_id)")
    .eq("orders.user_id", userId)
    .in("order_id", orderIds).order("created_at", { ascending: false });
  const orderIdToPaymentMethod = new Map<string, string | null>();
  if (paymentError || !paymentRows) return NextResponse.json({ ok: false, items: [] }, { status: 503 });
  if (Array.isArray(paymentRows)) {
    for (const row of paymentRows as Array<{ order_id: string; payment_method: string | null }>) {
      // 생성 시각 내림차순으로 최신 결제수단만 표시한다.
      if (!orderIdToPaymentMethod.has(row.order_id)) {
        orderIdToPaymentMethod.set(row.order_id, row.payment_method ?? null);
      }
    }
  }

  // 환불 정보: 존재 여부 + 대표 상태 (nullable)
  const { data: refundRows, error: refundError } = await supabase
    .from("refunds")
    .select("order_id::text, refund_status, created_at")
    .in("order_id", orderIds);
  const orderIdToRefundStatus = new Map<string, string | null>();
  const orderIdHasRefund = new Map<string, boolean>();
  if (refundError || !refundRows) return NextResponse.json({ ok: false, items: [] }, { status: 503 });
  if (Array.isArray(refundRows)) {
    // 가장 최근 생성 기준 1개 상태만 대표로 사용 (상세 목록은 RefundsSection 전용 API에서 처리)
    const grouped = new Map<string, Array<{ refund_status: string | null; created_at: string }>>();
    for (const row of refundRows as Array<{ order_id: string; refund_status: string | null; created_at: string }>) {
      orderIdHasRefund.set(row.order_id, true);
      const arr = grouped.get(row.order_id) ?? [];
      arr.push({ refund_status: row.refund_status ?? null, created_at: row.created_at });
      grouped.set(row.order_id, arr);
    }
    for (const [oid, arr] of grouped) {
      arr.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
      orderIdToRefundStatus.set(oid, arr[0]?.refund_status ?? null);
    }
  }

  const items: OrderItem[] = orders.map((o) => ({
    products: lines.filter(line => line.order_id === o.id).map(line => line.product_name_snapshot + " × " + line.quantity),
    direct: o.shipping_amount != null,
    orderNumber: o.order_number,
    orderStatus: o.order_status,
    paymentStatus: o.payment_status,
    finalAmount: o.final_amount,
    orderedAt: o.ordered_at,
    refundExists: orderIdHasRefund.get(o.id) === true,
    refundStatus: orderIdToRefundStatus.has(o.id) ? (orderIdToRefundStatus.get(o.id) ?? null) : null,
    paymentMethod: orderIdToPaymentMethod.has(o.id) ? (orderIdToPaymentMethod.get(o.id) ?? null) : null,
  }));

  return NextResponse.json({ ok: true, items, message: null }, { status: 200 });
}

