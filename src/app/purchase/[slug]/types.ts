import type { ProductMinimal } from "@/app/products/_server/types";

export type PurchasePageAggregateData = {
  product: ProductMinimal;
  offer: { productId: string; priceId: string; slug: string; name: string; unit: string };
  buyerDefaults: {
    name: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  receiverDefaults: {
    name: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  addressDefaults: {
    zipcode: string | null;
    address1: string | null;
    address2: string | null;
  } | null;
  purchasableStatus: {
    isPurchasable: boolean;
    reason: string | null;
  } | null;
};
