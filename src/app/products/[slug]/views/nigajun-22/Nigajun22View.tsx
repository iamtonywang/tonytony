"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import SignatureLine from "@/components/sections/SignatureLine";
import styles from "./Nigajun22View.module.css";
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
  ratio?: "standard" | "square";
}) {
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

export default function Nigajun22View({ product }: Props) {
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <article className={styles.detailPage}>
      <SignatureLine />

      <section className={styles.landingSection} aria-label="Product Identity">
        <h1 className={styles.brandTitle}>NIGAJUN 22</h1>
        <p className={styles.sectionTitle}>Protein toothpaste</p>
        <p className={styles.bodyCopy}>Proteo Phyto Complex Science</p>
        <p className={styles.bodyCopy}>August 2026 TONY WANG</p>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Healthy Gums">
        <p className={styles.sectionTitle}>
          Healthy Gums. Fresh Breath. Confident Smiles.
        </p>
        <p className={styles.bodyCopy}>
          Powered by an advanced Protein Complex, NIGAJUN22 helps support healthy gums, maintain a
          cleaner oral environment, and deliver long-lasting freshness with every brush.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-22-section-01.webp"
        alt=""
        priority
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Protein Complex">
        <p className={styles.brandTitle}>PROTEIN COMPLEX</p>
        <p className={styles.sectionTitle}>Powered by Protein Complex Technology</p>
        <p className={styles.bodyCopy}>
          A carefully formulated Protein Complex helps care for your gums while supporting the
          mouth&apos;s natural balance, delivering gentle daily protection and lasting comfort.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-22-section-02.webp"
        alt=""
        ratio="square"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Oral Care">
        <p className={styles.brandTitle}>ORAL CARE</p>
        <p className={styles.sectionTitle}>Complete Oral Care, Every Day</p>
        <p className={styles.bodyCopy}>
          Effectively removes impurities and helps keep your mouth clean and refreshed, promoting a
          healthier oral environment and a cleaner feeling after every brush.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-22-section-03.webp"
        alt=""
        ratio="square"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Closing Brand Message">
        <p className={styles.brandTitle}>Closing Brand Message</p>
        <p className={styles.sectionTitle}>More Than Toothpaste. A Daily Oral Care Ritual.</p>
        <p className={styles.bodyCopy}>
          Experience the power of NIGAJUN22 Protein Complex, combining gentle cleansing, gum care,
          and lasting freshness in one premium daily toothpaste.
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-22-section-04.webp"
        alt=""
        ratio="square"
      />

      <SignatureLine />

      <section className={styles.purchaseSection} aria-label="Purchase">
        <p className={styles.brandTitle}>FRESH BREATH</p>
        <p className={styles.sectionTitle}>Fresh Breath That Lasts</p>
        <p className={styles.bodyCopy}>
          Designed to leave your breath feeling fresh and your mouth comfortably clean, giving you
          confidence from morning to night.
        </p>

        <EditorialImageFrame
          src="/landing-assets/nigajun-22-section-05.webp"
          alt=""
        />

        <SignatureLine />

        <p className={styles.releaseNotice}>It will be released soon</p>
        <p className={styles.brandTitle}>NIGAJUN 22</p>
        <p className={styles.bodyCopy}>Protein toothpaste</p>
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
