import { getLanguage } from "@/lib/languageServer";
import { redirect } from "next/navigation";
import { getAdminSession } from "../_server/getAdminSession";
import Queue from "./Queue";

export default async function Page({searchParams}:{searchParams:Promise<{order?:string}>}) {
  const [language, {order}, session] = await Promise.all([getLanguage(), searchParams, getAdminSession()]);
  const ko = language === "ko";
  const initial=typeof order==="string" && /^ORD-[0-9]{13}-[A-Z0-9]{6}$/.test(order)?order:"";
  if (!session.isAdmin) redirect("/");
  return <section data-ready28="fulfillment"><h1>{ko ? "직접판매 배송 · 취소 · 반품" : "Shipping, cancellations and returns"}</h1><Queue key={initial} initial={initial} /></section>;
}
