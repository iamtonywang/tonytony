import Link from "next/link";
import { merchant } from "./merchant";
import styles from "./Footer.module.css";

export default function Footer() {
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
        <Link href="/terms" className={styles.policyLink}>이용약관</Link>
        <Link href="/terms#returns" className={styles.policyLink}>취소·반품·환불</Link>
        <Link href="/privacy" className={styles.policyLink}><strong>개인정보처리방침</strong></Link>
      </nav>
      <p className={styles.copyright}>Copyright ⓒ TONYWANG All Rights Reserved.</p>
    </footer>
  );
}
