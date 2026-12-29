import { Copy } from "@/lib/language";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";

import SignatureLine from "@/components/sections/SignatureLine";
import styles from "./page.module.css";

const HOME_URL = "https://www.iamtonywang.com";
const HOME_TITLE = "TONY WANG | DERMA PHYTON Global Institute";
const HOME_DESCRIPTION =
  "Plant cell gene protein research by TONY WANG at DERMA PHYTON Global Institute, developing ProteoPhytoComplex and NIGAJUN through proof and innovation.";
const HOME_OG_IMAGE = `${HOME_URL}/landing-assets/tonywang-home-hero-clean-v4.webp`;

export const metadata: Metadata = {
  title: {
    absolute: HOME_TITLE,
  },
  description: HOME_DESCRIPTION,
  alternates: {
    canonical: HOME_URL,
  },
  openGraph: {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    url: HOME_URL,
    siteName: "TONY WANG",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: HOME_OG_IMAGE,
        width: 1200,
        height: 1700,
        alt: "TONY WANG — DERMA PHYTON Global Institute",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: [HOME_OG_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
};

const homeJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "TONY WANG",
  alternateName: "DERMA PHYTON Global Institute",
  url: HOME_URL,
  description: HOME_DESCRIPTION,
  inLanguage: "en",
};

export default function HomePage() {
  return (
    <div className={styles.home}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(homeJsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <SignatureLine />

      <section className={styles.heroIdentity} aria-labelledby="home-hero-title">
        <h1 id="home-hero-title" className={styles.heroTitle}>
          TONY WANG
        </h1>
        <h2 className={styles.heroInstitute}>
          <Copy en="DERMA PHYTON Global Institute" ko="더마 파이톤 글로벌 연구소" />
        </h2>
        <h3 className={styles.heroSubtitle}>
          <Copy en="Plant cell gene protein" ko="식물세포 유전자 단백질" />
        </h3>
      </section>

      <section className={styles.hero}>
        <div className={styles.heroFadeX}>
          <div className={styles.heroFadeY}>
            <div className={styles.heroFadeShape}>
              <div className={styles.heroMedia}>
                <Image
                  src="/landing-assets/tonywang-home-hero-clean-v4.webp"
                  alt="Tony Wang founder portrait for DERMA PHYTON Global Institute"
                  fill
                  priority
                  sizes="(max-width: 768px) min(430px, 100vw), min(720px, 100vw)"
                  className={styles.heroImage}
                />
              </div>
              <div className={styles.heroScrim} aria-hidden="true" />
            </div>
          </div>
        </div>
        <div className={styles.heroMessage}>
          <p className={styles.heroMessageLines}>
            <span><Copy en="No long explanation is needed." ko="긴 설명은 필요하지 않아" /></span>
            <span>
              <Copy en="Lying is shameful. I don’t want to boast about ingredients" ko="거짓은 수치이고 창피한 행위야 성분이 뭐고" />{" "}
              <br className={styles.mobileOnlyBreak} />
              <Copy en="or explain how they’re structured." ko="어떤 구조라고 떠들고 싶지 않아" />
            </span>
            <span>
              <Copy en="I know fancy words are of little use." ko="화려한 설명이 소용이 없다는 것을 알기에,,,,,," />
            </span>
            <span>
              <Copy en="I don’t need to call myself the best." ko="최고라고 말할 필요도 없어 스스로 얘기 하는건" />{" "}
              <br className={styles.mobileOnlyBreak} />
              <Copy en="That would be contradictory and embarrassing." ko="모순이고 창피한 행동이야" />
            </span>
            <span className={styles.heroMessageBrand}>NIGAJUN</span>
            <span className={styles.heroMessageBrand}><Copy en="I MADE IT FOR YOU" ko="당신을 위해 만들었습니다" /></span>
            <span>
              <Copy en="I set out to solve every puzzle about skin." ko="피부를 위한 모든 퍼즐을 풀고자 세상에 나왔다" />{" "}
              <br className={styles.mobileOnlyBreak} />
              <Copy en="Only proof reveals the truth." ko="입증만이 진실이고 그것이 정직한 사실이다" />
            </span>
            <span>
              <Copy en="We don’t need a thousand exaggerated claims." ko="수천 마디 거짓 과장된 표현은 필요 없다" />
            </span>
          </p>
        </div>
      </section>

      <SignatureLine />

      <section className={styles.introduction}>
        <p className={styles.bodyCopy}>
          <Copy en="Plant Cell Gene Protein is a protein that precisely regulates the signaling of damaged skin to activate recovery and regeneration." ko="식물세포 유전자 단백질은 손상된 피부의 신호를 정밀하게 조절해 회복과 재생을 활성화하는 단백질입니다." />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="ProteoPhytoComplex plant-based protein complex." ko="프로테오파이토컴플렉스 식물성 단백질 복합체." />
        </p>
      </section>

      <SignatureLine />

      <section className={styles.launch}>
        <h2 className={styles.productTitle}>NIGAJUN</h2>
        <Link className={`${styles.launchDate} catalog-home`} href="/products"><Copy en="Explore products" ko="상품 정보 보기" /></Link>
      </section>

      <SignatureLine />

      <section className={styles.manifesto}>
        <p className={styles.brandTitle}>TONY WANG</p>
        <p className={styles.bodyCopy}>
          <Copy en="set out to achieve innovation and creation Area for achieving transformation as a mechanism the absolute realm that only a creator can do" ko="혁신과 창조를 향한 여정에 나섰습니다. 하나의 원리로 변화를 만들어 내는 일은 창조자만의 영역입니다." />
        </p>
        <p className={styles.manifestoBridge}><Copy en="TONY WANG AND NIGAJUN AND Start We're going on a long journey now" ko="토니왕과 니가준, 이제 긴 여정을 시작합니다." /></p>
        <time className={`${styles.launchDate} catalog-home`} dateTime="2026-08">
          <Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" />
        </time>
      </section>

      <div className={styles.footerDivider} aria-hidden="true" />
    </div>
  );
}
