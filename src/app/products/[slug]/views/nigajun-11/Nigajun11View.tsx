"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import SignatureLine from "@/components/sections/SignatureLine";
import styles from "./Nigajun11View.module.css";
import type { ProductMinimal } from "@/app/products/_server/types";

const EDITORIAL_SIZES =
  "(max-width: 768px) min(430px, 100vw), min(720px, 100vw)";

function EditorialImageFrame({
  src,
  alt,
  priority = false,
}: {
  src: string;
  alt: string;
  priority?: boolean;
}) {
  return (
    <div className={styles.editorialImageFrame}>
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

export default function Nigajun11View({ product }: Props) {
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <article className={styles.detailPage}>
      <SignatureLine />

      <section className={styles.landingSection} aria-label="Product Identity">
        <h1 className={styles.brandTitle}>NIGAJUN 11</h1>
        <p className={styles.sectionTitle}>Meld Protein Soap</p>
        <p className={styles.bodyCopy}>Proteo Phyto Complex</p>
        <p className={styles.bodyCopy}>August 2026 TONY WANG</p>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Pure Cleansing">
        <p className={styles.sectionTitle}>Pure Cleansing Begins with Protein Power</p>
        <p className={styles.bodyCopy}>
          Experience the cleansing power of our Mixed Protein Complex, designed to remove excess
          sebum and daily impurities while leaving your skin feeling fresh, smooth, and naturally
          balanced.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-11-section-01-v2.webp"
        alt=""
        priority
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Pore and Sebum Care">
        <p className={styles.brandTitle}>PORE & SEBUM CARE</p>
        <p className={styles.sectionTitle}>Deep Clean. Healthy-Looking Skin.</p>
        <p className={styles.bodyCopy}>
          Rich, creamy lather helps lift away excess oil, pore-clogging impurities, and everyday
          residue without stripping away essential moisture, revealing a cleaner and more refined
          complexion.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-11-section-02-v2.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Mixed Protein Complex">
        <p className={styles.brandTitle}>MIXED PROTEIN COMPLEX</p>
        <p className={styles.sectionTitle}>Powered by an Advanced Mixed Protein Complex</p>
        <p className={styles.bodyCopy}>
          A unique blend of proteins helps maintain the skin&apos;s natural moisture barrier while
          supporting smoother-looking skin and a healthy, refreshed appearance after every cleanse.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-11-section-03-v2.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Perfect Pair with NIGAJUN44">
        <p className={styles.brandTitle}>PERFECT PAIR WITH NIGAJUN44</p>
        <p className={styles.sectionTitle}>Designed to Work Better Together</p>
        <p className={styles.bodyCopy}>
          For the best daily skincare experience, use NIGAJUN11 before applying NIGAJUN44 Serum.
          Freshly cleansed skin helps prepare the surface for optimal comfort and a more effective
          skincare routine.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-11-section-04-v2.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Daily Preparation">
        <p className={styles.brandTitle}>DAILY PREPARATION</p>
        <p className={styles.sectionTitle}>The Perfect First Step in Your Skincare Routine</p>
        <p className={styles.bodyCopy}>
          Clean, balanced skin provides the ideal foundation for the next stage of your skincare
          routine, allowing follow-up products to perform at their best.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-11-section-05-v2.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Cleanse Deep Balance Naturally">
        <p className={styles.sectionTitle}>
          Cleanse Deep. Balance Naturally. Reveal Healthy Skin.
        </p>
        <p className={styles.bodyCopy}>
          Powered by a unique Mixed Protein Complex to help remove excess sebum, cleanse pores, and
          prepare your skin for the next level of care.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-11-section-06-v2.webp"
        alt=""
      />

      <section
        id="nigajun11-section06-text-below-image"
        className={styles.landingSection}
        aria-label="Cleanse Deep Balance Naturally Below Image"
      >
        <p className={styles.sectionTitle}>
          Cleanse Deep. Balance Naturally. Reveal Healthy Skin.
        </p>
        <p className={styles.bodyCopy}>
          Powered by a unique Mixed Protein Complex to help remove excess sebum, cleanse pores, and
          prepare your skin for the next level of care.
        </p>
      </section>

      <SignatureLine />

      <section
        id="nigajun11-purchase-section-align"
        className={styles.purchaseSection}
        aria-label="Purchase"
      >
        <p className={styles.releaseNotice}>It will be released soon</p>
        <p className={styles.brandTitle}>NIGAJUN 11</p>
        <p className={styles.sectionTitle}>Mixed Protein Soap</p>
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
