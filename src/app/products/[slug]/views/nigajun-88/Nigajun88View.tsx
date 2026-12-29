"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import SignatureLine from "@/components/sections/SignatureLine";
import styles from "./Nigajun88View.module.css";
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

export default function Nigajun88View({ product }: Props) {
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <article className={styles.detailPage}>
      <SignatureLine />

      <section className={styles.landingSection} aria-label="Product Identity">
        <h1 className={styles.brandTitle}>NIGAJUN 88</h1>
        <p className={styles.sectionTitle}>Hair Nutrition Protein Cream</p>
        <p className={styles.bodyCopy}>Proteo Phyto Complex Science</p>
        <p className={styles.bodyCopy}>August 2026 TONY WANG</p>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Hair Strength Promise">
        <p className={styles.sectionTitle}>Stronger Hair Begins at the Root</p>
        <p className={styles.bodyCopy}>
          NIGAJUN88 is designed to nourish the scalp, support stronger-looking
          hair, reduce the appearance of thinning, and promote a healthier scalp
          environment for fuller, healthier-looking hair every day.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-88-section-02-v2.webp"
        alt=""
        priority
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Thinning Hair Care">
        <p className={styles.brandTitle}>THINNING HAIR CARE</p>
        <p className={styles.sectionTitle}>Support Hair That Looks Fuller</p>
        <p className={styles.bodyCopy}>
          Specially developed to care for fine and thinning-looking hair, helping
          improve the appearance of volume, strength, and resilience with
          consistent daily care.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-88-section-03.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Dandruff and Scalp Comfort">
        <p className={styles.brandTitle}>DANDRUFF & SCALP COMFORT</p>
        <p className={styles.sectionTitle}>Refresh and Rebalance</p>
        <p className={styles.bodyCopy}>
          Helps remove buildup while keeping the scalp feeling clean, refreshed,
          and comfortably balanced, supporting a healthier scalp with every use.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-88-section-04.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Daily Hair Performance">
        <p className={styles.brandTitle}>DAILY HAIR PERFORMANCE</p>
        <p className={styles.sectionTitle}>Care That Builds Confidence</p>
        <p className={styles.bodyCopy}>
          Every application supports healthier-looking hair and a refreshed
          scalp, making daily hair care a foundation for lasting confidence.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-88-section-05.webp"
        alt=""
      />

      <section className={styles.landingSection} aria-label="Product Description">
        <p className={styles.sectionTitle}>NIGAJUN 88</p>
        <p className={styles.releaseNotice}>It will be released soon</p>
        <p className={styles.bodyCopy}>
          NIGAJUN 88 is a premium hair nutrition treatment designed to care for
          both the scalp and hair. It helps nourish dry, weakened hair, supports
          a healthier-looking scalp, reduces the appearance of hair loss caused
          by breakage, and leaves hair stronger, smoother, shinier, and more
          resilient with every use.
        </p>
        <p className={styles.bodyCopy}>August 2026 TONYWANG</p>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Healthy Scalp Promise">
        <p className={styles.sectionTitle}>
          Healthy Scalp. Stronger Hair. Lasting Confidence.
        </p>
        <p className={styles.bodyCopy}>
          {
            "NIGAJUN88 combines advanced daily scalp care with nourishing hair support to help create stronger-looking, fuller-looking hair and a balanced, refreshed scalp—because confidence begins with healthy hair."
          }
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-88-section-06.webp"
        alt=""
      />

      <div className={styles.jarCopy}>
        <p className={styles.jarNotice}>It will be released soon</p>
        <p className={styles.jarBrand}>NIGAJUN 88</p>
        <p className={styles.jarSub}>Hair Nutrition Protein Cream</p>
      </div>

      <section className={styles.purchaseSection} aria-label="Purchase">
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
