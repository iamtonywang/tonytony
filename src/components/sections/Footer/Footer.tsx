import Link from "next/link";
import { getLanguage } from "@/lib/languageServer";
import { merchant } from "./merchant";
import styles from "./Footer.module.css";

export default async function Footer() {
  if ((await getLanguage()) === "en") return (
    <footer className={styles.footer} lang="en">
      <div className={styles.text}>
        <p><strong>TONYWANG</strong> · Business registration No. {merchant.businessNumber}</p>
        <p>Room 302, 3F, 738 Samseonghyeon-ro, Yugok-dong, Gyeongsan-si, Gyeongsangbuk-do</p>
        <p>Hosting by Vercel</p>
        <details className={styles.labs}>
          <summary>Registered business details in Korean</summary>
          <p lang="ko">{merchant.name} · 대표자 {merchant.representative}</p>
          <p lang="ko">사업장 소재지 {merchant.businessAddress}</p>
          <p>Online sales registration No. <span lang="ko">{merchant.salesRegistration}</span></p>
          <p>Privacy officer <span lang="ko">{merchant.privacyOfficer}</span></p>
        </details>
        <details className={styles.labs}>
          <summary>Laboratory locations</summary>
          <p>Lab 1 · 18808, Gumi-do Bundang-gu, Seongnam-si</p>
          <p>Lab 2 · 738 Samsung Hyun-ro, Gyeongsan-si, Global Business Center</p>
          <p>For returns, confirm the collection procedure and address with customer support.</p>
        </details>
        <p>Customer support <a href={"tel:" + merchant.phone}>{merchant.phone}</a> · <a href={"mailto:" + merchant.support}>{merchant.support}</a></p>
        <p>Weekdays 10 am to 6 pm · Closed on weekends and public holidays</p>
        <p>Privacy officer · <a href={"mailto:" + merchant.privacyEmail}>{merchant.privacyEmail}</a></p>
      </div>
      <nav className={styles.policyLinks} aria-label="Store information">
        <Link prefetch={false} href="/terms" className={styles.policyLink}>Terms of Use</Link>
        <Link prefetch={false} href="/terms#returns" className={styles.policyLink}>Cancellations, returns and refunds</Link>
        <Link prefetch={false} href="/privacy" className={styles.policyLink}><strong>Privacy Policy</strong></Link>
      </nav>
      <p className={styles.copyright}>Copyright ⓒ TONYWANG All Rights Reserved.</p>
    </footer>
  );
  return (
    <footer className={styles.footer} lang="ko">
      <div className={styles.text}>
        <p><strong>{merchant.name}</strong> · 대표자 {merchant.representative}</p>
        <p>사업장 소재지 {merchant.businessAddress}</p>
        <p>사업자등록번호 {merchant.businessNumber}</p>
        <p>통신판매업 신고번호 {merchant.salesRegistration}</p>
        <p>호스팅 서비스 제공자 Vercel</p>
        <details className={styles.labs}>
          <summary>연구소 위치</summary>
          <p>제1연구소 · 18808, Gumi-do Bundang-gu, Seongnam-si</p>
          <p>제2연구소 · 738 Samsung Hyun-ro, Gyeongsan-si, Global Business Center</p>
          <p>반품하실 때에는 고객센터를 통해 회수 방법과 주소를 확인해 주세요.</p>
        </details>
        <p>고객센터 <a href={"tel:" + merchant.phone}>{merchant.phone}</a> · <a href={"mailto:" + merchant.support}>{merchant.support}</a></p>
        <p>평일 10시~18시 · 토요일, 일요일, 공휴일 휴무</p>
        <p>개인정보 보호책임자 {merchant.privacyOfficer} · <a href={"mailto:" + merchant.privacyEmail}>{merchant.privacyEmail}</a></p>
      </div>
      <nav className={styles.policyLinks} aria-label="쇼핑몰 이용 안내">
        <Link prefetch={false} href="/terms" className={styles.policyLink}>이용약관</Link>
        <Link prefetch={false} href="/terms#returns" className={styles.policyLink}>취소·반품·환불</Link>
        <Link prefetch={false} href="/privacy" className={styles.policyLink}><strong>개인정보처리방침</strong></Link>
      </nav>
      <p className={styles.copyright}>Copyright ⓒ TONYWANG All Rights Reserved.</p>
    </footer>
  );
}
