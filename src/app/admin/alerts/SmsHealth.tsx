import type {Inbox} from "@/lib/alerts";

export default function SmsHealth({info,ko}:{info:Inbox["smsOverview"];ko:boolean}){
 if(!info)return <p role="alert">{ko?"문자 사용량 조회 불가":"SMS usage unavailable"}</p>;
 const {balance,healthy,relay,crm,extra,general,total,failed,expanded}=info;
 const cap=expanded?50:10, shared=expanded?45:8;
 const warnings=[
   !healthy && (ko?"인증 서버 또는 잔액 확인 필요":"Check the verification server and balance"),
   balance!==null && balance<1000 && (ko?"문자 잔액 부족 · 150원 미만이면 인증 중단":"Low balance · verification stops below KRW 150"),
   (total>=cap*.8 || general>=shared*.8) && (ko?"인증 한도 80% 이상 사용":"Verification usage at or above 80%"),
   (crm>=40 || extra>=40) && (ko?"주문 문자 한도 확인 필요":"Check order SMS limits"),
   failed>0 && (ko?"최근 1시간 미확인 발송 "+failed+"건":"Unconfirmed requests in the last hour: "+failed)
 ].filter(Boolean);
 return <section>
   <strong>{ko?"문자 현황":"SMS usage"}</strong>
   {warnings.length>0 && <p role="alert">{warnings.join(" · ")}</p>}
   <p>{ko?"최근 잔액":"Last balance"} {balance===null?"—":balance.toLocaleString()+" KRW"} · {info.checked?new Date(info.checked).toLocaleString(ko?"ko-KR":"en-GB",{timeZone:"Asia/Seoul"})+" KST":"—"}</p>
   <p>{ko?"24시간 인증 요청":"Verification requests, 24h"} {total}/{cap} · {ko?"가입·복구":"Sign-up and recovery"} {general}/{shared}</p>
   <p>{ko?"이번 달 주문 문자 (시험 포함)":"Order SMS this month incl. tests"} {crm}/48 · {ko?"추가 중계 (24시간)":"Overflow (24h)"} {relay?extra+"/50":ko?"준비 안 됨":"Unavailable"}</p>
 </section>;
}
