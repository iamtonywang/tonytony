"use client";

import { Copy } from "@/lib/language";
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
        <p className={styles.sectionTitle}><Copy en="Meld Protein Soap" ko="멜드 단백질 비누" /></p>
        <p className={styles.bodyCopy}><Copy en="Proteo Phyto Complex" ko="프로테오 파이토 콤플렉스" /></p>
        <p className={styles.bodyCopy}><Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" /></p>
        <a id="purchase-info-link" className="catalog-jump" href="#purchase-info"><Copy en="Availability & product information ↓" ko="판매 상태 및 상품 정보 ↓" /></a>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Pure Cleansing">
        <p className={styles.sectionTitle}><Copy en="Pure Cleansing Begins with Protein Power" ko="단백질로 시작하는 깨끗한 세안" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Experience the cleansing power of our Mixed Protein Complex, designed to remove excess sebum and daily impurities while leaving your skin feeling fresh, smooth, and naturally balanced." ko="혼합 단백질 복합체가 과도한 피지와 일상 속 노폐물을 씻어내 피부를 산뜻하고 매끄럽게 유지하도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-11-section-01-v2.webp"
        alt=""
        priority
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Pore and Sebum Care">
        <p className={styles.brandTitle}><Copy en="PORE & SEBUM CARE" ko="모공과 피지 관리" /></p>
        <p className={styles.sectionTitle}><Copy en="Deep Clean. Healthy-Looking Skin." ko="깨끗한 세안, 건강해 보이는 피부" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Rich, creamy lather helps lift away excess oil, pore-clogging impurities, and everyday residue without stripping away essential moisture, revealing a cleaner and more refined complexion." ko="풍성하고 부드러운 거품이 수분은 지키면서 과도한 유분과 모공 속 노폐물, 잔여물을 씻어내 피부결을 정돈합니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-11-section-02-v2.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Mixed Protein Complex">
        <p className={styles.brandTitle}><Copy en="MIXED PROTEIN COMPLEX" ko="혼합 단백질 복합체" /></p>
        <p className={styles.sectionTitle}><Copy en="Powered by an Advanced Mixed Protein Complex" ko="혼합 단백질 복합체의 힘" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="A unique blend of proteins helps maintain the skin's natural moisture barrier while supporting smoother-looking skin and a healthy, refreshed appearance after every cleanse." ko="단백질 배합으로 피부 본연의 수분 장벽을 지키고 세안 후에도 매끄럽고 산뜻한 피부를 유지하도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-11-section-03-v2.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Perfect Pair with NIGAJUN44">
        <p className={styles.brandTitle}><Copy en="PERFECT PAIR WITH NIGAJUN44" ko="니가준 44와 함께" /></p>
        <p className={styles.sectionTitle}><Copy en="Designed to Work Better Together" ko="함께 쓰도록 설계했습니다" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="For the best daily skincare experience, use NIGAJUN11 before applying NIGAJUN44 Serum. Freshly cleansed skin helps prepare the surface for optimal comfort and a more effective skincare routine." ko="니가준 44 세럼을 바르기 전에 니가준 11로 세안해 보세요. 다음 단계의 제품을 편안하게 사용할 수 있도록 피부를 정돈합니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-11-section-04-v2.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Daily Preparation">
        <p className={styles.brandTitle}><Copy en="DAILY PREPARATION" ko="매일의 준비" /></p>
        <p className={styles.sectionTitle}><Copy en="The Perfect First Step in Your Skincare Routine" ko="피부 관리의 첫 단계" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Clean, balanced skin provides the ideal foundation for the next stage of your skincare routine, allowing follow-up products to perform at their best." ko="깨끗하고 균형 잡힌 피부는 다음 단계의 제품을 사용하기 좋은 바탕이 됩니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-11-section-05-v2.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Cleanse Deep Balance Naturally">
        <p className={styles.sectionTitle}>
          <Copy en="Cleanse Deep. Balance Naturally. Reveal Healthy Skin." ko="깨끗이 씻고 균형을 지켜 건강한 피부로" />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="Powered by a unique Mixed Protein Complex to help remove excess sebum, cleanse pores, and prepare your skin for the next level of care." ko="혼합 단백질 복합체가 과도한 피지와 모공 속 노폐물을 씻어내고 다음 관리를 준비하도록 돕습니다." />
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
          <Copy en="Cleanse Deep. Balance Naturally. Reveal Healthy Skin." ko="깨끗이 씻고 균형을 지켜 건강한 피부로" />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="Powered by a unique Mixed Protein Complex to help remove excess sebum, cleanse pores, and prepare your skin for the next level of care." ko="혼합 단백질 복합체가 과도한 피지와 모공 속 노폐물을 씻어내고 다음 관리를 준비하도록 돕습니다." />
        </p>
      </section>

      <SignatureLine />

      <section
        className={styles.purchaseSection}
        id="purchase-info" aria-labelledby="purchase-info-link"
      >

        <p className={styles.brandTitle}>NIGAJUN 11</p>
        <p className={styles.sectionTitle}><Copy en="Mixed Protein Soap" ko="혼합 단백질 비누" /></p>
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
            <p>NIGAJUN 11</p>
            <p>{product?.canBuy ? <a href="#product-terms"><u><Copy en="Product details, shipping and returns" ko="제품 표시사항 및 배송·반품 정보 보기" /></u></a> : <><Copy en="Volume and directions will be available after we verify the label." ko="용량과 사용 방법은 제품 표시사항을 확인한 뒤 안내합니다." /></>}</p>
            <p><a href="/board?tab=inquiry"><Copy en="Product inquiries" ko="제품 문의" /></a> · <a href="/terms"><Copy en="Shipping and returns" ko="배송 및 반품 안내" /></a></p>
          </div>
        )}
      </section>
    </article>
  );
}
