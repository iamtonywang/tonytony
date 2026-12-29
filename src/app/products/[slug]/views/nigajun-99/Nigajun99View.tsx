"use client";

import { Copy } from "@/lib/language";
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
        <p className={styles.sectionTitle}><Copy en="Mixed Protein itchy skin care cream" ko="혼합 단백질 가려운 피부 관리 크림" /></p>
        <p className={styles.bodyCopy}><Copy en="Proteo Phyto Complex" ko="프로테오 파이토 콤플렉스" /></p>
        <p className={styles.bodyCopy}><Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" /></p>
        <a id="purchase-info-link" className="catalog-jump" href="#purchase-info"><Copy en="Availability & product information ↓" ko="판매 상태 및 상품 정보 ↓" /></a>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Hydration Promise">
        <p className={styles.sectionTitle}>
          <Copy en="Relieve Dryness. Restore Comfort. Reveal Healthy Skin." ko="건조함을 덜고 편안하고 건강한 피부로" />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="NIGAJUN99 is specially formulated to provide intensive hydration for dry, uncomfortable skin. It helps replenish moisture, soothe feelings of tightness, and support a healthier-looking skin barrier for lasting comfort every day." ko="니가준 99는 건조하고 불편한 피부에 집중적으로 수분을 공급해 당김을 완화하고 피부 장벽을 건강하게 유지하도록 돕습니다." />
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
        <p className={styles.brandTitle}><Copy en="DEEP HYDRATION" ko="깊은 보습" /></p>
        <p className={styles.sectionTitle}><Copy en="Deep Hydration That Lasts" ko="깊고 오래가는 보습" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Infuses the skin with long-lasting moisture to help relieve dryness while leaving the skin feeling soft, smooth, and comfortably hydrated throughout the day." ko="수분을 오래 공급해 건조함을 덜고 하루 종일 피부를 부드럽고 촉촉하게 유지하도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/tonywang-nigajun-99-section-02.webp"
        alt="NIGAJUN 99 skin comfort editorial"
        ratio="standard"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Comfort for Dry Skin">
        <p className={styles.brandTitle}><Copy en="COMFORT FOR DRY SKIN" ko="건조한 피부를 위한 편안함" /></p>
        <p className={styles.sectionTitle}>
          <Copy en="Comfort Starts with Healthy Hydration" ko="충분한 수분에서 시작하는 편안함" />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="Designed for dry and sensitive-looking skin, the nourishing formula helps reduce the feeling of dryness and discomfort while supporting a calm, balanced complexion." ko="건조하고 민감해 보이는 피부를 위해 영양을 더해 건조함과 불편함을 줄이고 균형을 유지하도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/tonywang-nigajun-99-section-03.webp"
        alt="NIGAJUN 99 hydration and skin comfort editorial"
        ratio="standard"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Skin Barrier Support">
        <p className={styles.brandTitle}><Copy en="SKIN BARRIER SUPPORT" ko="피부 장벽 관리" /></p>
        <p className={styles.sectionTitle}><Copy en="Protect What Matters Most" ko="소중한 수분을 지켜주세요" /></p>
        <p className={styles.bodyCopy}>
          {
            <Copy en="Helps reinforce the skin's natural moisture barrier, minimizing moisture loss and maintaining healthier, more resilient-looking skin with daily use." ko="매일 피부 본연의 수분 장벽을 강화하고 수분 손실을 줄여 피부가 건강하고 탄탄해 보이도록 돕습니다." />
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
        <p className={styles.brandTitle}><Copy en="HEALTHY SKIN BEGINS HERE" ko="여기서 시작하는 건강한 피부" /></p>
        <p className={styles.sectionTitle}>
          <Copy en="Healthy Skin Begins with Lasting Moisture" ko="오래가는 보습으로 가꾸는 건강한 피부" />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="Consistent hydration helps create skin that feels smoother, more comfortable, and naturally balanced, restoring confidence through healthy-looking skin every day." ko="꾸준한 수분 공급으로 피부를 한층 부드럽고 편안하게 가꾸고 자연스러운 균형을 유지하도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/tonywang-nigajun-99-section-05.webp"
        alt="NIGAJUN 99 brand story editorial"
        ratio="standard"
      />

      <section className={styles.landingSection} aria-label="Product Description">
        <p className={styles.sectionTitle}>
          <Copy en="Hydrate Deeply. Comfort Naturally. Live Confidently." ko="깊은 보습, 자연스러운 편안함과 자신감" />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="NIGAJUN99 delivers intensive moisture and daily comfort for dry skin, helping maintain a stronger moisture barrier and a healthier-looking complexion. Because truly beautiful skin begins with lasting hydration." ko="니가준 99는 건조한 피부에 수분과 편안함을 더해 수분 장벽과 건강한 피부를 유지하도록 돕습니다. 아름다운 피부는 오래가는 보습에서 시작됩니다." />
        </p>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Daily Moisture Care">
        <p className={styles.brandTitle}><Copy en="DAILY MOISTURE CARE" ko="매일의 수분 관리" /></p>
        <p className={styles.sectionTitle}><Copy en="Everyday Care for Lasting Comfort" ko="편안함을 위한 일상 관리" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="The lightweight yet deeply nourishing formula absorbs quickly, delivering continuous hydration without leaving a greasy residue, making it ideal for daily skincare." ko="영양감 있는 가벼운 제형이 빠르게 흡수되어 끈적임 없이 촉촉함을 유지하므로 매일 사용하기 좋습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/tonywang-nigajun-99-section-06.webp"
        alt="NIGAJUN 99 product cream editorial"
        ratio="standard"
      />

      <div className={styles.jarCopy}>

        <p className={styles.jarBrand}>NIGAJUN 99</p>
        <p className={styles.jarSub}><Copy en="Mixed Protein itchy skin care cream" ko="혼합 단백질 가려운 피부 관리 크림" /></p>
        <p className={styles.jarSub}><Copy en="Proteo Phyto Complex" ko="프로테오 파이토 콤플렉스" /></p>
        <p className={styles.jarSub}><Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" /></p>
      </div>

      <SignatureLine />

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
            <p>NIGAJUN 99</p>
            <p>{product?.canBuy ? <a href="#product-terms"><u><Copy en="Product details, shipping and returns" ko="제품 표시사항 및 배송·반품 정보 보기" /></u></a> : <><Copy en="Volume and directions will be available after we verify the label." ko="용량과 사용 방법은 제품 표시사항을 확인한 뒤 안내합니다." /></>}</p>
            <p><a href="/board?tab=inquiry"><Copy en="Product inquiries" ko="제품 문의" /></a> · <a href="/terms"><Copy en="Shipping and returns" ko="배송 및 반품 안내" /></a></p>
          </div>
        )}
      </section>
    </article>
  );
}
