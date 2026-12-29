import Link from "next/link";
import { shop } from "../_server/shop";
import styles from "../store.module.css";

export default async function Page() {
  const store=await shop();
  return <main>
    <h1>상품·재고</h1>
    <p>상품별 가격, 재고, 배송·반품 조건과 판매 상태를 관리합니다.</p>
    {!store ? <p role="alert">운영자 권한 또는 연결 상태를 확인하세요.</p> :
    <div className={styles.grid}>
      {store.items.map(item=><Link className={styles.card} key={item.slug} href={"/admin/products/"+item.slug}>
        <small>{item.enabled?"판매 설정 켜짐":"판매 중지"}</small>
        <strong>{item.name}</strong>
        <span>{item.price && item.price>0?item.price.toLocaleString("ko-KR")+"원":"가격 확인 필요"}</span>
        <span>{item.qty===null?"재고 미등록":"재고 "+item.qty+"개"} · 관리 →</span>
      </Link>)}
    </div>}
  </main>;
}
