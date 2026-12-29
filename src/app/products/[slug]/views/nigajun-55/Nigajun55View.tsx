"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import SignatureLine from "@/components/sections/SignatureLine";
import styles from "./Nigajun55View.module.css";
import type { ProductMinimal } from "@/app/products/_server/types";

const EDITORIAL_SIZES =
  "(max-width: 768px) min(430px, 100vw), min(720px, 100vw)";

function EditorialImageFrame({
  src,
  alt,
  priority = false,
  ratio = "standard",
}: {
  src: string;
  alt: string;
  priority?: boolean;
  ratio?: "standard" | "portrait";
}) {
  return (
    <div
      className={`${styles.editorialImageFrame} ${
        ratio === "portrait"
          ? styles.editorialImageFramePortrait
          : styles.editorialImageFrameStandard
      }`}
    >
      <div className={styles.editorialFadeX}>
        <div className={styles.editorialFadeY}>
          <div className={styles.editorialFadeShape}>
            <div className={styles.editorialMedia}>
              <Image
                className={styles.editorialImage}
                src={src}
                alt={alt}
                fill
                sizes={EDITORIAL_SIZES}
                priority={priority}
                loading={priority ? undefined : "lazy"}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface Props {
  product?: ProductMinimal;
}

export default function Nigajun55View({ product }: Props) {
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <article className={styles.detailPage}>
      <SignatureLine />

      <section className={styles.landingSection} aria-label="Product Identity">
        <h1 className={styles.brandTitle}>NIGAJUN 55</h1>
        <p className={styles.sectionTitle}>feminine cleanser</p>
        <p className={styles.bodyCopy}>Proteo Phyto Complex Science</p>
        <p className={styles.bodyCopy}>August 2026 TONY WANG</p>
      </section>

      <SignatureLine />

      <div className={styles.introCopySection}>
        <p className={styles.introCopyTitle}>Gentle Care Begins with Balanced Skin</p>
        <p className={styles.introCopyBody}>
          Experience daily freshness with a gentle cleansing formula enriched with a Mixed Protein
          Complex. Designed to leave your skin feeling clean, hydrated, and comfortably balanced
          every day.
        </p>
      </div>

      <EditorialImageFrame
        src="/landing-assets/nigajun-55-section-01.webp"
        alt=""
        priority
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Mixed Protein Complex">
        <p className={styles.sectionTitle}>
          Powered by a Unique Mixed Protein Complex
        </p>
        <p className={styles.bodyCopy}>
          Our carefully selected protein blend helps nourish the skin, maintain moisture, and
          support the skin&apos;s natural protective barrier for lasting comfort and care.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-55-section-02.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Everyday Comfort">
        <p className={styles.sectionTitle}>Pure Cleansing, Everyday Comfort</p>
        <p className={styles.bodyCopy}>
          A soft, rich lather gently removes impurities while helping preserve your skin&apos;s
          natural moisture, leaving you feeling fresh, soft, and refreshed after every use.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-55-section-03.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Hydration That Lasts">
        <p className={styles.sectionTitle}>Hydration That Lasts</p>
        <p className={styles.bodyCopy}>
          Lightweight yet deeply moisturizing, the formula helps keep delicate skin smooth,
          hydrated, and comfortable throughout the day.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-55-section-04.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Daily Care">
        <p className={styles.sectionTitle}>Confidence Begins with Daily Care</p>
        <p className={styles.bodyCopy}>
          Healthy skin starts with thoughtful care. NIGAJUN55 combines the power of a Mixed
          Protein Complex with gentle daily cleansing to help you feel fresh, balanced, and
          confident every day.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-55-section-05.webp"
        alt=""
        ratio="portrait"
      />

      <SignatureLine />

      <section className={styles.purchaseSection} aria-label="Purchase">
        <p className={styles.sectionTitle}>
          Pure Care. Natural Balance. Everyday Confidence.
        </p>
        <p className={styles.bodyCopy}>
          A gentle feminine cleanser powered by a unique Mixed Protein Complex for fresh,
          hydrated, and comfortably balanced skin.
        </p>

        <img
          src="/landing-assets/nigajun-55-product-capsule-v2.webp"
          alt=""
          className={styles.productCapsuleImage}
        />

        <SignatureLine />

        <p className={styles.releaseNotice}>It will be released soon</p>
        <p className={styles.brandTitle}>NIGAJUN 55</p>
        <p className={styles.sectionTitle}>feminine cleanser</p>
        <p className={styles.bodyCopy}>Proteo Phyto Complex</p>

        <div className={styles.fourthProductCta}>
          <p className={styles.fourthProductPrice}>
            {product?.canBuy && typeof product.finalPriceAmount === "number"
              ? `₩${product.finalPriceAmount.toLocaleString()}`
              : null}
          </p>

          {product?.productStatus === "sold_out" ? <span>품절</span> :
            product?.canBuy && product.productStatus === "active" && product.slug && (product.finalPriceAmount ?? 0) > 0 ? (
            <Link
            href={`/purchase/${product?.slug ?? ""}`}
            className={styles.fourthProductBuyButton}
          >
            Buy Now
          </Link>) : <span>판매 준비 중</span>}
        </div>
      </section>

      <SignatureLine />

      <section className={styles.informationSection}>
        <button
          type="button"
          className={styles.informationToggle}
          onClick={() => setIsInfoOpen((prev) => !prev)}
        >
          <span className={styles.informationTitle}>Information</span>
        </button>

        {isInfoOpen && (
          <div className={styles.informationContent}>
            <p>제품 핵심 설명입니다.</p>
            <p>사용 방법 및 특징을 간단히 설명합니다.</p>
            <p>주의사항 또는 추가 정보가 들어갑니다.</p>
          </div>
        )}
      </section>
    </article>
  );
}
