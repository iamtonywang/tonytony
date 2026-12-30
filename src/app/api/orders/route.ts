import { getMemberSession } from "@/lib/memberSession";
import { noteConversion } from "@/lib/analyticsServer";
import { orderCreationEnabled } from "@/lib/checkoutAccess";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { cents, validId } from "@/lib/purchaseProduct";

const failure = (status: number, message: string) => Response.json({ ok: false, message }, { status });
const unavailable = () => failure(503, "주문 서비스 준비 중입니다. 주문 내역을 확인한 뒤 다시 시도해 주세요.");
const invalid = () => failure(400, "상품, 양의 정수 수량, 이름, 연락처, 이메일, 주소, 결제수단과 약관 동의를 확인해 주세요.");
const optional = new Set(["buyerName", "buyerEmail", "address2"]);
function contactEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && !/^u_[0-9a-f]+@example\.com$/i.test(value);
}
const fields = ["slug", "name", "productId", "priceId", "unit", "buyerName", "buyerPhone", "buyerEmail",
  "receiverName", "receiverPhone", "receiverEmail", "zipcode", "address1", "address2", "paymentMethod"] as const;

// Preserve the exact policy the customer saw. The transaction recomputes and
// compares the entire quote, including the destination surcharge, on submit.
function validTerms(value: unknown, net: bigint, shipping: bigint) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 9) return false;
  const terms = value as Record<string, unknown>;
  for (const key of ["shipping", "freeAt", "base", "extra", "returnFee", "exchangeFee"]) {
    const fee = terms[key];
    if (typeof fee !== "number" || !Number.isInteger(fee) || fee < 0 || fee >= 10000000000) return false;
  }
  for (const key of ["delivery", "returns", "returnAddress"]) {
    const label = terms[key];
    if (typeof label !== "string" || !label.trim() || Array.from(label).length > 1000) return false;
  }
  const freeAt = Number(terms.freeAt);
  const base = freeAt > 0 && net >= BigInt(freeAt) * BigInt(100) ? 0 : Number(terms.shipping);
  return terms.base === base && BigInt(base + Number(terms.extra)) * BigInt(100) === shipping;
}

function totals(raw: Record<string, unknown>, subtotal: bigint) {
  const shipping = cents(raw.shipping);
  const discount = cents(raw.discount);
  const total = cents(raw.total);
  if (shipping === null || discount === null || discount > subtotal || total === null ||
      total <= 0 || total !== subtotal - discount + shipping || raw.currency !== "KRW" ||
      typeof raw.revision !== "string" || !raw.revision.trim() || raw.revision.length > 128) return null;
  const quote = { shipping: raw.shipping, discount: raw.discount, total: raw.total, currency: "KRW", revision: raw.revision };
  if (raw.terms === undefined) return quote;
  return validTerms(raw.terms, subtotal - discount, shipping) ? { ...quote, terms: raw.terms } : null;
}

export async function POST(req: Request) {
  const member = await getMemberSession();
  if (!member.authenticated) return failure(401, "로그인이 필요합니다.");
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return invalid();
  const { action, key, quantity } = body;
  if (action === "quote" || action === "submit") {
    const origin = new URL(req.url).origin;
    if (req.headers.get("origin") !== origin || req.headers.get("sec-fetch-site") === "cross-site") {
      return failure(403, "사이트에서 다시 시도해 주세요.");
    }
    if (!orderCreationEnabled(origin)) return unavailable();
  }
  if (!["quote", "submit", "status"].includes(action) || typeof key !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(key)) return invalid();
  const allowed = ["action", "key"];
  if (action !== "status") allowed.push(...fields, "quantity", "agreeToTerms");
  if (action === "submit") allowed.push("accepted");
  if (Object.keys(body).some(k => !allowed.includes(k))) return invalid();

  const payload: Record<string, unknown> = {};
  let subtotal = BigInt(0);
  if (action !== "status") {
    for (const field of fields) {
      const value = optional.has(field) ? body[field] ?? "" : body[field];
      if (typeof value !== "string" || value.length > 500 || value.includes("\0") ||
          (!value.trim() && !optional.has(field))) return invalid();
      payload[field] = value.trim() || null;
    }
    if (!/^\d{5}$/.test(String(payload.zipcode))) return failure(400, "배송지 우편번호 5자리를 확인해 주세요.");
    const unit = cents(payload.unit);
    if (!validId(payload.productId) || !validId(payload.priceId) || unit === null || unit <= 0 ||
        !Number.isInteger(quantity) || quantity < 1 || quantity > 2147483647 || body.agreeToTerms !== true ||
        body.paymentMethod !== "card" || !contactEmail(String(payload.receiverEmail)) ||
        (payload.buyerEmail !== null && !contactEmail(String(payload.buyerEmail)))) return invalid();
    subtotal = unit * BigInt(quantity);
    if (subtotal > BigInt("999999999999")) return invalid();
    Object.assign(payload, { quantity, agreeToTerms: true });
    if (action === "submit") {
      const accepted = body.accepted && totals(body.accepted, subtotal);
      if (!accepted) return invalid();
      payload.accepted = accepted;
    }
  }

  // Only the authenticated transaction can determine the price, reserve stock or issue a receipt.
  // It must check prior keys before catalog changes. Never compensate with client-side deletes.
  try {
    const db = getSupabaseAdminClient();
    const { data, error } = await db.rpc("direct_checkout_v1", {
      p_action: action, p_key: key, p_body: payload, p_member: String(member.userId),
    });
    if (error || !data || data.key !== key) return unavailable();
    if (data.state === "unavailable") return failure(503, "판매 조건을 준비하고 있습니다. 현재 주문을 접수할 수 없습니다.");
    if (data.state === "conflict") return failure(409, "주문 내용이 변경되었습니다. 기존 주문 내역을 확인해 주세요.");
    if (data.state === "requote") return failure(409, "상품, 가격 또는 배송·반품 조건이 변경되었습니다. 다시 확인해 주세요.");
    if (data.state === "missing" && action === "status") return Response.json({ ok: true, state: "missing" });
    if (data.state === "quoted" && action === "quote") {
      const quote = totals(data, subtotal);
      return quote ? Response.json({ ok: true, state: "quoted", quote }) : unavailable();
    }
    if (action !== "quote" && data.state === "committed" && typeof data.orderNumber === "string" &&
        /^ORD-\d{13}-[0-9A-Z]{6}$/.test(data.orderNumber)) {
      if (action === "submit") noteConversion(req, { member: member.userId, key });
      return Response.json({ ok: true, state: "committed", orderNumber: data.orderNumber });
    }
    return unavailable();
  } catch {
    return unavailable();
  }
}
