"use client";

import { Copy, useLanguage } from "@/lib/language";
import { Fragment, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import SignatureLine from "@/components/sections/SignatureLine";
import styles from "./Nigajun44View.module.css";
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

const MANIFESTO_TEXT = "제품은 유저가 직접 사용해야 거짓과 진실을 알 수 있어.";
const SECTION4_MANIFESTO_LINES = [
  "과장된 표현도 자극적인 광고도 하고 싶지 않아.",
  "최고의 위치는 거짓된 홍보로 되는 게 아냐.",
  "허구와 유혹으로 가득 찬 광고가 무슨 필요가 있어?",
];
const SECTION5_MANIFESTO_LINES = [
  "I DON'T LIKE LYING",
  "나는 거짓이 싫다.",
  "성분이 뭐고 어떤 구조라고 떠들고 싶지 않아.",
  "유저를 속이며 이익을 만들고 싶지 않아. 그건 비참할 뿐이야.",
];
const SECTION6_MANIFESTO_LINES = [
  "creation?",
  "미쳐야 가질 수 있고 세상에 없던것을 만드는 것",
];
const MANIFESTO_REVEAL_TOTAL_MS = 3200;
const MANIFESTO_CHAR_DURATION_MS = 420;

/*
 * Soft Type Reveal: Section 진입 시 문장을 왼쪽부터 한 글자씩 부드럽게 공개.
 * 여러 줄이면 글자 delay가 줄을 넘어 이어져 위→아래 순서로 공개된다.
 * - JS가 없거나 실패하면 armed가 되지 않아 문장이 처음부터 보인다.
 * - observer는 시작 즉시 disconnect되어 한 번만 실행된다.
 * - 접근성: 각 줄 p의 aria-label로 완전한 문장을 제공하고 글자 span은 aria-hidden.
 */
function ManifestoReveal({
  lines,
  lineClasses,
}: {
  lines: string[];
  /* 줄 index별 추가 클래스(예: Section 5 첫 줄 강조). 없으면 공통 Typography만 사용. */
  lineClasses?: (string | undefined)[];
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [armed, setArmed] = useState(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const frame = requestAnimationFrame(() => setArmed(true));
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, []);

  const glyphCount = lines.reduce(
    (sum, line) => sum + Array.from(line.replace(/ /g, "")).length,
    0,
  );
  const stepMs =
    (MANIFESTO_REVEAL_TOTAL_MS - MANIFESTO_CHAR_DURATION_MS) / Math.max(1, glyphCount - 1);

  const stateClass = started
    ? styles.manifestoCopyStarted
    : armed
      ? styles.manifestoCopyArmed
      : "";

  let glyphIndex = 0;

  return (
    <div ref={ref} className={`${styles.manifestoCopy} ${stateClass}`}>
      {lines.map((line, lineIdx) => (
        <p
          key={lineIdx}
          className={
            lineClasses?.[lineIdx]
              ? `${styles.bodyCopy} ${lineClasses[lineIdx]}`
              : styles.bodyCopy
          }
          aria-label={line}
        >
          {line.split(" ").map((word, wordIdx) => (
            <Fragment key={wordIdx}>
              {wordIdx > 0 ? " " : null}
              <span className={styles.manifestoWord} aria-hidden="true">
                {Array.from(word).map((char, charIdx) => {
                  const delayMs = Math.round(glyphIndex * stepMs);
                  glyphIndex += 1;
                  return (
                    <span
                      key={charIdx}
                      className={styles.manifestoChar}
                      style={started ? { animationDelay: `${delayMs}ms` } : undefined}
                    >
                      {char}
                    </span>
                  );
                })}
              </span>
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}

export default function Nigajun44View({ product }: Props) {
  const ko = useLanguage() === "ko";
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  return (
    <article className={styles.detailPage}>
      <SignatureLine />

      {/* Section 1: Product Identity */}
      <section
        className={`${styles.landingSection} ${styles.introSection}`}
        aria-label="Product Identity"
      >
        <h1 className={styles.brandTitle}>TONY WANG</h1>
        <p className={styles.sectionTitle}>NIGAJUN 44</p>
        <p className={styles.bodyCopy}><Copy en="Proteo Phyto Complex" ko="프로테오 파이토 콤플렉스" /></p>
        <p className={styles.bodyCopy}><Copy en="Hybrid End Skincare" ko="하이브리드 엔드 스킨케어" /></p>
        <a id="purchase-info-link" className="catalog-jump" href="#purchase-info"><Copy en="Availability & product information ↓" ko="판매 상태 및 상품 정보 ↓" /></a>
      </section>

      <SignatureLine />

      {/* Section 2: 문구(이미지 위) → heroImage */}
      <section
        className={styles.landingSection}
        aria-label="Manifesto Introduction"
      >
        <p className={styles.bodyCopy}>{<Copy en="Sometimes we struggle to tell truth from falsehood." ko="무엇이 진실이고 무엇이 거짓인지 때론 모르고 살아간다" />}</p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-44-section-02-new.webp"
        alt="NIGAJUN 44 portrait of Tony Wang"
        priority
      />

      <SignatureLine />

      {/* Section 3: Roman Number + 한 줄 Manifesto (Soft Type Reveal) */}
      <section
        className={`${styles.landingSection} ${styles.manifestoSection} ${styles.uniformSection}`}
      >
        <p className={styles.manifestoNumeral} aria-hidden="true">
          III
        </p>
        <ManifestoReveal lines={ko ? [MANIFESTO_TEXT] : ["Only by trying a product yourself can you tell what is real."]} />
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-44-section-03-v2.webp"
        alt=""
      />

      <SignatureLine />

      {/* Section 4: Roman Number + 한 줄 Manifesto (Section 3과 동일 시스템) */}
      <section
        className={`${styles.landingSection} ${styles.manifestoSection} ${styles.uniformSection}`}
      >
        <p className={styles.manifestoNumeral} aria-hidden="true">
          IV
        </p>
        <ManifestoReveal lines={ko ? SECTION4_MANIFESTO_LINES : ["I don’t want to exaggerate or make sensational ads.", "False publicity won’t earn you a place at the top.", "What good are ads built on fiction and temptation?"]} />
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-44-section-04.webp"
        alt=""
      />

      <SignatureLine />

      {/* Section 5: Roman Number + Manifesto (Section 3·4와 동일 시스템) */}
      <section
        className={`${styles.landingSection} ${styles.manifestoSection} ${styles.uniformSection}`}
      >
        <p className={styles.manifestoNumeral} aria-hidden="true">
          V
        </p>
        <ManifestoReveal
          lines={ko ? SECTION5_MANIFESTO_LINES : ["I hate lies.", "I don’t want to boast about ingredients or structures.", "I don’t want to profit from misleading people. That would be miserable."]}
          lineClasses={[styles.manifestoLead]}
        />
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-44-section-05-v2.webp"
        alt="NIGAJUN 44 editorial portrait with integrity manifesto"
      />

      <SignatureLine />

      {/* Section 6: Roman Number + Manifesto (Section 3~5와 동일 시스템) */}
      <section
        className={`${styles.landingSection} ${styles.manifestoSection} ${styles.uniformSection}`}
      >
        <p className={styles.manifestoNumeral} aria-hidden="true">
          VI
        </p>
        <ManifestoReveal
          lines={ko ? SECTION6_MANIFESTO_LINES : ["Creation?", "It takes obsession to make something the world has never seen."]}
          lineClasses={[styles.manifestoCreation]}
        />
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-44-section-06.webp"
        alt=""
      />

      <SignatureLine />

      {/* Section 7 */}
      <section className={`${styles.landingSection} ${styles.uniformSection}`}>
        <p className={styles.bodyCopy}>{<Copy en="I came into this world to solve the puzzle of skin." ko="피부에 관한 퍼즐을 풀고자 세상에 나왔다" />}</p>
        <p className={styles.bodyCopy}>{<Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" />}</p>
      </section>

      <EditorialImageFrame
        src="/landing-assets/nigajun-44-section-07.webp"
        alt=""
      />

      <SignatureLine />

      <section className={styles.purchaseSection} id="purchase-info" aria-labelledby="purchase-info-link">
        <div className={styles.fourthProductCta}>
          <p className={styles.fourthProductPrice}>
            {product?.canBuy && typeof product.finalPriceAmount === "number"
              ? `₩${product.finalPriceAmount.toLocaleString("ko-KR")}`
              : ""}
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
            <div className={styles.infoBlock}>
              <div className={styles.infoTitle}><Copy en="Precautions" ko="사용 시 주의사항" /></div>
              <div className={styles.infoText}>
                <Copy en="[Directions for safe use]" ko="[사용할 때의 주의사항]" />
                <br />
                <Copy en="If you notice redness, swelling, itching" ko="화장품 사용 시 또는 사용 후 직사광선에 의하여" />
                <br />
                <Copy en="or other unusual reactions during or after use," ko="사용 부위가 붉은 반점, 부어오름 또는 가려움증 등의" />
                <br />
                <Copy en="including after exposure to direct sunlight," ko="이상 증상이나 부작용이 있는 경우에는" />
                <br />
                <Copy en="consult a medical professional." ko="전문의 등과 상담할 것" />
                <br />
                <Copy en="Avoid use on broken skin." ko="상처가 있는 부위 등에는 사용을 자제할 것" />
              </div>
            </div>

            <div className={styles.infoBlock}>
              <div className={styles.infoTitle}><Copy en="Storage and handling" ko="보관 및 취급 시 주의사항" /></div>
              <div className={styles.infoText}>
                <Copy en="Keep out of reach of children." ko="어린이의 손이 닿지 않는 곳에 보관할 것" />
                <br />
                <Copy en="Keep away from direct sunlight." ko="직사광선을 피해서 보관할 것" />
              </div>
            </div>

            <div className={styles.infoBlock}>
              <div className={styles.infoTitle}><Copy en="Product details" ko="제품 전체 정보" /></div>
              <div className={styles.infoText}>
                {product?.canBuy ? <a href="#product-terms"><u><Copy en="Product details, shipping and returns" ko="제품 표시사항 및 배송·반품 정보 보기" /></u></a> : <><Copy en="Product name NIGAJUN 44" ko="제품명 nigajun 44" />
                <br />
                <Copy en="Volume 50 mL" ko="용량 50ML" />
                <br />
                <Copy en="Directions and expiry information will follow label verification." ko="사용 방법과 사용기한은 최종 제품 표시사항을 확인한 뒤 안내합니다." />
                <br />
                <Copy en="Manufacturer and responsible distributor details will be verified against the label before sale." ko="제조업자 및 책임판매업자 정보는 판매 개시 전 제품 표시사항과 대조 후 안내합니다." />
                <br />
                <Copy en="Functional cosmetic review or notification status is being checked." ko="기능성 화장품 심사·보고 여부는 확인 중입니다." />
                <br />
                <Copy en="Customer service 070 4488 8800" ko="소비자 상담실 070 4488 8800" />
                <br />
                <Copy en="Exchanges or compensation may be available under the Korea Fair Trade Commission’s Consumer Dispute Resolution Standards." ko="품질보증기준 본 제품은 공정거래위원회 고시 소비자분쟁해결 기준에 의거 교환 또는 보상 받을 수 있습니다." /></>}
              </div>
            </div>
          </div>
        )}
      </section>
    </article>
  );
}
