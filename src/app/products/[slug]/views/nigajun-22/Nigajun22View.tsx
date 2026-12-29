"use client";

import { Copy } from "@/lib/language";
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
        <p className={styles.sectionTitle}><Copy en="Protein toothpaste" ko="단백질 치약" /></p>
        <p className={styles.bodyCopy}><Copy en="Proteo Phyto Complex Science" ko="프로테오 파이토 콤플렉스 과학" /></p>
        <p className={styles.bodyCopy}><Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" /></p>
        <a id="purchase-info-link" className="catalog-jump" href="#purchase-info"><Copy en="Availability & product information ↓" ko="판매 상태 및 상품 정보 ↓" /></a>
      </section>

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Healthy Gums">
        <p className={styles.sectionTitle}>
          <Copy en="Healthy Gums. Fresh Breath. Confident Smiles." ko="건강한 잇몸, 상쾌한 숨결, 자신 있는 미소" />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="Powered by an advanced Protein Complex, NIGAJUN22 helps support healthy gums, maintain a cleaner oral environment, and deliver long-lasting freshness with every brush." ko="니가준 22의 단백질 복합체는 양치할 때마다 잇몸 건강과 깨끗한 구강 환경을 유지하고 상쾌함이 오래가도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-22-section-01.webp"
        alt=""
        priority
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Protein Complex">
        <p className={styles.brandTitle}><Copy en="PROTEIN COMPLEX" ko="단백질 복합체" /></p>
        <p className={styles.sectionTitle}><Copy en="Powered by Protein Complex Technology" ko="단백질 복합체 기술" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="A carefully formulated Protein Complex helps care for your gums while supporting the mouth's natural balance, delivering gentle daily protection and lasting comfort." ko="세심하게 배합한 단백질 복합체가 잇몸을 관리하고 입안의 자연스러운 균형을 유지하도록 도와 매일 편안하게 사용할 수 있습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-22-section-02.webp"
        alt=""
        ratio="square"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="Oral Care">
        <p className={styles.brandTitle}><Copy en="ORAL CARE" ko="구강 관리" /></p>
        <p className={styles.sectionTitle}><Copy en="Complete Oral Care, Every Day" ko="매일 꼼꼼한 구강 관리" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Effectively removes impurities and helps keep your mouth clean and refreshed, promoting a healthier oral environment and a cleaner feeling after every brush." ko="입안의 노폐물을 제거해 양치 후 깨끗하고 상쾌한 느낌과 건강한 구강 환경을 유지하도록 돕습니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-22-section-03.webp"
        alt=""
        ratio="square"
      />

      <SignatureLine />

      <section className={styles.landingSection} aria-label="NIGAJUN 22">
        <p className={styles.brandTitle}>NIGAJUN 22</p>
        <p className={styles.sectionTitle}><Copy en="More Than Toothpaste. A Daily Oral Care Ritual." ko="치약을 넘어 매일의 구강 관리로" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Experience the power of NIGAJUN22 Protein Complex, combining gentle cleansing, gum care, and lasting freshness in one premium daily toothpaste." ko="니가준 22 단백질 복합체가 부드러운 세정과 잇몸 관리, 오래가는 상쾌함을 한 번에 제공합니다." />
        </p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-22-section-04.webp"
        alt=""
        ratio="square"
      />

      <SignatureLine />

      <section className={styles.purchaseSection} id="purchase-info" aria-labelledby="purchase-info-link">
        <p className={styles.brandTitle}><Copy en="FRESH BREATH" ko="상쾌한 숨결" /></p>
        <p className={styles.sectionTitle}><Copy en="Fresh Breath That Lasts" ko="오래가는 상쾌함" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="Designed to leave your breath feeling fresh and your mouth comfortably clean, giving you confidence from morning to night." ko="아침부터 저녁까지 입안이 상쾌하고 편안하도록 설계했습니다." />
        </p>

        <EditorialImageFrame
          src="/landing-assets/nigajun-22-section-05.webp"
          alt=""
        />

        <SignatureLine />


        <p className={styles.brandTitle}>NIGAJUN 22</p>
        <p className={styles.bodyCopy}><Copy en="Protein toothpaste" ko="단백질 치약" /></p>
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
            <p>NIGAJUN 22</p>
            <p>{product?.canBuy ? <a href="#product-terms"><u><Copy en="Product details, shipping and returns" ko="제품 표시사항 및 배송·반품 정보 보기" /></u></a> : <><Copy en="Volume and directions will be available after we verify the label." ko="용량과 사용 방법은 제품 표시사항을 확인한 뒤 안내합니다." /></>}</p>
            <p><a href="/board?tab=inquiry"><Copy en="Product inquiries" ko="제품 문의" /></a> · <a href="/terms"><Copy en="Shipping and returns" ko="배송 및 반품 안내" /></a></p>
          </div>
        )}
      </section>
    </article>
  );
}
