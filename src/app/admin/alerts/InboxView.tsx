"use client";
import Link from "next/link";
import {useCallback,useEffect,useRef,useState} from "react";
import {useLanguage} from "@/lib/language";
import {events,type Inbox,type Delivery} from "@/lib/alerts";
import {action,changed} from "./client";
import css from "./inbox.module.css";

const status:Record<Delivery,[string,string]>={
  off:["Off","발송 안 함"],pending:["Queued","대기"],sending:["Sending","발송 중"],
  sent:["Accepted","전송 접수"],failed:["Failed","실패"]
};
const deviceKey="tonywang:push-device";
function remember(id:string){try{localStorage.setItem(deviceKey,id);}catch{/* optional device label */}}
async function subscribe(key:string) {
  if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window))
    throw new Error("not-supported");
  if(await Notification.requestPermission()!=="granted") throw new Error("permission");
  await navigator.serviceWorker.register("/owner-push.js",{scope:"/admin/"});
  const reg=await navigator.serviceWorker.ready;
  const bytes=Uint8Array.from(atob(key.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
  let existing=await reg.pushManager.getSubscription();
  if(existing){
    const old=new Uint8Array(existing.options.applicationServerKey ?? new ArrayBuffer(0));
    if(old.length!==bytes.length || !old.every((v,i)=>v===bytes[i])){
      await existing.unsubscribe();
      existing=null;
    }
  }
  const subscription=existing || await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
  try{
    const saved=await action<{id:string}>("subscribe",{subscription:subscription.toJSON()});
    remember(saved.id);return saved.id;
  } catch(error){
    if(!existing) await subscription.unsubscribe().catch(()=>false);
    throw error;
  }
}

export default function InboxView(){
  const ko=useLanguage()==="ko";
  const lang=ko?1:0;
  const [box,setBox]=useState<Inbox|null>(null);
  const [device,setDevice]=useState("");
  const [notice,setNotice]=useState("");
  const [offline,setOffline]=useState(false);
  const [busy,setBusy]=useState(false);
  const [pages,setPages]=useState<string[]>([]);
  const guard=useRef(false);
  const sequence=useRef(0);
  const invalidate=useCallback(()=>{sequence.current++;},[]);
  const cursor=pages.at(-1);
  const refresh=useCallback(async()=>{
    const serial=++sequence.current;
    try{
      const data=await action<Inbox>("list",{before:cursor});
      if(serial!==sequence.current)return;
      setOffline(false);setBox(data);
      window.dispatchEvent(new CustomEvent(changed,{detail:data.unread}));
      try{setDevice(localStorage.getItem(deviceKey) || "");}catch{/* optional */}
    }catch{if(serial===sequence.current){setBox(null);setOffline(true);}}
  },[cursor]);
  useEffect(()=>{
    const reload=()=>{if(!guard.current&&!document.hidden)void refresh();};
    const first=setTimeout(reload,0);
    const timer=setInterval(reload,30000);
    document.addEventListener("visibilitychange",reload);
    return ()=>{invalidate();clearTimeout(first);clearInterval(timer);document.removeEventListener("visibilitychange",reload);};
  },[refresh,invalidate]);
  async function run(fn:()=>Promise<unknown>){
    if(guard.current)return;
    guard.current=true;sequence.current++;setBusy(true);setNotice("");
    try{
      await fn();setNotice(ko?"반영했습니다.":"Saved.");
    }catch(e){
      const reason=e instanceof Error?e.message:"";
      setNotice(reason==="permission"||reason==="not-supported"?
        (ko?"알림 권한과 브라우저 지원 여부를 확인하세요.":"Check notification permission and browser support."):
        (ko?"처리하지 못했습니다. 다시 시도해 주세요.":"Unable to save. Please try again."));
    }finally{await refresh();guard.current=false;setBusy(false);}
  }
  const update=(name:string,args:object)=>void run(()=>action(name,args));
  const time=(iso:string)=>new Date(iso).toLocaleString(ko?"ko-KR":"en-GB",{timeZone:"Asia/Seoul"});
  return <section>
    <div className={css.bar}><h1>{ko?"알림센터":"Alerts"}</h1>
      <button disabled={busy} onClick={()=>void refresh()}>{ko?"새로고침":"Refresh"}</button></div>
    {offline&&<p role="alert">{ko?"최신 알림을 불러오지 못했습니다.":"Cannot load the latest alerts."}</p>}
    {notice&&<p role="status">{notice}</p>}
    {!box?!offline&&<p role="status">{ko?"불러오는 중…":"Loading…"}</p>:<>
      <p>{ko?"읽지 않음":"Unread"} {box.unread} · {ko?"발송 대기":"Queued"} {box.pending} · {ko?"발송 실패":"Failed"} {box.failed}</p>
      <p className={css.meta}>{ko?"최근 30일 · 한국 시간 · 30초마다 갱신":"Last 30 days · KST · Updates every 30 seconds"}</p>
      <details className={css.panel}>
        <summary>{ko?"알림 설정 및 기기 관리":"Notification settings and devices"}</summary>
        <p>{ko?"잠금 화면에 알림 종류가 표시됩니다. 개인 기기만 등록하세요. iPhone은 Safari에서 이 페이지를 홈 화면에 추가하고 홈 화면에서 열어 로그인하세요.":"Alerts show event types on the lock screen. Use only personal devices. On iPhone add this page to the Home Screen from Safari, open it there and sign in."}</p>
        <div className={css.actions}>
          <button disabled={busy||!box.key} onClick={()=>void run(()=>subscribe(box.key!))}>{ko?"이 기기 알림 등록":"Enable this device"}</button>
          <button disabled={busy||!box.devices.length||(!box.key&&!box.settings.push)}
            onClick={()=>update("settings",{...box.settings,push:!box.settings.push})}>
            {box.settings.push?(ko?"전체 푸시 끄기":"Pause all push"):(ko?"전체 푸시 켜기":"Resume all push")}</button>
        </div>
        {!box.key&&<p>{ko?"푸시 설정 대기":"Push setup pending"}</p>}
        {box.devices.map(d=><div key={d.id} className={css.actions}>
          <span>{device===d.id?(ko?"현재 기기":"This device"):(ko?"기기":"Device")} #{d.id} · {time(d.time)}</span>
          <button disabled={busy} onClick={()=>void run(async()=>{
            await action("unsubscribe",{id:d.id});
            if(device===d.id){
              remember("");setDevice("");
              const registration=await navigator.serviceWorker?.getRegistration("/admin/");
              const sub=await registration?.pushManager.getSubscription();
              await sub?.unsubscribe();
            }
          })}>{ko?"등록 해제":"Remove device"}</button>
        </div>)}
        <p>{ko?"관리자 수신 이메일":"Admin email"} · {box.emailReady?(box.settings.email?(ko?"발송 켜짐":"Enabled"):(ko?"발송 꺼짐":"Disabled")):(ko?"발신 인증 대기":"Sender setup pending")}</p>
        <button disabled={busy||(!box.emailReady&&!box.settings.email)}
          onClick={()=>update("settings",{...box.settings,email:!box.settings.email})}>
          {box.settings.email?(ko?"이메일 끄기":"Disable email"):(ko?"이메일 켜기":"Enable email")}</button>
      </details>
      <div className={css.actions}>
        <button disabled={busy||!box.unread} onClick={()=>update("read",{all:true})}>{ko?"모두 읽음":"Mark all read"}</button>
        {cursor&&<button disabled={busy} onClick={()=>setPages([])}>{ko?"최신 알림":"Newest"}</button>}
      </div>
      {!box.items.length&&<p className={css.panel}>{ko?"표시할 알림이 없습니다.":"No alerts to display."}</p>}
      {box.items.map(item=>{
        const [en,kr,route]=events[item.kind];
        return <article className={css.item} key={item.id} data-new={!item.read}>
          <div className={css.bar}><h2>{ko?kr:en} · #{item.ref}</h2><time dateTime={item.time}>{time(item.time)}</time></div>
          <p className={css.meta}>{ko?"푸시":"Push"} · {status[item.push][lang]}　{ko?"이메일":"Email"} · {status[item.email][lang]}</p>
          <div className={css.actions}>
            <Link href={"/admin/"+route} prefetch={false}>{ko?"관리 화면 열기":"Open records"}</Link>
            {!item.read&&<button disabled={busy} onClick={()=>update("read",{id:item.id})}>{ko?"읽음 처리":"Mark read"}</button>}
            {(item.push==="failed"||item.email==="failed")&&<button disabled={busy} onClick={()=>update("retry",{id:item.id})}>{ko?"다시 발송":"Retry delivery"}</button>}
          </div>
        </article>;
      })}
      <div className={css.actions}>
        {cursor&&<button disabled={busy} onClick={()=>setPages(pages.slice(0,-1))}>{ko?"이전":"Previous"}</button>}
        {box.more&&<button disabled={busy} onClick={()=>setPages([...pages,box.items.at(-1)!.id])}>{ko?"다음":"Next"}</button>}
      </div>
    </>}
  </section>;
}
