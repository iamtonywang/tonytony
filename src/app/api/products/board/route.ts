import { NextRequest, NextResponse } from "next/server";
import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseServerReadonlyClient } from "@/lib/supabase/server-readonly";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { canRead } from "@/app/admin/_server/adminRead";

const reply = (body: object, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const kind = params.get("kind");
  const page = params.get("page") ?? "0";
  const slug = params.get("slug") || "";
  const admin = params.get("admin") === "1";
  if ((kind !== "review" && kind !== "inquiry") || !/^\d{1,5}$/.test(page) ||
      (slug && !/^[a-z0-9-]{1,64}$/.test(slug))) return reply({ ok: false }, 400);
  try {
    const member = await getMemberSession();
    if (admin && !(member.authenticated && await canRead("privateBoard"))) return reply({ ok: false }, 403);
    const db = getSupabaseAdminClient();
    const products = await db.from("products").select("slug,product_name")
      .eq("is_visible", true).in("product_status", ["active","sold_out"]).order("display_order");
    if (products.error || !products.data) throw Error();
    const base = { ok: true, products: products.data.map(({slug, product_name}) => ({slug, product_name})), signedIn: member.authenticated };
    const inquiry = kind === "inquiry";
    if (inquiry && !member.authenticated) return reply({ ...base, items: [], more: false });
    const inbox = inquiry && !admin && !slug;
    let previous: string[] = [];
    if (inquiry && !admin) {
      const session = await getSupabaseServerReadonlyClient();
      const orders = await session.from("orders").select("order_number")
        .eq("user_id", member.userId).is("shipping_amount", null).order("id", { ascending: false });
      if (orders.error || !orders.data) throw Error();
      previous = orders.data.map(order => order.order_number);
    }
    // Left embed only for the owner's inbox. Embedded filters hide unavailable catalog metadata.
    const link = inbox ? "products(slug,product_name)" : "products!inner(slug,product_name)";
    let query = inquiry
      ? db.from("inquiries").select("reference:id::text,content,answer_content,answered_at,created_at," + link).in("inquiry_status", ["active","answered"])
      : db.from("reviews").select("content,rating,is_private,created_at," + link).eq("review_status", "active");
    if (!admin) {
      if (inquiry) query = query.eq("user_id", member.userId);
      else if (member.authenticated) query = query.or("is_private.eq.false,user_id.eq." + member.userId);
      else query = query.eq("is_private", false);
    }
    if (slug) query = query.eq("products.slug", slug);
    const offset = Number(page) * 20;
    const result = await query.eq("products.is_visible", true).in("products.product_status", ["active","sold_out"])
      .order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + 20);
    if (result.error || !result.data) throw Error();
    // Bound the outgoing shape even if a future query selects extra columns.
    type Entry = { reference?:string; content: string; created_at: string; products: { slug: string; product_name: string };
      rating?: number; is_private?: boolean; answer_content?: string; answered_at?: string };
    const items = (result.data as unknown as Entry[]).slice(0,20).map(row => ({
      content: row.content, created_at: row.created_at,
      products: row.products ? { slug: row.products.slug, product_name: row.products.product_name }
        : { slug: "", product_name: "이전 상품 문의" },
      ...(inquiry ? { reference:row.reference, answer_content: row.answer_content, answered_at: row.answered_at }
        : { rating: row.rating, is_private: row.is_private }),
    }));
    return reply({ ...base, items, previous, more: result.data.length > 20 });
  } catch { return reply({ ok: false }, 503); }
}
