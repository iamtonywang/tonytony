import NavigationStatus from "./NavigationStatus";
import AlertCount from "./alerts/AlertCount";
import { getLanguage } from "@/lib/languageServer";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import { getAdminSession } from "./_server/getAdminSession";
import styles from "./store.module.css";

export default async function AdminLayout({children}:{children:ReactNode}) {
  const [language, session] = await Promise.all([getLanguage(), getAdminSession()]);
  const ko = language === "ko";
  const menus = [
    ["",(ko ? "대시보드" : "Dashboard")],["/products",(ko ? "상품·재고" : "Products & stock")],["/orders",(ko ? "주문·배송" : "Orders & shipping")],["/refunds",(ko ? "취소·환불" : "Cancellations & refunds")],
    ["/users",(ko ? "회원 관리" : "Members")],["/cash",(ko ? "매출·입금" : "Sales & deposits")],["/boards",(ko ? "통합 게시판" : "Board")],
    ["/alerts",ko ? "알림센터" : "Alerts"], ["/analytics",ko ? "유입 분석" : "Traffic"],
  ];
  if(!session.authenticated || !session.isAdmin) redirect("/");
  return <section className={styles.shell} style={{maxWidth:1080,margin:"24px auto",padding:"0 16px"}}>
    {session.adminRole==="super_admin" && <nav aria-label={ko ? "쇼핑몰 관리" : "Store management"} className={styles.nav}>
      {menus.map(([path,title])=><Link key={title} href={"/admin"+path} prefetch={false}>{title}{path==="/alerts" && <AlertCount />}<NavigationStatus /></Link>)}
    </nav>}
    {children}
  </section>;
}
