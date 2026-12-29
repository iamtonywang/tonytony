import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

import { getSupabaseServerReadonlyClient } from "@/lib/supabase/server-readonly";
import { getMemberSession } from "@/lib/memberSession";

type RefundItem = {
  orderNumber: string | null;
  refundStatus: string;
  refundAmount: number | string;
  refundReason: string;
  requestedAt: string;
  approvedAt: string | null;
  rejectedAt: string | null;
  completedAt: string | null;
  paymentStatus: string | null;
  orderStatus: string | null;
};

export async function GET() {
  const member = await getMemberSession();
  if (!member.authenticated || !member.loginId) {
    return NextResponse.json({ ok: false, items: [], message: "Unauthorized" }, { status: 401 });
  }

  const supabase = await getSupabaseServerReadonlyClient();

  const userId = member.userId;

  // 본인 환불 목록 (최신순)
  const { data: refundRows, error: refundErr } = await supabase
    .from("refunds")
    .select(
      "order_id::text, payment_id::text, refund_status, refund_amount, refund_reason, requested_at, approved_at, rejected_at, completed_at",
    )
    .eq("requested_by_user_id", userId)
    .order("requested_at", { ascending: false });

  if (refundErr) {
    return NextResponse.json({ ok: false, items: [], message: "refunds_fetch_failed" }, { status: 500 });
  }

  const refunds = Array.isArray(refundRows) ? (refundRows as Array<{
    order_id: string | null;
    payment_id: string | null;
    refund_status: string;
    refund_amount: number | string;
    refund_reason: string;
    requested_at: string;
    approved_at: string | null;
    rejected_at: string | null;
    completed_at: string | null;
  }>) : [];

  if (refunds.length === 0) {
    return NextResponse.json({ ok: true, items: [], message: null }, { status: 200 });
  }

  const orderIds = Array.from(new Set(refunds.map((r) => r.order_id).filter((v): v is string => typeof v === "string")));
  const paymentIds = Array.from(new Set(refunds.map((r) => r.payment_id).filter((v): v is string => typeof v === "string")));

  // 주문 최소 정보 연결: order_number, order_status
  const { data: orderRows, error: orderError } = await supabase
    .from("orders")
    .select("id::text, order_number, order_status")
    .eq("user_id", userId)
    .in("id", orderIds);
  const orderMap = new Map<string, { order_number: string | null; order_status: string | null }>();
  if (orderError || !orderRows) return NextResponse.json({ ok: false, items: [] }, { status: 503 });
  if (Array.isArray(orderRows)) {
    for (const row of orderRows as Array<{ id: string; order_number: string | null; order_status: string | null }>) {
      orderMap.set(row.id, { order_number: row.order_number ?? null, order_status: row.order_status ?? null });
    }
  }

  // 결제 최소 정보 연결: payment_status
  const { data: paymentRows, error: paymentError } = !paymentIds.length ? { data: [], error: null } : await getSupabaseAdminClient()
    .from("payments")
    .select("id::text, payment_status, orders!inner(user_id)")
    .eq("orders.user_id", userId)
    .in("id", paymentIds);
  const paymentMap = new Map<string, string | null>();
  if (paymentError || !paymentRows) return NextResponse.json({ ok: false, items: [] }, { status: 503 });
  if (Array.isArray(paymentRows)) {
    for (const row of paymentRows as Array<{ id: string; payment_status: string | null }>) {
      paymentMap.set(row.id, row.payment_status ?? null);
    }
  }

  const items: RefundItem[] = refunds.map((r) => {
    const orderInfo = typeof r.order_id === "string" ? orderMap.get(r.order_id) : undefined;
    const paymentStatus = typeof r.payment_id === "string" ? (paymentMap.get(r.payment_id) ?? null) : null;

    return {
      orderNumber: orderInfo?.order_number ?? null,
      refundStatus: r.refund_status,
      refundAmount: r.refund_amount,
      refundReason: r.refund_reason,
      requestedAt: r.requested_at,
      approvedAt: r.approved_at ?? null,
      rejectedAt: r.rejected_at ?? null,
      completedAt: r.completed_at ?? null,
      paymentStatus,
      orderStatus: orderInfo?.order_status ?? null,
    };
  });

  return NextResponse.json({ ok: true, items, message: null }, { status: 200 });
}

