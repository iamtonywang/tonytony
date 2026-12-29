"use client";

import { Copy } from "@/lib/language";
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
        <p className={styles.sectionTitle}><Copy en="Hair Nutrition Protein Cream" ko="헤어 영양 단백질 크림" /></p>
        <p className={styles.bodyCopy}><Copy en="Proteo Phyto Complex Science" ko="프로테오 파이토 콤플렉스 과학" /></p>
        <p className={styles.bodyCopy}><Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" /></p>
        <a id="purchase-info-link" className="catalog-jump" href="#purchase-info"><Copy en="Availability & product information ↓" ko="판매 상태 및 상품 정보 ↓" /></a>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Hair Strength Promise">
        <p className={styles.sectionTitle}><Copy en="Stronger Hair Begins at the Root" ko="뿌리부터 시작하는 건강한 모발" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="NIGAJUN88 is designed to nourish the scalp, support stronger-looking hair, reduce the appearance of thinning, and promote a healthier scalp environment for fuller, healthier-looking hair every day." ko="니가준 88은 두피에 영양을 공급해 모발이 튼튼하고 풍성해 보이도록 돕고 건강한 두피 환경을 가꿉니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-88-section-02-v2.webp"
        alt=""
        priority
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Thinning Hair Care">
        <p className={styles.brandTitle}><Copy en="THINNING HAIR CARE" ko="가는 모발 관리" /></p>
        <p className={styles.sectionTitle}><Copy en="Support Hair That Looks Fuller" ko="풍성해 보이는 모발" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Specially developed to care for fine and thinning-looking hair, helping improve the appearance of volume, strength, and resilience with consistent daily care." ko="가늘고 힘이 없어 보이는 모발을 위해 개발해 매일 사용하면 볼륨과 탄력이 살아 보이도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-88-section-03.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Dandruff and Scalp Comfort">
        <p className={styles.brandTitle}><Copy en="DANDRUFF & SCALP COMFORT" ko="비듬과 두피 관리" /></p>
        <p className={styles.sectionTitle}><Copy en="Refresh and Rebalance" ko="산뜻하게 되찾는 균형" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Helps remove buildup while keeping the scalp feeling clean, refreshed, and comfortably balanced, supporting a healthier scalp with every use." ko="두피에 쌓인 잔여물을 제거해 깨끗하고 산뜻하며 편안한 상태를 유지하도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-88-section-04.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Daily Hair Performance">
        <p className={styles.brandTitle}><Copy en="DAILY HAIR PERFORMANCE" ko="매일의 모발 관리" /></p>
        <p className={styles.sectionTitle}><Copy en="Care That Builds Confidence" ko="자신감을 더하는 관리" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Every application supports healthier-looking hair and a refreshed scalp, making daily hair care a foundation for lasting confidence." ko="사용할 때마다 모발을 건강하게 가꾸고 두피에 산뜻함을 더합니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-88-section-05.webp"
        alt=""
      />

      <section className={styles.landingSection} aria-label="Product Description">
        <p className={styles.sectionTitle}>NIGAJUN 88</p>

        <p className={styles.bodyCopy}>
          <Copy en="NIGAJUN 88 is a premium hair nutrition treatment designed to care for both the scalp and hair. It helps nourish dry, weakened hair, supports a healthier-looking scalp, reduces the appearance of hair loss caused by breakage, and leaves hair stronger, smoother, shinier, and more resilient with every use." ko="니가준 88은 두피와 모발을 함께 관리하는 영양 트리트먼트입니다. 건조하고 약해진 모발에 영양을 공급하고 두피를 건강하게 가꾸며 끊어짐으로 인해 모발이 적어 보이는 현상을 줄이도록 돕습니다. 모발에 부드러움과 윤기, 탄력을 더합니다." />
        </p>
        <p className={styles.bodyCopy}><Copy en="August 2026 TONYWANG" ko="2026년 8월 토니왕" /></p>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Healthy Scalp Promise">
        <p className={styles.sectionTitle}>
          <Copy en="Healthy Scalp. Stronger Hair. Lasting Confidence." ko="건강한 두피, 튼튼한 모발, 지속되는 자신감" />
        </p>
        <p className={styles.bodyCopy}>
          {
            <Copy en="NIGAJUN88 combines advanced daily scalp care with nourishing hair support to help create stronger-looking, fuller-looking hair and a balanced, refreshed scalp—because confidence begins with healthy hair." ko="니가준 88은 매일 두피를 관리하고 모발에 영양을 공급해 더욱 튼튼하고 풍성해 보이는 머릿결과 산뜻한 두피를 가꾸도록 돕습니다." />
          }
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-88-section-06.webp"
        alt=""
      />

      <div className={styles.jarCopy}>

        <p className={styles.jarBrand}>NIGAJUN 88</p>
        <p className={styles.jarSub}><Copy en="Hair Nutrition Protein Cream" ko="헤어 영양 단백질 크림" /></p>
      </div>

      <section className={styles.purchaseSection} id="purchase-info" aria-labelledby="purchase-info-link">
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
            <p>NIGAJUN 88</p>
            <p>{product?.canBuy ? <a href="#product-terms"><u><Copy en="Product details, shipping and returns" ko="제품 표시사항 및 배송·반품 정보 보기" /></u></a> : <><Copy en="Volume and directions will be available after we verify the label." ko="용량과 사용 방법은 제품 표시사항을 확인한 뒤 안내합니다." /></>}</p>
            <p><a href="/board?tab=inquiry"><Copy en="Product inquiries" ko="제품 문의" /></a> · <a href="/terms"><Copy en="Shipping and returns" ko="배송 및 반품 안내" /></a></p>
          </div>
        )}
      </section>
    </article>
  );
}
