import { getLanguage } from "@/lib/languageServer";
import Link from "next/link";
import { shop } from "../_server/shop";
import styles from "../store.module.css";

export default async function Page() {
  const [language, store] = await Promise.all([getLanguage(), shop()]);
  const ko = language === "ko";
  return <main>
    <h1>{ko ? "상품·재고" : "Products & stock"}</h1>
    <p>{ko ? "상품별 가격, 재고, 배송·반품 조건과 판매 상태를 관리합니다." : "Manage prices, inventory, shipping, returns and sales for each product."}</p>
    {!store ? <p role="alert">{ko ? "운영자 권한 또는 연결 상태를 확인하세요." : "Check the store owner permissions and database connection."}</p> :
    <div data-ready28="products" className={styles.grid}>
      {store.items.map(item=><Link prefetch={false} className={styles.card} key={item.slug} href={"/admin/products/"+item.slug}>
        <small>{item.enabled?(ko ? "판매 설정 켜짐" : "Sales enabled"):(ko ? "판매 중지" : "Sales paused")}</small>
        <strong>{item.name}</strong>
        <span>{item.price && item.price>0?item.price.toLocaleString(ko ? "ko-KR" : "en-US")+(ko ? "원" : " KRW"):(ko ? "가격 확인 필요" : "Check price")}</span>
        <span>{item.qty===null?(ko ? "재고 미등록" : "Stock not set"):(ko ? "재고" : "Stock") + " "+item.qty+(ko ? "개" : "")} {ko ? "· 관리 →" : "· Manage →"}</span>
      </Link>)}
    </div>}
  </main>;
}
