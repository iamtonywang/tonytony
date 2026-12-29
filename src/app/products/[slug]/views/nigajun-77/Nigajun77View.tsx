"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import SignatureLine from "@/components/sections/SignatureLine";
import styles from "./Nigajun77View.module.css";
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
  ratio?: "standard" | "tall";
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

export default function Nigajun77View({ product }: Props) {
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <article className={styles.detailPage}>
      <SignatureLine />

      <section className={styles.landingSection} aria-label="Product Identity">
        <h1 className={styles.brandTitle}>NIGAJUN 77</h1>
        <p className={styles.sectionTitle}>Body Slim & Firming Cream</p>
        <p className={styles.bodyCopy}>Proteo Phyto Complex Science</p>
        <p className={styles.bodyCopy}>August 2026 TONY WANG</p>
      </section>

      <SignatureLine />

      <EditorialImageFrame
        src="/landing-assets/nigajun-77-section-01.webp"
        alt=""
        priority
      />

      <section className={styles.landingSection} aria-label="Product Description">
        <p className={styles.sectionTitle}>NIGAJUN 77</p>
        <p className={styles.releaseNotice}>Shape Your Body. Strengthen Your Confidence.</p>
        <p className={styles.bodyCopy}>
          Hydrates, firms, and smooths the skin while helping create the appearance of a more
          refined body contour.
        </p>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Product Summary">
        <p className={styles.bodyCopy}>
          A daily body care formula designed to hydrate and firm the skin for smoother,
          healthier-looking legs.
        </p>
        <p className={styles.brandTitle}>NIGAJUN 77</p>
        <p className={styles.sectionTitle}>Body Slim & Firming Cream</p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-77-section-02.webp"
        alt=""
      />

      <section className={styles.landingSection} aria-label="Street Image Description">
        <p className={styles.bodyCopy}>
          Transform your daily routine into lasting confidence with deeply hydrated, firmer-looking
          skin and a beautifully refined body line.
        </p>
        <p className={styles.brandTitle}>NIGAJUN77</p>
        <p className={styles.sectionTitle}>Body Slim & Firming Cream</p>
      </section>

      <SignatureLine />

      <EditorialImageFrame
        src="/landing-assets/nigajun-77-section-03.webp"
        alt=""
      />

      <section className={styles.landingSection} aria-label="Beach Image Description">
        <p className={styles.bodyCopy}>
          A daily body care formula designed to hydrate and firm the skin for smoother,
          healthier-looking legs. The lightweight texture absorbs quickly, helping to improve skin
          texture while leaving the skin feeling soft, refreshed, and comfortable. With consistent
          daily use, it supports a more refined and toned-looking leg appearance.
        </p>
      </section>

      <SignatureLine />

      <EditorialImageFrame
        src="/landing-assets/nigajun-77-section-04.webp"
        alt=""
        ratio="tall"
      />

      <section className={styles.landingSection}>
        <p className={styles.brandTitle}>NIGAJUN 77</p>
        <p className={styles.sectionTitle}>Body Slim & Firming Cream</p>
        <p className={styles.bodyCopy}>
          Hydrates, firms, and smooths the skin while helping create the appearance of a more
          refined body contour.
        </p>
        <p className={styles.bodyCopy}>August 2026 TONY WANG</p>
      </section>

      <SignatureLine />

      <section className={styles.purchaseSection} aria-label="Purchase">
        <img
          src="/landing-assets/nigajun-77-product-jar.webp"
          alt=""
          className={styles.jarImage}
        />

        <p className={styles.releaseNotice}>It will be released soon</p>
        <p className={styles.brandTitle}>NIGAJUN 77</p>
        <p className={styles.sectionTitle}>Body Slim & Firming Cream</p>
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
