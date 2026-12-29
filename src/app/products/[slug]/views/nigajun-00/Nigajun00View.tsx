"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import SignatureLine from "@/components/sections/SignatureLine";
import styles from "./Nigajun00View.module.css";
import type { ProductMinimal } from "@/app/products/_server/types";

const EDITORIAL_SIZES =
  "(max-width: 768px) min(430px, 100vw), min(720px, 100vw)";

type EditorialImageFrameProps = {
  src: string;
  alt: string;
  priority?: boolean;
  ratio?: "standard" | "square";
};

function EditorialImageFrame({
  src,
  alt,
  priority = false,
  ratio = "standard",
}: EditorialImageFrameProps) {
  return (
    <div
      className={`${styles.editorialImageFrame} ${
        ratio === "square"
          ? styles.editorialImageFrameSquare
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

export default function Nigajun00View({ product }: Props) {
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <article className={styles.detailPage}>
      <SignatureLine />

      <section className={styles.landingSection} aria-label="Product Identity">
        <h1 className={styles.brandTitle}>NIGAJUN 00</h1>
        <p className={styles.sectionTitle}>Hybrid Mixed Protein Serum</p>
        <p className={styles.bodyCopy}>Proteo Phyto Complex</p>
        <p className={styles.bodyCopy}>August 2026 TONY WANG</p>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Reveal Your Skin">
        <p className={styles.sectionTitle}>Reveal Your Skin&apos;s True Potential</p>
        <p className={styles.bodyCopy}>
          Powered by an advanced Hybrid Mixed Protein Complex, NIGAJUN00 delivers intensive
          hydration, refines the look of pores, improves the appearance of skin density, and helps
          restore lasting moisture from within.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-00-section-01-v2.webp"
        alt="NIGAJUN 00 Hybrid Mixed Protein Serum editorial portrait"
        ratio="standard"
        priority
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Hybrid Mixed Protein">
        <p className={styles.brandTitle}>HYBRID MIXED PROTEIN</p>
        <p className={styles.sectionTitle}>Powered by Hybrid Mixed Protein Technology</p>
        <p className={styles.bodyCopy}>
          An advanced blend of carefully selected proteins helps nourish the skin, reinforce its
          moisture barrier, and promote a smoother, healthier-looking complexion.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-00-section-02-v2.webp"
        alt="NIGAJUN 00 advanced hydration serum editorial"
        ratio="square"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Pore Refining">
        <p className={styles.brandTitle}>PORE REFINING</p>
        <p className={styles.sectionTitle}>Refined Pores. Smoother Skin.</p>
        <p className={styles.bodyCopy}>
          Lightweight yet deeply nourishing, the serum helps minimize the appearance of pores while
          improving overall skin texture for a refined, balanced finish.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-00-section-03-v2.webp"
        alt="NIGAJUN 00 protein nutrition skincare serum editorial"
        ratio="square"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Skin Density">
        <p className={styles.brandTitle}>SKIN DENSITY</p>
        <p className={styles.sectionTitle}>Reveal Firmer, Fuller-Looking Skin</p>
        <p className={styles.bodyCopy}>
          The Hybrid Mixed Protein Complex helps improve the appearance of skin density, leaving
          your complexion feeling more resilient, supple, and visibly revitalized.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-00-section-04-v2.webp"
        alt="NIGAJUN 00 serum bottle and hydration editorial"
        ratio="standard"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Deep Hydration">
        <p className={styles.brandTitle}>DEEP HYDRATION</p>
        <p className={styles.sectionTitle}>Hydration That Reaches Beyond the Surface</p>
        <p className={styles.bodyCopy}>
          Delivers long-lasting moisture to help relieve inner dryness while keeping the skin soft,
          comfortable, and deeply hydrated throughout the day.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-00-section-05-v2.webp"
        alt="NIGAJUN 00 protein nutrition serum bottle editorial"
        ratio="square"
      />

      <section className={styles.landingSection} aria-label="Closing Brand Message">
        <p className={styles.sectionTitle}>
          Hydrate Deeper. Strengthen Better. Glow Naturally.
        </p>
        <p className={styles.bodyCopy}>
          NIGAJUN00 Hybrid Mixed Protein Serum transforms your daily skincare routine with advanced
          hydration, refined pores, enhanced skin density, and lasting moisture—for healthier-looking,
          naturally radiant skin.
        </p>
      </section>

      <SignatureLine />

      <section className={styles.purchaseSection} aria-label="Purchase">
        <p className={styles.releaseNotice}>It will be released soon</p>
        <p className={styles.brandTitle}>NIGAJUN 00</p>
        <p className={styles.sectionTitle}>Hybrid Mixed Protein Serum</p>
        <p className={styles.bodyCopy}>Proteo Phyto Complex</p>
        <p className={styles.bodyCopy}>August 2026 TONY WANG</p>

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
