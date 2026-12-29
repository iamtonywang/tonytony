import { Copy } from "@/lib/language";
import type { Metadata } from "next";
import Image from "next/image";

import SignatureLine from "@/components/sections/SignatureLine";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: {
    absolute: "WHY? | TONY WANG",
  },
  description:
    "Discover why TONY WANG created NIGAJUN and the principles of truth, proof, innovation, and creation behind the work.",
  alternates: {
    canonical: "https://www.iamtonywang.com/why",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://www.iamtonywang.com/why",
    siteName: "TONY WANG",
    title: "WHY? | TONY WANG",
    description:
      "Discover why TONY WANG created NIGAJUN and the principles of truth, proof, innovation, and creation behind the work.",
    images: [
      {
        url: "/landing-assets/tonywang-why-hero-v4.webp",
        width: 1200,
        height: 1700,
        alt: "WHY by TONY WANG",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "WHY? | TONY WANG",
    description:
      "Discover why TONY WANG created NIGAJUN and the principles of truth, proof, innovation, and creation behind the work.",
    images: ["/landing-assets/tonywang-why-hero-v4.webp"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function WhyPage() {
  return (
    <div className={styles.why}>
      <SignatureLine />

      <section
        className={styles.heroIdentity}
        aria-labelledby="why-hero-title"
      >
        <p className={styles.heroBrand}>TONY WANG</p>
        <h1 id="why-hero-title" className={styles.heroTitle}>
          <Copy en="WHY?" ko="왜일까요?" />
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
                  src="/landing-assets/tonywang-why-hero-v4.webp"
                  alt="Two people representing identity, purpose, and the question of WHY"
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
      </section>

      <SignatureLine />

      <section className={styles.section}>
        <p className={styles.sectionTitle}><Copy en="Why has TONY WANG appeared only now?" ko="토니왕은 왜 이제야 세상에 나왔을까요?" /></p>
        <p className={styles.bodyCopy}>
          <Copy en="To reveal. To expose. To prove. To inspire. To make one thing unmistakably clear." ko="드러내고, 밝히고, 증명하고, 영감을 주기 위해서입니다. 단 한 가지를 분명히 하기 위해서입니다." />
        </p>
        <p className={styles.bodyCopy}><Copy en="Innovation and Creation." ko="혁신과 창조." /></p>
        <p className={styles.bodyCopy}><Copy en="This is where it begins." ko="여기서 시작합니다." /></p>
        <p className={styles.bodyCopy}><Copy en="To create transformation through a single mechanism." ko="하나의 원리로 변화를 일으키기 위해서입니다." /></p>
      </section>

      <SignatureLine />

      <section className={styles.section}>
        <h2 className={styles.brandTitle}>NIGAJUN</h2>
        <p className={styles.bodyCopy}>
          <Copy en="A realm reserved only for those who have earned it through sweat." ko="땀으로 일군 사람에게만 허락되는 영역입니다." />
        </p>
      </section>

      <SignatureLine />

      <section className={styles.section}>
        <h2 className={styles.brandTitle}><Copy en="What is Creation?" ko="창조란 무엇일까요?" /></h2>
        <p className={styles.bodyCopy}>
          <Copy en="Creation demands obsession. Creation demands madness. Creation means bringing into existence what the world has never seen. We came to solve the puzzle of skin." ko="창조에는 집념이 필요합니다. 미칠 듯 몰입해, 세상에 없던 것을 만들어 내는 일입니다. 우리는 피부에 관한 퍼즐을 풀기 위해 왔습니다." />
        </p>
      </section>

      <SignatureLine />

      <section className={styles.section}>
        <p className={styles.bodyCopy}>
          <Copy en="If you seek transformation, Welcome. If you cannot recognize value, if all you have are doubts, Walk away. We are not here to explain. We are not here to convince you. We create." ko="변화를 원한다면 환영합니다. 가치를 알아보지 못하고 의심만 남았다면 떠나셔도 좋습니다. 우리는 설명하거나 설득하기 위해 여기에 있지 않습니다. 우리는 창조합니다." />
        </p>
      </section>

      <div className={styles.footerDivider} aria-hidden="true" />
    </div>
  );
}
