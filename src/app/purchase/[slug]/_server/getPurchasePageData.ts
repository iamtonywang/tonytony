import "server-only";
import { purchaseProduct } from "@/lib/purchaseProduct";
import type { PurchasePageAggregateData } from "../types";
import { getPurchaseUserDefaults } from "./getPurchaseUserDefaults";

export async function getPurchasePageData(slug: string): Promise<PurchasePageAggregateData | null> {
  const item = await purchaseProduct(slug);
  if (!item) return null;
  const defaults = await getPurchaseUserDefaults().catch(() => ({
    buyerDefaults: null, receiverDefaults: null, addressDefaults: null,
  }));
  return { ...item, ...defaults, purchasableStatus: { isPurchasable: true, reason: null } };
}
