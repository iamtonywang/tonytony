import "server-only";
import { headers } from "next/headers";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { validId } from "@/lib/purchaseProduct";

type Eligible = { slug: string; product_id: string; price_id: string };

// Advisory only. Checkout locks and revalidates the product, offer, totals and stock.
export async function saleAvailability() {
  const eligible = new Map<string, Eligible>();
  try {
    const env = process.env;
    if (env.VERCEL_ENV !== "production" || env.TOSS_LIVE_ENABLED !== "true" ||
        env.TOSS_REFUNDS_ENABLED !== "true" || env.TOSS_VERIFIED_MID !== env.TOSS_MID ||
        !env.TOSS_CLIENT_KEY?.startsWith("live_ck_") || !env.TOSS_SECRET_KEY?.startsWith("live_sk_") ||
        !env.TOSS_MID?.trim() || (await headers()).get("host") !== "www.iamtonywang.com") return eligible;
    const { data, error } = await getSupabaseAdminClient().rpc("direct_catalog_v1");
    if (error || !Array.isArray(data)) return eligible;
    for (const row of data) {
      if (!row || typeof row.slug !== "string" || !row.slug || eligible.has(row.slug) ||
          !validId(row.product_id) || !validId(row.price_id)) return new Map<string, Eligible>();
      eligible.set(row.slug, row);
    }
    return eligible;
  } catch { return new Map<string, Eligible>(); }
}

export function matchesSale(sale: Eligible | undefined, offer: {slug: string; productId: string; priceId: string}) {
  return !!sale && sale.slug === offer.slug && sale.product_id === offer.productId && sale.price_id === offer.priceId;
}
