"use client";

import { useLanguage } from "@/lib/language";

import type { ProductMinimal } from "@/app/products/_server/types";
import styles from "./PurchasePageClient.module.css";

type Props = {
  product: ProductMinimal;
  purchasableStatus?: {
    isPurchasable: boolean;
    reason: string | null;
  };
};

export default function ProductSummarySection({ product }: Props) {
  const ko = useLanguage() === "ko";
  return (
    <section className={styles.section}>
      <h2 className={`${styles.title} ${styles.productTitle}`}>{product.productName ?? (ko ? "상품" : "Product")}</h2>
      {product.heroImageUrl ? <img src={product.heroImageUrl} alt={product.productName ?? (ko ? "상품" : "Product")} /> : null}
      {typeof product.finalPriceAmount === "number" ? <p className={styles.centeredText}>{ko ? "가격 (원)" : "Price (KRW)"} {product.finalPriceAmount.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}</p> : null}
    </section>
  );
}

