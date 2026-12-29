import { NextRequest, NextResponse } from "next/server";

import { getSupabaseServerReadonlyClient } from "@/lib/supabase/server-readonly";
import { getMemberSession } from "@/lib/memberSession";

type InquiryItem = {
  inquiryType: string | null;
  inquiryStatus: string;
  subject: string;
  createdAt: string;
  answeredAt: string | null;
};

export async function GET(_req: NextRequest) {
  const member = await getMemberSession();
  if (!member.authenticated || !member.loginId) {
    return NextResponse.json({ ok: false, items: [], message: "Unauthorized" }, { status: 401 });
  }

  const supabase = await getSupabaseServerReadonlyClient();

  const userId = member.userId;

  // 본인 문의 목록 (DDL 기준 실제 컬럼: user_id, title, inquiry_status, created_at, answered_at)
  const { data: inquiryRows, error: inquiryErr } = await supabase
    .from("inquiries")
    .select("title, inquiry_status, created_at, answered_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (inquiryErr) {
    return NextResponse.json({ ok: false, items: [], message: "inquiries_fetch_failed" }, { status: 500 });
  }

  const inquiries = Array.isArray(inquiryRows) ? (inquiryRows as Array<{
    title: string;
    inquiry_status: string;
    created_at: string;
    answered_at: string | null;
  }>) : [];

  if (inquiries.length === 0) {
    return NextResponse.json({ ok: true, items: [], message: null }, { status: 200 });
  }

  const items: InquiryItem[] = inquiries.map((i) => ({
    // final_ddl.sql의 inquiries 테이블에는 "type" 컬럼이 없어 현재 단계에서는 null로 고정
    inquiryType: null,
    inquiryStatus: i.inquiry_status,
    subject: i.title,
    createdAt: i.created_at,
    answeredAt: i.answered_at ?? null,
  }));

  return NextResponse.json({ ok: true, items, message: null }, { status: 200 });
}

