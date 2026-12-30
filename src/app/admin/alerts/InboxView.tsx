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
      setNotice(reason==="rate-limit"?(ko?"같은 채널은 5분 후 다시 시험하세요.":"Wait five minutes between tests on the same channel."):reason==="permission"||reason==="not-supported"?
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
            onClick={()=>update("settings",{push:!box.settings.push})}>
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
          onClick={()=>update("settings",{email:!box.settings.email})}>
          {box.settings.email?(ko?"이메일 끄기":"Disable email"):(ko?"이메일 켜기":"Enable email")}</button>
        <p>SMS · {box.smsReady?(box.settings.sms?(ko?"켜짐":"Enabled"):(ko?"꺼짐":"Disabled")):(ko?"발신번호 및 서비스 인증 대기":"Sender and service setup pending")}</p>
        <p>{ko?"문자는 주문 접수 시에만 발송합니다. 시험 문자도 비용이 발생할 수 있습니다. 중복 과금을 막기 위해 문자는 다시 보내지 않습니다.":"SMS is for new orders only. Charges may apply, including tests. SMS is not retried."}</p>
        <button disabled={busy||(!box.smsReady&&!box.settings.sms)}
          onClick={()=>update("settings",{sms:!box.settings.sms})}>
          {box.settings.sms?(ko?"문자 끄기":"Disable SMS"):(ko?"문자 켜기":"Enable SMS")}</button>
        <p>{ko?"채널별 5분에 한 번 시험할 수 있습니다. 전송 접수 후 실제 수신 여부는 기기와 메일함에서 확인하세요.":"Test each channel once per five minutes. Check your phone or inbox after provider acceptance."}</p>
        <div className={css.actions}>
          {(["push","email","sms"] as const).map(channel=>
            <button key={channel} disabled={busy||!box.settings[channel]||
              !(channel==="push"?box.key&&box.devices.length:channel==="sms"?box.smsReady:box.emailReady)}
              onClick={()=>update("test",{channel})}>
              {({push:["Test push","푸시 시험"],email:["Test email","이메일 시험"],sms:["Test SMS","문자 시험"]})[channel][lang]}
            </button>)}
        </div>
      </details>
      <div className={css.actions}>
        <button disabled={busy||!box.unread} onClick={()=>update("read",{all:true})}>{ko?"모두 읽음":"Mark all read"}</button>
        {cursor&&<button disabled={busy} onClick={()=>setPages([])}>{ko?"최신 알림":"Newest"}</button>}
      </div>
      {!box.items.length&&<p className={css.panel}>{ko?"표시할 알림이 없습니다.":"No alerts to display."}</p>}
      {box.items.map(item=>{
        const [en,kr,route]=events[item.kind];
        return <article className={css.item} key={item.id} data-new={!item.read}>
          <div className={css.bar}><h2>{ko?kr:en}{item.kind!=="test" && " · #"+item.ref}</h2><time dateTime={item.time}>{time(item.time)}</time></div>
          <p className={css.meta}>{ko?"푸시":"Push"} · {status[item.push][lang]}　{ko?"이메일":"Email"} · {status[item.email][lang]}　SMS · {status[item.sms??"off"][lang]}</p>
          <div className={css.actions}>
            {item.kind!=="test" && <Link href={"/admin/"+route} prefetch={false}>{ko?"관리 화면 열기":"Open records"}</Link>}
            {!item.read&&<button disabled={busy} onClick={()=>update("read",{id:item.id})}>{ko?"읽음 처리":"Mark read"}</button>}
            {item.kind!=="test"&&(item.push==="failed"||item.email==="failed")&&<button disabled={busy} onClick={()=>update("retry",{id:item.id})}>{ko?"푸시·이메일 재시도":"Retry push / email"}</button>}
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
