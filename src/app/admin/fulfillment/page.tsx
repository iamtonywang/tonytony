import { redirect } from "next/navigation";
import { getAdminSession } from "../_server/getAdminSession";
import Queue from "./Queue";

export default async function Page({searchParams}:{searchParams:Promise<{order?:string}>}) {
  const {order}=await searchParams;
  const initial=typeof order==="string" && /^ORD-[0-9]{13}-[A-Z0-9]{6}$/.test(order)?order:"";
  if (!(await getAdminSession()).isAdmin) redirect("/");
  return <section><h1>직접판매 배송 · 취소 · 반품</h1><Queue key={initial} initial={initial} /></section>;
}
