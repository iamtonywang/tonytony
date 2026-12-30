"use client";

import { Copy } from "@/lib/language";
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
        <p className={styles.sectionTitle}><Copy en="Body Slim & Firming Cream" ko="바디 슬림 앤 퍼밍 크림" /></p>
        <p className={styles.bodyCopy}><Copy en="Proteo Phyto Complex Science" ko="프로테오 파이토 콤플렉스 과학" /></p>
        <p className={styles.bodyCopy}><Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" /></p>
        <a id="purchase-info-link" className="catalog-jump" href="#purchase-info"><Copy en="Availability & product information ↓" ko="판매 상태 및 상품 정보 ↓" /></a>
      </section>

      <SignatureLine />

      <EditorialImageFrame
        src="/landing-assets/nigajun-77-section-01.webp"
        alt=""
        priority
      />

      <section className={styles.landingSection} aria-label="Product Description">
        <p className={styles.sectionTitle}>NIGAJUN 77</p>
        <p className={styles.releaseNotice}><Copy en="Shape Your Body. Strengthen Your Confidence." ko="매끈한 몸매와 자신감을 위한 관리" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Hydrates, firms, and smooths the skin while helping create the appearance of a more refined body contour." ko="수분을 공급하고 피부를 탄탄하고 매끈하게 가꿔 몸의 윤곽이 한층 정돈돼 보이도록 돕습니다." />
        </p>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Product Summary">
        <p className={styles.bodyCopy}>
          <Copy en="A daily body care formula designed to hydrate and firm the skin for smoother, healthier-looking legs." ko="다리 피부가 부드럽고 건강해 보이도록 보습과 탄력을 관리하는 데일리 바디 제품입니다." />
        </p>
        <p className={styles.brandTitle}>NIGAJUN 77</p>
        <p className={styles.sectionTitle}><Copy en="Body Slim & Firming Cream" ko="바디 슬림 앤 퍼밍 크림" /></p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-77-section-02.webp"
        alt=""
      />

      <section className={styles.landingSection} aria-label="Street Image Description">
        <p className={styles.bodyCopy}>
          <Copy en="Transform your daily routine into lasting confidence with deeply hydrated, firmer-looking skin and a beautifully refined body line." ko="매일 촉촉하고 탄탄해 보이는 피부와 매끄러운 바디 라인을 가꿔 보세요." />
        </p>
        <p className={styles.brandTitle}>NIGAJUN77</p>
        <p className={styles.sectionTitle}><Copy en="Body Slim & Firming Cream" ko="바디 슬림 앤 퍼밍 크림" /></p>
      </section>

      <SignatureLine />

      <EditorialImageFrame
        src="/landing-assets/nigajun-77-section-03.webp"
        alt=""
      />

      <section className={styles.landingSection} aria-label="Beach Image Description">
        <p className={styles.bodyCopy}>
          <Copy en="A daily body care formula designed to hydrate and firm the skin for smoother, healthier-looking legs. The lightweight texture absorbs quickly, helping to improve skin texture while leaving the skin feeling soft, refreshed, and comfortable. With consistent daily use, it supports a more refined and toned-looking leg appearance." ko="다리 피부에 수분과 탄력을 더하는 데일리 바디 제품입니다. 가벼운 제형이 빠르게 흡수되어 피부결을 부드럽게 정돈하고 산뜻하고 편안한 느낌을 남깁니다. 꾸준히 사용하면 다리 라인이 한층 탄탄하고 매끄러워 보이도록 돕습니다." />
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
        <p className={styles.sectionTitle}><Copy en="Body Slim & Firming Cream" ko="바디 슬림 앤 퍼밍 크림" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Hydrates, firms, and smooths the skin while helping create the appearance of a more refined body contour." ko="수분을 공급하고 피부를 탄탄하고 매끈하게 가꿔 몸의 윤곽이 한층 정돈돼 보이도록 돕습니다." />
        </p>
        <p className={styles.bodyCopy}><Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" /></p>
      </section>

      <SignatureLine />

      <section className={styles.purchaseSection} id="purchase-info" aria-labelledby="purchase-info-link">
        <Image
          width={1200}
          height={1200}
          sizes="(max-width: 480px) 43vw, 205px"
          loading="lazy"
          src="/landing-assets/nigajun-77-product-jar.webp"
          alt=""
          className={styles.jarImage}
        />


        <p className={styles.brandTitle}>NIGAJUN 77</p>
        <p className={styles.sectionTitle}><Copy en="Body Slim & Firming Cream" ko="바디 슬림 앤 퍼밍 크림" /></p>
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
            <p>NIGAJUN 77</p>
            <p>{product?.canBuy ? <a href="#product-terms"><u><Copy en="Product details, shipping and returns" ko="제품 표시사항 및 배송·반품 정보 보기" /></u></a> : <><Copy en="Volume and directions will be available after we verify the label." ko="용량과 사용 방법은 제품 표시사항을 확인한 뒤 안내합니다." /></>}</p>
            <p><a href="/board?tab=inquiry"><Copy en="Product inquiries" ko="제품 문의" /></a> · <a href="/terms"><Copy en="Shipping and returns" ko="배송 및 반품 안내" /></a></p>
          </div>
        )}
      </section>
    </article>
  );
}
