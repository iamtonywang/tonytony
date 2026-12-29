"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import SignatureLine from "@/components/sections/SignatureLine";
import styles from "./Nigajun99View.module.css";
import type { ProductMinimal } from "@/app/products/_server/types";

const EDITORIAL_SIZES =
  "(max-width: 768px) min(430px, 100vw), min(720px, 100vw)";

function EditorialImageFrame({
  src,
  alt,
  ratio,
  priority = false,
}: {
  src: string;
  alt: string;
  ratio: "tall" | "standard";
  priority?: boolean;
}) {
  return (
    <div
      className={`${styles.editorialImageFrame} ${
        ratio === "tall"
          ? styles.editorialImageFrameTall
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

export default function Nigajun99View({ product }: Props) {
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <article className={styles.detailPage}>
      <SignatureLine />

      <section className={styles.landingSection} aria-label="Product Identity">
        <h1 className={styles.brandTitle}>NIGAJUN 99</h1>
        <p className={styles.sectionTitle}>Mixed Protein itchy skin care cream</p>
        <p className={styles.bodyCopy}>Proteo Phyto Complex</p>
        <p className={styles.bodyCopy}>August 2026 TONY WANG</p>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Hydration Promise">
        <p className={styles.sectionTitle}>
          Relieve Dryness. Restore Comfort. Reveal Healthy Skin.
        </p>
        <p className={styles.bodyCopy}>
          NIGAJUN99 is specially formulated to provide intensive hydration for
          dry, uncomfortable skin. It helps replenish moisture, soothe feelings
          of tightness, and support a healthier-looking skin barrier for lasting
          comfort every day.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/tonywang-nigajun-99-section-01.webp"
        alt="NIGAJUN 99 editorial portrait with a drum"
        ratio="tall"
        priority
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Deep Hydration">
        <p className={styles.brandTitle}>DEEP HYDRATION</p>
        <p className={styles.sectionTitle}>Deep Hydration That Lasts</p>
        <p className={styles.bodyCopy}>
          Infuses the skin with long-lasting moisture to help relieve dryness
          while leaving the skin feeling soft, smooth, and comfortably hydrated
          throughout the day.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/tonywang-nigajun-99-section-02.webp"
        alt="NIGAJUN 99 skin comfort editorial"
        ratio="standard"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Comfort for Dry Skin">
        <p className={styles.brandTitle}>COMFORT FOR DRY SKIN</p>
        <p className={styles.sectionTitle}>
          Comfort Starts with Healthy Hydration
        </p>
        <p className={styles.bodyCopy}>
          Designed for dry and sensitive-looking skin, the nourishing formula
          helps reduce the feeling of dryness and discomfort while supporting a
          calm, balanced complexion.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/tonywang-nigajun-99-section-03.webp"
        alt="NIGAJUN 99 hydration and skin comfort editorial"
        ratio="standard"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Skin Barrier Support">
        <p className={styles.brandTitle}>SKIN BARRIER SUPPORT</p>
        <p className={styles.sectionTitle}>Protect What Matters Most</p>
        <p className={styles.bodyCopy}>
          {
            "Helps reinforce the skin's natural moisture barrier, minimizing moisture loss and maintaining healthier, more resilient-looking skin with daily use."
          }
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/tonywang-nigajun-99-section-04.webp"
        alt="NIGAJUN 99 daily moisture care editorial"
        ratio="standard"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Healthy Skin Begins Here">
        <p className={styles.brandTitle}>HEALTHY SKIN BEGINS HERE</p>
        <p className={styles.sectionTitle}>
          Healthy Skin Begins with Lasting Moisture
        </p>
        <p className={styles.bodyCopy}>
          Consistent hydration helps create skin that feels smoother, more
          comfortable, and naturally balanced, restoring confidence through
          healthy-looking skin every day.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/tonywang-nigajun-99-section-05.webp"
        alt="NIGAJUN 99 brand story editorial"
        ratio="standard"
      />

      <section className={styles.landingSection} aria-label="Product Description">
        <p className={styles.sectionTitle}>
          Hydrate Deeply. Comfort Naturally. Live Confidently.
        </p>
        <p className={styles.bodyCopy}>
          NIGAJUN99 delivers intensive moisture and daily comfort for dry skin,
          helping maintain a stronger moisture barrier and a healthier-looking
          complexion. Because truly beautiful skin begins with lasting
          hydration.
        </p>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Daily Moisture Care">
        <p className={styles.brandTitle}>DAILY MOISTURE CARE</p>
        <p className={styles.sectionTitle}>Everyday Care for Lasting Comfort</p>
        <p className={styles.bodyCopy}>
          The lightweight yet deeply nourishing formula absorbs quickly,
          delivering continuous hydration without leaving a greasy residue,
          making it ideal for daily skincare.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/tonywang-nigajun-99-section-06.webp"
        alt="NIGAJUN 99 product cream editorial"
        ratio="standard"
      />

      <div className={styles.jarCopy}>
        <p className={styles.jarNotice}>It will be released soon</p>
        <p className={styles.jarBrand}>NIGAJUN 99</p>
        <p className={styles.jarSub}>Mixed Protein itchy skin care cream</p>
        <p className={styles.jarSub}>Proteo Phyto Complex</p>
        <p className={styles.jarSub}>August 2026 TONY WANG</p>
      </div>

      <SignatureLine />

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
