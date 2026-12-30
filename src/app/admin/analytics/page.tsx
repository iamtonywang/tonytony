import Link from "next/link";
import { redirect } from "next/navigation";
import { getLanguage } from "@/lib/languageServer";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAdminSession } from "../_server/getAdminSession";
import styles from "../store.module.css";
import css from "./analytics.module.css";

type Channel = { channel:string; views:number; signups:number; orders:number; paid:number;
  gross:string; refunded:string; net:string };
type Split = { kind:string; label:string; views:number };
type Report = { start:string; end:string; signups:number; channels:Channel[]; splits:Split[] };
const labels: Record<string,[string,string]> = {
  direct:["직접·출처 없음","Direct / unknown"], internal:["사이트 내부","Internal"], other:["기타","Other"],
  unattributed:["미분류","Unattributed"], ZZ:["국가 미상","Unknown country"], mobile:["휴대전화","Mobile"],
  tablet:["태블릿","Tablet"], desktop:["컴퓨터","Desktop"], organic:["검색","Search"],
  paid:["유료","Paid"], social:["소셜","Social"], referral:["추천 링크","Referral"], email:["이메일","Email"],
  none:["미지정","Unspecified"], google:["구글","Google"], naver:["네이버","Naver"], daum:["다음","Daum"],
  instagram:["인스타그램","Instagram"], facebook:["페이스북","Facebook"], youtube:["유튜브","YouTube"],
  kakao:["카카오","Kakao"], tiktok:["틱톡","TikTok"], x:["X","X"], bing:["빙","Bing"],
};

export default async function Page({ searchParams }: { searchParams:Promise<{days?:string}> }) {
  const [session, language, query] = await Promise.all([getAdminSession(), getLanguage(), searchParams]);
  if (!session.isAdmin) redirect("/");
  const ko = language === "ko";
  const days = [1,7,30,90].find(n => String(n) === query.days) ?? 7;
  let report: Report | null = null;
  try {
    const { data, error } = await getSupabaseAdminClient().rpc("analytics_report_v1",
      { p_actor:String(session.userId), p_days:days }).abortSignal(AbortSignal.timeout(6000));
    if (!error && Array.isArray(data?.channels) && Array.isArray(data?.splits)) report = data;
  } catch { /* Do not fall back to direct member or payment reads. */ }
  if (!report) return <p role="alert">{ko ? "분석 조회 권한과 연결을 확인하세요." : "Check analytics permission and connectivity."}</p>;
  const { channels, splits } = report;
  const count = (field:"views"|"orders"|"paid") => channels.reduce((n,c) => n+c[field],0);
  const productViews = splits.filter(s => s.kind === "product").reduce((n,s) => n+s.views,0);
  const steps = [
    [ko?"화면 조회":"Page views",count("views")], [ko?"상품 상세 조회":"Product views",productViews],
    [ko?"신규 가입":"Sign-ups",report.signups], [ko?"접수 주문":"Orders",count("orders")],
    [ko?"승인 결제":"Payments",count("paid")],
  ] as const;
  const num = (n:number|string) => Number(n).toLocaleString(ko?"ko-KR":"en-US");
  const name = (key:string) => labels[key]?.[ko?0:1] ?? key;
  const headings = ko ? ["채널","조회","연결 가입","주문","승인 건수","승인액","환불액","순매출"] :
    ["Channel","Views","Attributed sign-ups","Orders","Payments","Gross","Refunded","Net"];
  const empty = ko ? "표시할 내역이 없습니다." : "No data for this period.";
  return <main className={css.analytics}>
    <h1>{ko ? "유입 및 판매 분석" : "Traffic and sales"}</h1>
    <nav aria-label={ko?"조회 기간":"Reporting period"}>
      {[1,7,30,90].map(n => <Link key={n} prefetch={false} href={"/admin/analytics?days="+n}
        aria-current={days===n?"page":undefined}>{n===1?(ko?"오늘":"Today"):(ko?"최근 "+n+"일":"Last "+n+" days")}</Link>)}
    </nav>
    <p>{report.start} – {report.end} (KST)</p>
    <div className={styles.grid}>{steps.map(([label,value]) =>
      <div key={label} className={styles.card}>{label}<strong>{num(value)}</strong></div>)}</div>
    <p>{ko ? "각 단계는 해당 기간의 발생 건수입니다. 조회는 반복 열람을 포함하며 고유 방문자 수와 다릅니다. 기존 회원도 주문할 수 있습니다." :
      "Each stage counts events in the period. Page views include repeat views. Returning members can also place orders."}</p>
    <h2>{ko?"채널별 매출 (원)":"Sales by channel (KRW)"}</h2>
    {channels.length ? <div className={css.scroll} tabIndex={0}>
      <table><thead><tr>{headings.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{channels.map(c => <tr key={c.channel}><th scope="row">{name(c.channel)}</th>
          {[c.views,c.signups,c.orders,c.paid,c.gross,c.refunded,c.net].map((v,i)=><td key={i}>{num(v)}</td>)}</tr>)}</tbody>
      </table>
    </div> : <p>{empty}</p>}
    <p>{ko ? "직접 주문의 승인일과 환불 완료일 기준입니다. 순매출은 승인액에서 환불액을 뺀 금액으로, 수수료 차감 전입니다. 가입 경로는 선택 동의한 건만 집계하며 연결되지 않은 거래는 미분류로 표시합니다." :
      "Direct sales use approval and completed refund dates. Net is gross less refunds before fees. Attributed sign-ups require opt-in. Unlinked sales appear as unattributed."}</p>
    <div className={styles.grid}>{[["product",ko?"상품":"Product"],["country",ko?"국가 코드":"Country code"],
      ["device",ko?"기기":"Device"],["medium",ko?"유입 유형":"Medium"]].map(([kind,title]) => {
        const rows = splits.filter(s => s.kind === kind);
        return <section key={kind}><h2>{title} · {ko?"조회수":"Views"}</h2>
          {!rows.length ? <p>{empty}</p> : <dl>{rows.map(row => <div key={row.label}>
            <dt>{name(row.label)}</dt><dd>{num(row.views)}</dd></div>)}</dl>}
        </section>;
      })}</div>
    <small>{ko?"유입 경로는 허용한 캠페인 태그와 이전 사이트를 기준으로 추정합니다. 기기·국가 정보, 쿠키 제한, 자동 방문과 집계 지연에 따라 오차가 있을 수 있습니다." :
      "Channels are estimated from recognised campaign tags and referring sites. Device and country signals, automated traffic, cookie restrictions and reporting delays can affect counts."}</small>
  </main>;
}
