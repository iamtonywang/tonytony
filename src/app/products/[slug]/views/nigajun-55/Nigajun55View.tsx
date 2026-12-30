"use client";

import { Copy } from "@/lib/language";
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
        <p className={styles.sectionTitle}><Copy en="feminine cleanser" ko="여성 청결제" /></p>
        <p className={styles.bodyCopy}><Copy en="Proteo Phyto Complex Science" ko="프로테오 파이토 콤플렉스 과학" /></p>
        <p className={styles.bodyCopy}><Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" /></p>
        <a id="purchase-info-link" className="catalog-jump" href="#purchase-info"><Copy en="Availability & product information ↓" ko="판매 상태 및 상품 정보 ↓" /></a>
      </section>

      <SignatureLine />

      <div className={styles.introCopySection}>
        <p className={styles.introCopyTitle}><Copy en="Gentle Care Begins with Balanced Skin" ko="균형 잡힌 피부를 위한 부드러운 관리" /></p>
        <p className={styles.introCopyBody}>
          <Copy en="Experience daily freshness with a gentle cleansing formula enriched with a Mixed Protein Complex. Designed to leave your skin feeling clean, hydrated, and comfortably balanced every day." ko="혼합 단백질 복합체를 담은 부드러운 세정 성분이 매일 피부를 깨끗하고 촉촉하며 편안하게 유지하도록 돕습니다." />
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
          <Copy en="Powered by a Unique Mixed Protein Complex" ko="혼합 단백질 복합체의 특별한 배합" />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="Our carefully selected protein blend helps nourish the skin, maintain moisture, and support the skin's natural protective barrier for lasting comfort and care." ko="엄선한 단백질이 영양과 수분을 공급하고 피부 본연의 보호 장벽을 유지하도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-55-section-02.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Everyday Comfort">
        <p className={styles.sectionTitle}><Copy en="Pure Cleansing, Everyday Comfort" ko="깨끗한 세정, 매일의 편안함" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="A soft, rich lather gently removes impurities while helping preserve your skin's natural moisture, leaving you feeling fresh, soft, and refreshed after every use." ko="부드럽고 풍성한 거품이 피부 본연의 수분을 지키면서 노폐물을 씻어내 산뜻함을 남깁니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-55-section-03.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Hydration That Lasts">
        <p className={styles.sectionTitle}><Copy en="Hydration That Lasts" ko="오래가는 촉촉함" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Lightweight yet deeply moisturizing, the formula helps keep delicate skin smooth, hydrated, and comfortable throughout the day." ko="가볍고 촉촉한 사용감으로 민감한 피부를 하루 종일 부드럽고 편안하게 유지하도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-55-section-04.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Daily Care">
        <p className={styles.sectionTitle}><Copy en="Confidence Begins with Daily Care" ko="매일의 관리에서 시작하는 자신감" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Healthy skin starts with thoughtful care. NIGAJUN55 combines the power of a Mixed Protein Complex with gentle daily cleansing to help you feel fresh, balanced, and confident every day." ko="세심한 일상 관리가 건강한 피부의 시작입니다. 니가준 55는 혼합 단백질 복합체와 부드러운 세정으로 매일 산뜻한 균형을 유지하도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-55-section-05.webp"
        alt=""
        ratio="portrait"
      />

      <SignatureLine />

      <section className={styles.purchaseSection} id="purchase-info" aria-labelledby="purchase-info-link">
        <p className={styles.sectionTitle}>
          <Copy en="Pure Care. Natural Balance. Everyday Confidence." ko="깨끗한 관리, 자연스러운 균형, 매일의 자신감" />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="A gentle feminine cleanser powered by a unique Mixed Protein Complex for fresh, hydrated, and comfortably balanced skin." ko="혼합 단백질 복합체를 담아 산뜻하고 촉촉한 균형을 돕는 순한 여성 청결제입니다." />
        </p>

        <Image
          width={869}
          height={691}
          sizes="(max-width: 480px) 43vw, 304px"
          loading="lazy"
          src="/landing-assets/nigajun-55-product-capsule-v2.webp"
          alt=""
          className={styles.productCapsuleImage}
        />

        <SignatureLine />


        <p className={styles.brandTitle}>NIGAJUN 55</p>
        <p className={styles.sectionTitle}><Copy en="feminine cleanser" ko="여성 청결제" /></p>
        <p className={styles.bodyCopy}><Copy en="Proteo Phyto Complex" ko="프로테오 파이토 콤플렉스" /></p>

        <div className={styles.fourthProductCta}>
          <p className={styles.fourthProductPrice}>
            {product?.canBuy && typeof product.finalPriceAmount === "number"
              ? `₩${product.finalPriceAmount.toLocaleString()}`
              : null}
          </p>

          {product?.productStatus === "sold_out" ? <span><Copy en="Sold out" ko="품절" /></span> :
            product?.canBuy && product.productStatus === "active" && product.slug && (product.finalPriceAmount ?? 0) > 0 ? (
            <Link
            href={`/purchase/${product?.slug ?? ""}`}
            className={styles.fourthProductBuyButton}
          >
            <Copy en="Buy Now" ko="구매하기" />
          </Link>) : <span><Copy en="Coming soon" ko="판매 준비 중" /></span>}
        </div>
      </section>

      <SignatureLine />

      <section className={styles.informationSection}>
        <button
          type="button"
          className={styles.informationToggle}
          onClick={() => setIsInfoOpen((prev) => !prev)}
        >
          <span className={styles.informationTitle}><Copy en="Information" ko="상품 정보" /></span>
        </button>

        {isInfoOpen && (
          <div className={styles.informationContent}>
            <p>NIGAJUN 55</p>
            <p>{product?.canBuy ? <a href="#product-terms"><u><Copy en="Product details, shipping and returns" ko="제품 표시사항 및 배송·반품 정보 보기" /></u></a> : <><Copy en="Volume and directions will be available after we verify the label." ko="용량과 사용 방법은 제품 표시사항을 확인한 뒤 안내합니다." /></>}</p>
            <p><a href="/board?tab=inquiry"><Copy en="Product inquiries" ko="제품 문의" /></a> · <a href="/terms"><Copy en="Shipping and returns" ko="배송 및 반품 안내" /></a></p>
          </div>
        )}
      </section>
    </article>
  );
}
