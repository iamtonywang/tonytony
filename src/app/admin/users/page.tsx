import { getLanguage } from "@/lib/languageServer";
import { redirect } from "next/navigation";
import { records } from "../_server/records";
import MemberConsole from "./MemberConsole";

export default async function Page() {
  const [language, access] = await Promise.all([
    getLanguage(), records("users","access"),
  ]);
  const ko = language === "ko";
  if (access.state === "denied") redirect("/admin");
  if (access.state !== "ok") return <p role="alert">{ko ? "조회 권한을 확인하지 못했습니다. 다시 시도해 주세요." : "Could not verify access. Please try again."}</p>;
  return <MemberConsole />;
}
