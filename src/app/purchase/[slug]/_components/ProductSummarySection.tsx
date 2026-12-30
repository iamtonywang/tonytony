"use client";

import Image from "next/image";
import { imagePattern } from "@/lib/catalogFields";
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
  const image = product.heroImageUrl;
  return (
    <section className={styles.section}>
      <h2 className={`${styles.title} ${styles.productTitle}`}>{product.productName ?? (ko ? "상품" : "Product")}</h2>
      {image && imagePattern.test(image) && (
        <Image src={image} alt={product.productName ?? (ko ? "상품" : "Product")}
          width={480} height={480} sizes="(max-width: 520px) calc(100vw - 40px), 480px"
          style={{ display: "block", maxWidth: "100%", height: "auto" }} />
      )}
      {typeof product.finalPriceAmount === "number" ? <p className={styles.centeredText}>{ko ? "가격 (원)" : "Price (KRW)"} {product.finalPriceAmount.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}</p> : null}
    </section>
  );
}

