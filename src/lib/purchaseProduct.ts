import "server-only";
import { getSupabasePublicClient } from "@/lib/supabase/public";

// Cast before PostgREST serializes bigint/numeric. Never recover an ID from a JS number.
export function validId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,18}$/.test(value)
    && BigInt(value) <= BigInt("9223372036854775807");
}

export function cents(value: unknown) {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(2, "0"));
}

export async function purchaseProduct(slug: string) {
  const db = getSupabasePublicClient();
  const products = await db.from("products")
    .select("id::text,slug,product_name,short_description,product_status,is_visible")
    .eq("slug", slug).eq("is_visible", true).eq("product_status", "active").limit(2);
  if (products.error) throw Error("product_read");
  const row = products.data?.[0];
  if (!row || products.data?.length !== 1 || !validId(row.id) || row.slug !== slug ||
      row.product_status !== "active" || row.is_visible !== true || !row.product_name?.trim()) return null;

  const [prices, media] = await Promise.all([
    db.from("product_prices")
      .select("id::text,product_id::text,currency,price_amount::text,discount_amount::text,final_price_amount::text,effective_from,effective_to")
      .eq("product_id", row.id).eq("is_active", true).limit(2),
    db.from("product_media").select("file_url").eq("product_id", row.id)
      .eq("media_type", "hero_image").eq("is_active", true).eq("is_primary", true).limit(2),
  ]);
  if (prices.error) throw Error("price_read");
  const price = prices.data?.[0];
  const now = Date.now();
  if (!price || prices.data?.length !== 1 || !validId(price.id) || price.product_id !== row.id ||
      price.currency !== "KRW" || !(Date.parse(price.effective_from) <= now) ||
      (price.effective_to !== null && !(Date.parse(price.effective_to) > now))) return null;
  const list = cents(price.price_amount);
  const discount = cents(price.discount_amount);
  const unit = cents(price.final_price_amount);
  if (list === null || discount === null || unit === null || unit <= 0 || list - discount !== unit) return null;

  return {
    offer: { productId: row.id, priceId: price.id, unit: price.final_price_amount, slug, name: row.product_name },
    product: {
      slug, productName: row.product_name, shortDescription: row.short_description,
      heroImageUrl: media.data?.length === 1 ? media.data[0].file_url : null,
      finalPriceAmount: Number(unit) / 100, productStatus: row.product_status, isVisible: true,
    },
  };
}
