import { Copy } from "@/lib/language";
import type { Metadata } from "next";
import Image from "next/image";

import SignatureLine from "@/components/sections/SignatureLine";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: {
    absolute: "OUR WORK | TONY WANG",
  },
  description:
    "Explore TONY WANG's creative philosophy, research vision, and the work behind NIGAJUN.",
  alternates: {
    canonical: "https://www.iamtonywang.com/ourwork",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://www.iamtonywang.com/ourwork",
    siteName: "TONY WANG",
    title: "OUR WORK | TONY WANG",
    description:
      "Explore TONY WANG's creative philosophy, research vision, and the work behind NIGAJUN.",
    images: [
      {
        url: "/landing-assets/tonywang-ourwork-hero-clean-v4.webp",
        width: 1200,
        height: 1700,
        alt: "OUR WORK by TONY WANG",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "OUR WORK | TONY WANG",
    description:
      "Explore TONY WANG's creative philosophy, research vision, and the work behind NIGAJUN.",
    images: ["/landing-assets/tonywang-ourwork-hero-clean-v4.webp"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function OurWorkPage() {
  return (
    <div className={styles.ourwork}>
      <SignatureLine />

      <section
        className={styles.heroIdentity}
        aria-labelledby="ourwork-hero-title"
      >
        <p className={styles.heroBrand}>TONY WANG</p>
        <h1 id="ourwork-hero-title" className={styles.heroTitle}>
          <Copy en="OUR WORK" ko="우리가 하는 일" />
        </h1>
        <p className={styles.heroInstitute}>
          <Copy en="DERMA PHYTON Global Institute" ko="더마 파이톤 글로벌 연구소" />
        </p>
        <p className={styles.heroSubtitle}>
          <Copy en="Plant cell gene protein" ko="식물세포 유전자 단백질" />
        </p>
      </section>

      <section className={styles.hero}>
        <div className={styles.heroFadeX}>
          <div className={styles.heroFadeY}>
            <div className={styles.heroFadeShape}>
              <div className={styles.heroMedia}>
                <Image
                  src="/landing-assets/tonywang-ourwork-hero-v5.webp"
                  alt="Portrait representing creative work and human experience"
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
        <div
          className={`${styles.heroMessage} notranslate`}
          translate="no"
        >
          <div className={styles.heroMessageLines}>
            <span><Copy en="We live in a time of worn-out ideas and loose standards." ko="우리는 낡고 허술한 시대에 살고 있어" /></span>
            <span><Copy en="Sometimes we struggle to tell truth from falsehood." ko="무엇이 진실이고 무엇이 거짓인지 때론 모르고 살아 간다" /></span>
            <span><Copy en="In a world where truth becomes falsehood and falsehood becomes truth," ko="진실이 거짓이고 거짓이 진실이 되는 세상" /></span>
            <span>
              <Copy en="money can make a claim sound true," ko="자본의 힘이 진실이고 때론 없다는 것이" />{" "}
              <br className={styles.mobileOnlyBreak} />
              <Copy en="and its absence can make the truth sound like a lie." ko="거짓도 되기도 한다" />
            </span>
            <span><Copy en="I find that deeply troubling." ko="매우 안타깝고 괴로운 것이다" /></span>
            <span>
              <Copy en="At TONY WANG, only proof counts." ko="TONY WANG 은 입증만 있다" />{" "}
              <br className={styles.mobileOnlyBreak} />
              <Copy en="Proof carries great weight and responsibility." ko="입증이란 가장 무겁고 책임감이 따른다" />
            </span>
            <span>
              <Copy en="It is my strength, something money" ko="그것이 나의 힘이자 자본의 힘과는" />{" "}
              <br className={styles.mobileOnlyBreak} />
              <Copy en="can never match." ko="비교도 할 수 없는 성역이다" />
            </span>
            <span><Copy en="Now I set out in pursuit of innovation and creation." ko="이제 Innovation and Creation 이루기 위해 출발한다" /></span>
            <span>
              <Copy en="I came into this world to bring about change" ko="하나의 메커니즘으로 변혁을 만들기 위해" />{" "}
              <br className={styles.mobileOnlyBreak} />
              <Copy en="through a single mechanism." ko="세상에 나온 것이다" />
            </span>
            <span className={`${styles.heroMessageBrand} ${styles.heroMessageBrandStart}`}>NIGAJUN</span>
            <span className={styles.heroMessageBrand}><Copy en="One day in August 2026 TONY WANG" ko="2026년 8월 어느 날, 토니왕" /></span>
          </div>
        </div>
      </section>

      <SignatureLine />

      <section className={styles.section}>
        <p className={styles.bodyCopy}>
          <Copy en="Everyone experiences at least one crazy challenge in life." ko="누구나 살면서 한 번쯤은 무모한 도전을 합니다." />
        </p>
        <p className={styles.bodyCopy}>
          <Copy en="Countless sighs, tears, relentless failures, unbearable pain, hard-earned success, and moments of giving up..." ko="수없이 내쉰 한숨과 눈물, 거듭되는 실패와 견디기 힘든 고통, 어렵게 얻은 성공과 포기하는 순간들…" />
        </p>
        <p className={styles.bodyCopy}><Copy en="These are the paths that divide us." ko="그 길 위에서 우리는 서로 다른 방향으로 나아갑니다." /></p>
        <p className={styles.bodyCopy}><Copy en="Yes, this is life." ko="그래요, 이것이 인생입니다." /></p>
      </section>

      <SignatureLine />

      <section className={styles.section}>
        <p className={styles.bodyCopy}>
          <Copy en="They are the marks left by time in the panoramic journey of every human life." ko="누구나 살아가는 긴 여정에 시간이 남긴 흔적입니다." />
        </p>
      </section>

      <SignatureLine />

      <section className={styles.section}>
        <p className={styles.bodyCopy}>
          <Copy en="Among the 8.2 billion people on this planet, each of us carries a story of failure and success." ko="지구에 사는 82억 명 모두에게 실패와 성공의 이야기가 있습니다." />
        </p>
      </section>

      <SignatureLine />

      <section className={styles.section}>
        <h2 className={styles.brandTitle}><Copy en="So, what is creation?" ko="그렇다면 창조란 무엇일까요?" /></h2>
      </section>

      <SignatureLine />

      <section className={styles.section}>
        <p className={styles.sectionTitle}>
          <Copy en="To create, you have to be willing to go a little crazy." ko="창조하려면 조금은 미칠 각오를 해야 합니다." />
        </p>
        <p className={styles.sectionTitle}>
          <Copy en="You have to build something the world has never seen before." ko="세상에 없던 것을 만들어야 하니까요." />
        </p>
      </section>

      <div className={styles.footerDivider} aria-hidden="true" />
    </div>
  );
}
