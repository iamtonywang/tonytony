import "server-only";
import { saleAvailability } from "@/lib/saleAvailability";
import { getSupabasePublicClient } from "./client";
import { mapProductRowToMinimal } from "./productMappers";
import type { ProductMinimal } from "./types";

export async function getPublicProducts(): Promise<ProductMinimal[]> {
  try {
    const [result, available] = await Promise.all([
      getSupabasePublicClient().from("products")
        .select("id::text, slug, product_name, product_status, is_visible")
        .eq("is_visible", true).in("product_status", ["active", "sold_out"]),
      saleAvailability(),
    ]);
    if (result.error || !result.data) return [];
    return result.data.map(row => ({
      ...mapProductRowToMinimal(row),
      canBuy: row.product_status === "active" && typeof row.id === "string" &&
        available.get(row.slug)?.product_id === row.id,
    }));
  } catch { return []; }
}
