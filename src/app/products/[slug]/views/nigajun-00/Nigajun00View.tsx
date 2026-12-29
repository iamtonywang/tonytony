"use client";

import { Copy } from "@/lib/language";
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
        <p className={styles.sectionTitle}><Copy en="Hybrid Mixed Protein Serum" ko="하이브리드 혼합 단백질 세럼" /></p>
        <p className={styles.bodyCopy}><Copy en="Proteo Phyto Complex" ko="프로테오 파이토 콤플렉스" /></p>
        <p className={styles.bodyCopy}><Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" /></p>
        <a id="purchase-info-link" className="catalog-jump" href="#purchase-info"><Copy en="Availability & product information ↓" ko="판매 상태 및 상품 정보 ↓" /></a>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Reveal Your Skin">
        <p className={styles.sectionTitle}><Copy en="Reveal Your Skin's True Potential" ko="피부 본연의 가능성을 만나보세요" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Powered by an advanced Hybrid Mixed Protein Complex, NIGAJUN00 delivers intensive hydration, refines the look of pores, improves the appearance of skin density, and helps restore lasting moisture from within." ko="니가준 00은 하이브리드 혼합 단백질 복합체로 피부에 수분을 집중 공급하고 모공과 피부 밀도를 관리하며 속부터 촉촉함이 이어지도록 돕습니다." />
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
        <p className={styles.brandTitle}><Copy en="HYBRID MIXED PROTEIN" ko="하이브리드 혼합 단백질" /></p>
        <p className={styles.sectionTitle}><Copy en="Powered by Hybrid Mixed Protein Technology" ko="하이브리드 혼합 단백질 기술" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="An advanced blend of carefully selected proteins helps nourish the skin, reinforce its moisture barrier, and promote a smoother, healthier-looking complexion." ko="엄선한 단백질을 배합해 피부에 영양을 공급하고 수분 장벽을 강화하며 피부가 한결 매끈하고 건강해 보이도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-00-section-02-v2.webp"
        alt="NIGAJUN 00 advanced hydration serum editorial"
        ratio="square"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Pore Refining">
        <p className={styles.brandTitle}><Copy en="PORE REFINING" ko="모공 관리" /></p>
        <p className={styles.sectionTitle}><Copy en="Refined Pores. Smoother Skin." ko="정돈된 모공, 매끄러운 피부" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Lightweight yet deeply nourishing, the serum helps minimize the appearance of pores while improving overall skin texture for a refined, balanced finish." ko="가벼우면서 영양감 있는 세럼이 모공이 덜 도드라져 보이도록 돕고 피부결을 매끈하게 정돈합니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-00-section-03-v2.webp"
        alt="NIGAJUN 00 protein nutrition skincare serum editorial"
        ratio="square"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Skin Density">
        <p className={styles.brandTitle}><Copy en="SKIN DENSITY" ko="피부 밀도" /></p>
        <p className={styles.sectionTitle}><Copy en="Reveal Firmer, Fuller-Looking Skin" ko="더욱 탄탄하고 풍성해 보이는 피부" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="The Hybrid Mixed Protein Complex helps improve the appearance of skin density, leaving your complexion feeling more resilient, supple, and visibly revitalized." ko="하이브리드 혼합 단백질 복합체는 피부가 더욱 촘촘하고 탄력 있어 보이도록 돕고 유연함과 생기를 더합니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-00-section-04-v2.webp"
        alt="NIGAJUN 00 serum bottle and hydration editorial"
        ratio="standard"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Deep Hydration">
        <p className={styles.brandTitle}><Copy en="DEEP HYDRATION" ko="깊은 보습" /></p>
        <p className={styles.sectionTitle}><Copy en="Hydration That Reaches Beyond the Surface" ko="피부 표면 너머까지 촉촉하게" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Delivers long-lasting moisture to help relieve inner dryness while keeping the skin soft, comfortable, and deeply hydrated throughout the day." ko="수분을 오래 공급해 속건조를 완화하고 하루 종일 피부를 부드럽고 편안하게 유지하도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-00-section-05-v2.webp"
        alt="NIGAJUN 00 protein nutrition serum bottle editorial"
        ratio="square"
      />

      <section className={styles.landingSection} aria-label="NIGAJUN 00">
        <p className={styles.sectionTitle}>
          <Copy en="Hydrate Deeper. Strengthen Better. Glow Naturally." ko="깊은 보습과 탄탄함, 자연스러운 윤기" />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="NIGAJUN00 Hybrid Mixed Protein Serum transforms your daily skincare routine with advanced hydration, refined pores, enhanced skin density, and lasting moisture—for healthier-looking, naturally radiant skin." ko="니가준 00 하이브리드 혼합 단백질 세럼은 수분 공급과 모공 및 피부 밀도 관리로 건강하고 자연스럽게 빛나는 피부를 가꾸도록 돕습니다." />
        </p>
      </section>

      <SignatureLine />

      <section className={styles.purchaseSection} id="purchase-info" aria-labelledby="purchase-info-link">

        <p className={styles.brandTitle}>NIGAJUN 00</p>
        <p className={styles.sectionTitle}><Copy en="Hybrid Mixed Protein Serum" ko="하이브리드 혼합 단백질 세럼" /></p>
        <p className={styles.bodyCopy}><Copy en="Proteo Phyto Complex" ko="프로테오 파이토 콤플렉스" /></p>
        <p className={styles.bodyCopy}><Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" /></p>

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
            <p>NIGAJUN 00</p>
            <p>{product?.canBuy ? <a href="#product-terms"><u><Copy en="Product details, shipping and returns" ko="제품 표시사항 및 배송·반품 정보 보기" /></u></a> : <><Copy en="Volume and directions will be available after we verify the label." ko="용량과 사용 방법은 제품 표시사항을 확인한 뒤 안내합니다." /></>}</p>
            <p><a href="/board?tab=inquiry"><Copy en="Product inquiries" ko="제품 문의" /></a> · <a href="/terms"><Copy en="Shipping and returns" ko="배송 및 반품 안내" /></a></p>
          </div>
        )}
      </section>
    </article>
  );
}
