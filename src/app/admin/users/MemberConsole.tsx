"use client";
import {useEffect,useRef,useState} from "react";
import {useLanguage} from "@/lib/language";
import styles from "../records.module.css";

type Row={id:string;login:string;last4:string|null;status:string;verified:string|null;joined:string};
type Info=Row & {revision:string;protected:boolean;last:string;orders:number;paid:string;cancelled:number;refunds:number;reviews:number;inquiries:number;
recent:{order_number:string;order_status:string;payment_status:string;ordered_at:string}[];
history:{operation:string;reason:string;at_time:string}[]};
const labels:Record<string,string[]>={active:["Active","활성"],blocked:["Blocked","정지"],block:["Suspend","이용 정지"],restore:["Reactivate","정지 해제"],logout:["Sign out of store on all devices","전체 기기 쇼핑몰 로그아웃"],withdraw:["Close account and erase profile","강제 탈퇴 및 개인정보 삭제"],phone:["Reveal phone","연락처 확인"],request:["Member request","회원 요청"],security:["Security","보안"],policy:["Policy violation","약관 위반"],abuse:["Abuse","부정 이용"],pending:["Pending","대기"],success:["Paid","결제 완료"],cancelled:["Cancelled","취소"],completed:["Completed","완료"],refunded:["Refunded","환불"],failed:["Failed","실패"],shipped:["Shipped","배송 중"],paid:["Paid","결제 완료"],preparing:["Preparing","준비 중"]};
export default function MemberConsole(){
 const ko=useLanguage()==="ko";
 const label=(s:string)=>labels[s]?.[ko?1:0]??s;
 const date=(s:string|null)=>s?new Date(s).toLocaleString(ko?"ko-KR":"en-GB",{timeZone:"Asia/Seoul"}):"—";
 const [rows,setRows]=useState<Row[]>([]),[query,setQuery]=useState(""),[page,setPage]=useState(0);
 const [info,setInfo]=useState<Info|null>(null),[phone,setPhone]=useState(""),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState(""),[op,setOp]=useState("");
 const guard=useRef(false);
 useEffect(()=>{
   if(!phone)return;
   const clear=()=>setPhone("");
   const timer=setTimeout(clear,15000);
   document.addEventListener("visibilitychange",clear);
   return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",clear);};
 },[phone]);
 async function run(action:string,id="",fields:object={}){
   if(guard.current)return;
   guard.current=true;setBusy(true);setMessage("");setPhone("");setOp("");
   const post=async(body:object)=>{
     const res=await fetch("/api/admin/members",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(15000)});
     const data=await res.json();
     if(!res.ok)throw Error(data.pending?"pending":"denied");
     return data;
   };
   try{
     if(action==="search"||action==="detail")setInfo(null);
     const data=await post({action,id,revision:info?.revision,...fields});
     if(action==="search")setRows(data.items);
     else if(action==="detail")setInfo({...data,id});
     else if(action==="phone")setPhone(data.phone||"—");
     else{
       setInfo(null);setRows([]);
       setMessage(data.queued?(ko?"탈퇴 처리됨 · 인증정보 정리 재시도 대기":"Closed. Authentication cleanup queued."):(ko?"처리했습니다.":"Updated."));
       setRows((await post({action:"search",page,query})).items);
     }
   }catch(e){
     setInfo(null);setRows([]);
     setMessage(e instanceof Error&&e.message==="pending"?(ko?"진행 중인 거래를 먼저 완료하세요.":"Resolve pending transactions first."):(ko?"처리 결과를 확인할 수 없습니다. 다시 조회하세요.":"Unable to confirm. Refresh before retrying."));
   }finally{setBusy(false);guard.current=false;}
 }
 useEffect(()=>{const t=setTimeout(()=>void run("search"),0);return ()=>clearTimeout(t);
 // First load uses an empty query. Later searches require an explicit action.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 function search(q:string,n:number){setPage(n);setQuery(q);void run("search","",{query:q,page:n});}
 return <main className={styles.main}>
 <h1>{ko?"회원 관리":"Members"}</h1>
 <form className={styles.bar} onSubmit={e=>{e.preventDefault();search(String(new FormData(e.currentTarget).get("query")||""),0);}}>
 <label>{ko?"아이디 또는 전화번호 4자리 이상":"Login ID or 4+ phone digits"} <input name="query" maxLength={80} autoComplete="off"/></label>
 <button disabled={busy}>{ko?"검색":"Search"}</button></form>
 <p role="status">{busy?(ko?"조회 중…":"Working…"):message||(!rows.length?(ko?"회원이 없습니다.":"No members."):"")}</p>
 {rows.slice(0,20).map(r=><article key={r.id}>
 <div className={styles.bar}><strong>#{r.id} · {r.login} · {label(r.status)}</strong>
 <button disabled={busy} onClick={()=>info?.id===r.id?(setInfo(null),setOp(""),setPhone("")):void run("detail",r.id)}>{info?.id===r.id?(ko?"닫기":"Close"):(ko?"상세 보기":"Details")}</button></div>
 <p>{ko?"가입":"Joined"} {date(r.joined)} · {info?.id===r.id&&phone?phone:"•••• "+(r.last4||"—")} · {r.verified?(ko?"인증 완료 ":"Verified ")+date(r.verified):(ko?"미인증":"Unverified")}</p>
 {info?.id===r.id&&<div className={styles.detail}>
 <p>{ko?"최근 로그인":"Last login"} {date(info.last)}</p>
 <p>{ko?"주문":"Orders"} {info.orders} · {ko?"결제 성공 합계":"Successful payments"} ₩{Number(info.paid).toLocaleString()} · {ko?"취소":"Cancellations"} {info.cancelled} · {ko?"환불 요청":"Refund requests"} {info.refunds}</p>
 <p>{ko?"문의":"Inquiries"} {info.inquiries} · {ko?"후기":"Reviews"} {info.reviews}</p>
 {info.recent.map(o=><p key={o.order_number}>{o.order_number} · {date(o.ordered_at)} · {label(o.order_status)} · {label(o.payment_status)}</p>)}
 <div className={styles.bar}><button disabled={busy} onClick={()=>void run("phone",r.id)}>{label("phone")} · 15s</button>
 {info.protected?<span>{ko?"관리자 보호":"Protected administrator"}</span>:(info.status==="blocked"?["restore","withdraw"]:["logout","block","withdraw"]).map(a=><button disabled={busy} key={a} onClick={()=>setOp(a)}>{label(a)}</button>)}</div>
 {op&&<form key={op} onSubmit={e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));if(f.login===info.login)void run(op,r.id,f);}}>
 <p>{label(op)} · {info.login}</p>
 {op==="withdraw"&&<p>{ko?"회원 프로필을 삭제하며 복구할 수 없습니다. 보존 대상 거래는 유지됩니다.":"Profile deletion is irreversible. Retained transactions remain."}</p>}
 <div className={styles.bar}><select name="reason" required defaultValue=""><option value="">{ko?"사유 선택":"Choose reason"}</option>{["request","security","policy","abuse"].map(a=><option key={a} value={a}>{label(a)}</option>)}</select>
 <label>{ko?"확인할 아이디를 입력하세요":"Type login ID to confirm"} <input name="login" autoComplete="off" required onInput={e=>e.currentTarget.setCustomValidity(e.currentTarget.value===info.login?"":ko?"아이디 불일치":"ID mismatch")}/></label>
 <button disabled={busy}>{ko?"확정":"Confirm"}</button><button type="button" onClick={()=>setOp("")}>{ko?"취소":"Cancel"}</button></div></form>}
 {info.history.map((x,i)=><p key={i}>{date(x.at_time)} · {label(x.operation)} · {label(x.reason)}</p>)}
 </div>}</article>)}
 <div className={styles.bar}><button disabled={busy||!page} onClick={()=>search(query,page-1)}>{ko?"이전":"Previous"}</button>{page+1}<button disabled={busy||rows.length<=20} onClick={()=>search(query,page+1)}>{ko?"다음":"Next"}</button></div>
 </main>;
}
