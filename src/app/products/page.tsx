import { Copy } from "@/lib/language";
import Image from "next/image";
import Link from "next/link";
import SignatureLine from "@/components/sections/SignatureLine";
import { getPublicProducts } from "./_server/getPublicProducts";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

const FIXED_ORDER = [
  "nigajun-44",
  "nigajun-99",
  "nigajun-88",
  "nigajun-77",
  "nigajun-55",
  "nigajun-22",
  "nigajun-11",
  "nigajun-00",
] as const;

export default async function ProductsPage() {
  const products = await getPublicProducts();

  const orderMap = new Map<string, number>(
    FIXED_ORDER.map((slug, idx) => [slug, idx])
  );

  const filteredAndSorted = products
    .filter((p) => !!p.slug && (orderMap.has(p.slug) || /^item-[a-z0-9][a-z0-9-]{0,47}$/.test(p.slug)))
    .sort((a, b) => {
      const ia = a.slug ? orderMap.get(a.slug) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
      const ib = b.slug ? orderMap.get(b.slug) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
      return ia - ib;
    });

  return (
    <>
      <SignatureLine />

      <section
        className={`${styles.brandIntro} ${styles.brandIntroPrimary}`}
        aria-label="Brand introduction"
      >
        <p className={styles.brandIntroBrand}>TONYWANG</p>
        <p className={styles.brandIntroTitle}><Copy en="DERMA PHYTON Global Institute" ko="더마 파이톤 글로벌 연구소" /></p>
        <p className={styles.brandIntroSubject}><Copy en="Plant cell gene protein" ko="식물세포 유전자 단백질" /></p>
        <p className={styles.brandIntroMeta}><Copy en="One day in August 2026 TONY WANG" ko="2026년 8월 어느 날, 토니왕" /></p>
        <a className="catalog-jump" href="#catalog-grid"><Copy en="View all products ↓" ko="상품 목록 바로 보기 ↓" /></a>
      </section>

      <SignatureLine />

      <section className={styles.hero} aria-label="Product collection portrait">
        <div className={styles.heroFadeX}>
          <div className={styles.heroFadeY}>
            <div className={styles.heroFadeShape}>
              <div className={styles.heroMedia}>
                <Image
                  src="/landing-assets/tonywang-products-hero-v2.webp"
                  alt="NIGAJUN product collection portrait"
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

      <section className={styles.productSelect} id="catalog-grid" aria-label="NIGAJUN products">
        <h1 className={styles.productSelectTitle}>NIGAJUN</h1>
        <h2 className={styles.productSelectSubtitle}><Copy en="I MADE IT FOR YOU." ko="당신을 위해 만들었습니다." /></h2>

        {!filteredAndSorted.length && <p role="status"><Copy en="No products to display. Please try again later." ko="현재 표시할 상품이 없습니다. 잠시 후 다시 확인해 주세요." /></p>}
        <ul className={styles.productGrid}>
          {filteredAndSorted.map((item) => {
            if (!item.slug) return null;
            const showComingSoon = !item.canBuy;
            return (
              <li key={item.slug} className={styles.productGridItem}>
                <Link href={`/products/${item.slug}`} prefetch={false} className={styles.productGridLink}>
                  <span className={styles.productGridName}>{item.productName ?? ""}</span>
                  {showComingSoon ? (
                    <span className={styles.productGridComingSoon}>{item.productStatus === "sold_out" ? <Copy en="Sold out" ko="품절" /> : <Copy en="Coming soon" ko="판매 준비 중" />}</span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <SignatureLine />

      <section className={styles.brandIntro} aria-label="Brand introduction">
        <p className={styles.brandIntroTitle}>
          <Copy en="Plant Cell Genetic Protein Laboratory" ko="식물세포 유전자 단백질 연구소" />
        </p>
        <p className={styles.brandIntroMeta}><Copy en="August 2026 TONY WANG" ko="2026년 8월 토니왕" /></p>
      </section>

      <SignatureLine />
    </>
  );
}
