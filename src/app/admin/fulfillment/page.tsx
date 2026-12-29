import { redirect } from "next/navigation";
import { getAdminSession } from "../_server/getAdminSession";
import Queue from "./Queue";

export default async function Page() {
  if (!(await getAdminSession()).isAdmin) redirect("/");
  return <section><h1>직접판매 배송 · 취소 · 반품</h1><Queue /></section>;
}
