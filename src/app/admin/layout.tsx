import { redirect } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import { getAdminSession } from "./_server/getAdminSession";
import styles from "./store.module.css";

const menus = [
  ["","대시보드"],["/products","상품·재고"],["/orders","주문·배송"],["/refunds","취소·환불"],
  ["/users","회원 관리"],["/cash","매출·입금"],["/boards","통합 게시판"],
];
export default async function AdminLayout({children}:{children:ReactNode}) {
  const session=await getAdminSession();
  if(!session.authenticated || !session.isAdmin) redirect("/");
  return <section className={styles.shell} style={{maxWidth:1080,margin:"24px auto",padding:"0 16px"}}>
    {session.adminRole==="super_admin" && <nav aria-label="쇼핑몰 관리" className={styles.nav}>
      {menus.map(([path,title])=><Link key={title} href={"/admin"+path} prefetch={false}>{title}</Link>)}
    </nav>}
    {children}
  </section>;
}
