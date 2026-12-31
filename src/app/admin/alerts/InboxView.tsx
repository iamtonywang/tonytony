"use client";
import SmsHealth from "./SmsHealth";
import Link from "next/link";
import {useCallback,useEffect,useRef,useState} from "react";
import {useLanguage} from "@/lib/language";
import {events,type Inbox,type Delivery} from "@/lib/alerts";
import {action,bounded,cancelPending,changed,diagnose,inspectDevice,matchesRegistration,preparePush,pushPermission,saveDevice,updateOwnerWorker} from "./client";
import css from "./inbox.module.css";

const status:Record<Delivery,[string,string]>={
  off:["Off","발송 안 함"],pending:["Queued","대기"],sending:["Sending","발송 중"],
  sent:["Accepted","전송 접수"],failed:["Failed","실패"]
};
const deviceKey="tonywang:push-device";
function remember(id:string){try{localStorage.setItem(deviceKey,id);}catch{/* optional device label */}}
const pushMessages = {
  preparing:["Preparing this browser…","브라우저 알림을 준비하는 중입니다."],
  ready:["Device not confirmed. Tap Enable this device even if browser permission is already allowed.","기기 등록 미확인입니다. 브라우저 권한이 이미 허용돼 있어도 이 기기 알림 등록을 누르세요."],
  install:["On iPhone or iPad, open in Safari, tap Share → Add to Home Screen, then sign in from the Home Screen icon.","iPhone·iPad는 Safari에서 공유 → 홈 화면에 추가를 누르고 홈 화면 아이콘으로 열어 로그인하세요."],
  unsupported:["Use a browser with Web Push support over HTTPS.","HTTPS에서 웹 푸시를 지원하는 브라우저를 사용하세요."],
  worker:["Could not start the notification service. Check the connection and retry.","알림 서비스를 시작하지 못했습니다. 연결을 확인하고 다시 준비하세요."],
  worker_timeout:["The notification service timed out. Check your network and retry setup.","알림 서비스 준비 시간이 지났습니다. 연결을 확인하고 다시 준비하세요."],
  registering:["Allow notifications if prompted. Waiting for device registration…","권한 요청이 나타나면 허용하세요. 기기를 등록하는 중입니다."],
  blocked:["Allow notifications in the device or browser settings, then retry.","기기 또는 브라우저 설정에서 알림을 허용한 뒤 다시 시도하세요."],
  permission:["Permission was not granted. Tap Enable this device to try again.","아직 허용되지 않았습니다. 이 기기 알림 등록을 다시 누르세요."],
  subscription:["The browser could not read or create a subscription. Check your network and retry.","브라우저 구독 확인 또는 생성에 실패했습니다. 네트워크를 확인하고 다시 시도하세요."],
  subscription_timeout:["Subscription timed out. Try registering this device again.","구독 응답 시간이 지났습니다. 기기 등록을 다시 시도하세요."],
  key_change:["The subscription needs to be reset. Reset it, then tap Enable this device again.","기존 구독을 초기화한 뒤 이 기기 알림 등록을 다시 누르세요."],
  reset:["Reset failed. Check your connection and try resetting again.","구독 초기화에 실패했습니다. 연결을 확인하고 다시 초기화하세요."],
  save:["Browser subscribed. Store registration could not be confirmed. Retry to verify.","브라우저 구독은 완료됐지만 쇼핑몰 저장을 확인하지 못했습니다. 다시 등록해 확인하세요."],
  invalid:["The store rejected this subscription. Check device limits and browser support.","쇼핑몰이 구독을 거절했습니다. 등록 기기 수와 브라우저 지원 여부를 확인하세요."],
  session:["Check your owner login before registering again.","운영자 로그인 상태를 확인한 뒤 다시 등록하세요."],
  verify:["Could not verify the store device list. Refresh to check registration.","쇼핑몰 기기 목록을 확인하지 못했습니다. 새로고침 후 등록 여부를 확인하세요."],
  missing:["The device is missing from the store list. Register again if you want alerts.","쇼핑몰 목록에서 이 기기를 찾지 못했습니다. 알림을 받으려면 다시 등록하세요."],
  saved:["Device confirmed in the store list. Use Test push below to check delivery.","쇼핑몰 기기 목록에서 등록을 확인했습니다. 아래 푸시 시험으로 수신 여부를 확인하세요."],
} as const;
type PushMessage=keyof typeof pushMessages;

function DeviceSetup({publicKey,busy,run,onSave,saved,empty}:{
  publicKey:string; busy:boolean; run:(fn:()=>Promise<unknown>)=>Promise<void>; onSave:(id:string,recovered?:boolean)=>void; saved:boolean;empty:boolean;
}){
  const ko=useLanguage()==="ko";
  const [registration,setRegistration]=useState<ServiceWorkerRegistration|null>(null);
  const [message,setMessage]=useState<PushMessage>("preparing");
  const [permission,setPermission]=useState<NotificationPermission|null>(null);
  const [attempt,setAttempt]=useState(0);
  const [subscribed,setSubscribed]=useState(false);
  const fresh=useRef(false);
  useEffect(()=>{
    let active=true;
    const check=()=>{
      if(!active)return;
      const value=pushPermission();
      setPermission(value);
      setMessage(current=>current==="blocked"&&value!=="denied"?"ready":current);
    };
    const start=window.setTimeout(()=>{
      check();
      preparePush().then(async reg=>{
        if(!active)return;
        try{
          const state=await inspectDevice(reg,publicKey,()=>active);
          if(!active)return;
          fresh.current=state.fresh;
          setSubscribed(!!state.id);
          if(state.id){onSave(state.id,true);setMessage("saved");}
          else setMessage(pushPermission()==="denied"?"blocked":"ready");
        }catch(error){
          if(active)setMessage(diagnose(error,"verify"));
        }
        if(active)setRegistration(reg);
      }).catch(e=>{
        if(active)setMessage(diagnose(e,e?.message==="timeout"?"worker_timeout":"worker"));
      });
    },0);
    window.addEventListener("focus",check);
    document.addEventListener("visibilitychange",check);
    return ()=>{active=false;window.clearTimeout(start);window.removeEventListener("focus",check);document.removeEventListener("visibilitychange",check);};
  },[attempt,publicKey,onSave]);
  const needsReset=message==="key_change"||message==="reset";
  function register(){
    if(!registration)return;
    void run(async()=>{
      if(needsReset){
        cancelPending();
        try{
          const sub=await bounded(registration.pushManager.getSubscription(),8000);
          if(sub&&!await bounded(sub.unsubscribe(),8000))throw new Error("reset");
          setSubscribed(false);
          setMessage("ready");
        }catch{setMessage(diagnose(null,"reset"));}
        return;
      }
      setMessage("registering");
      try{
        const first=empty&&fresh.current;
        fresh.current=false;
        const id=await saveDevice(registration,publicKey,first);
        setSubscribed(true);
        onSave(id);
        setMessage("saved");
      }catch(error){
        setMessage(diagnose(error,"save"));
        throw error;
      }finally{setPermission(pushPermission());}
    });
  }
  const labels={granted:ko?"허용":"Allowed",default:ko?"미결정":"Not granted",denied:ko?"차단":"Blocked"};
  const confirmed=saved&&subscribed&&permission==="granted";
  const display=message==="ready"||message==="saved"
    ? permission==="denied"?"blocked":confirmed?"saved":"ready"
    :message;
  return <>
    <p>{ko?"등록하면 전체 푸시가 켜지고 잠금 화면에 알림 종류가 표시됩니다. 개인 기기만 등록하세요.":"Registration enables push for all devices. Event types appear on the lock screen. Register only personal devices."}</p>
    <div className={css.actions}>
      {message==="worker"||message==="worker_timeout"?
        <button disabled={busy} onClick={()=>{setMessage("preparing");setAttempt(x=>x+1);}}>{ko?"다시 준비":"Retry setup"}</button>:
        <button type="button" disabled={busy||!registration} onClick={register}>
          {needsReset?(ko?"기존 구독 초기화":"Reset subscription"):(ko?"이 기기 알림 등록":"Enable this device")}
        </button>}
      {permission&&<span>{ko?"알림 권한":"Permission"} · {labels[permission]}</span>}
    </div>
    <p role="status">{pushMessages[display][ko?1:0]}</p>
  </>;
}

export default function InboxView(){
  const ko=useLanguage()==="ko";
  const lang=ko?1:0;
  const [box,setBox]=useState<Inbox|null>(null);
  const [device,setDevice]=useState("");
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [notice,setNotice]=useState("");
  const [offline,setOffline]=useState(false);
  const [busy,setBusy]=useState(false);
  const [pages,setPages]=useState<string[]>([]);
  const guard=useRef(false);
  const lastUpdate=useRef(0);
  const sequence=useRef(0);
  const invalidate=useCallback(()=>{sequence.current++;},[]);
  const cursor=pages.at(-1);
  const registered=!!device&&!!box?.key&&!!box.devices.some(d=>d.id===device);
  useEffect(()=>{
    if(!registered)return;
    const check=()=>{
      if(document.hidden||Date.now()-lastUpdate.current<300000)return;
      lastUpdate.current=Date.now();
      void updateOwnerWorker().catch(()=>{lastUpdate.current=0;});
    };
    check();
    document.addEventListener("visibilitychange",check);
    return ()=>document.removeEventListener("visibilitychange",check);
  },[registered]);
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
  const onSave=useCallback((id:string,recovered=false)=>{
    remember(id);setDevice(id);
    if(recovered)void refresh();
  },[refresh]);
  useEffect(()=>{
    const reload=()=>{if(!guard.current&&!document.hidden)void refresh();};
    const first=setTimeout(reload,0);
    const timer=setInterval(reload,30000);
    document.addEventListener("visibilitychange",reload);
    return ()=>{invalidate();clearTimeout(first);clearInterval(timer);document.removeEventListener("visibilitychange",reload);};
  },[refresh,invalidate]);
  async function run(fn:()=>Promise<unknown>,inline=false){
    if(guard.current)return;
    guard.current=true;sequence.current++;setBusy(true);setNotice("");
    try{
      await fn();if(!inline)setNotice(ko?"반영했습니다.":"Saved.");
    }catch(e){
      const reason=e instanceof Error?e.message:"";
      if(!inline)setNotice(reason==="rate-limit"?(ko?"같은 채널은 5분 후 다시 시험하세요.":"Wait five minutes between tests on the same channel."):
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
      <SmsHealth info={box.smsOverview} ko={ko}/>
      <details className={css.panel} onToggle={event=>setSettingsOpen(event.currentTarget.open)}>
        <summary><span>{ko?"알림 설정 및 기기 관리":"Notification settings and devices"}</span> · {ko?`등록 기기 ${box.devices.length}대`:`Registered devices: ${box.devices.length}`}
          {!settingsOpen&&box.key&&!box.devices.length&&<span className={css.meta}><br/>{ko?"여기를 눌러 이 기기를 등록하세요. 알림 허용만으로는 등록되지 않습니다.":"Tap here to register. Browser permission alone does not register a device."}</span>}
        </summary>
        {settingsOpen&&box.key&&<DeviceSetup key={box.key} publicKey={box.key} busy={busy} saved={box.devices.some(d=>d.id===device)}
          run={fn=>run(fn,true)} onSave={onSave} empty={box.devices.length===0}/>}
        {!box.key&&<p>{ko?"푸시 설정 대기":"Push setup pending"}</p>}
        <div className={css.actions}>
          <button disabled={busy||!box.devices.length||(!box.key&&!box.settings.push)}
            onClick={()=>{cancelPending();update("settings",{push:!box.settings.push});}}>
            {box.settings.push?(ko?"전체 푸시 끄기":"Pause all push"):(ko?"전체 푸시 켜기":"Resume all push")}</button>
        </div>
        {box.devices.map(d=><div key={d.id} className={css.actions}>
          <span>{ko?"기기":"Device"} #{d.id} · {time(d.time)}</span>
          <button disabled={busy} onClick={()=>void run(async()=>{
            cancelPending();
            await action("unsubscribe",{id:d.id});
            if(device===d.id){
              remember("");setDevice("");
              if("serviceWorker" in navigator){
                const registration=await bounded(navigator.serviceWorker.getRegistration("/admin/"),8000);
                const sub=registration&&await bounded(registration.pushManager.getSubscription(),8000);
                if(sub&&await matchesRegistration(sub,d.id))await bounded(sub.unsubscribe(),8000);
              }
            }
          })}>{ko?"등록 해제":"Remove device"}</button>
        </div>)}
        <p>{ko?"관리자 이메일 (신규 주문 접수 제외)":"Admin email (excludes new orders)"} · {box.emailReady?(box.settings.email?(ko?"발송 켜짐":"Enabled"):(ko?"발송 꺼짐":"Disabled")):(ko?"발신 인증 대기":"Sender setup pending")}</p>
        <button disabled={busy||(!box.emailReady&&!box.settings.email)}
          onClick={()=>update("settings",{email:!box.settings.email})}>
          {box.settings.email?(ko?"이메일 끄기":"Disable email"):(ko?"이메일 켜기":"Enable email")}</button>
        <p>SMS · {box.smsReady?(box.settings.sms?(ko?"켜짐":"Enabled"):(ko?"꺼짐":"Disabled")):(ko?"발신번호 및 서비스 인증 대기":"Sender and service setup pending")}</p>
        <p>{ko?"문자는 주문 접수 시에만 발송합니다. CRM 월 48회 소진 시 중계가 준비된 경우에만 추가 발송합니다. 문자 요금은 별도이며 자동 재발송하지 않습니다. 전송 접수 후 최종 발송 결과는 SOLAPI에서 확인하세요.":"SMS is for new orders only. After 48 CRM requests a month, new texts require an available relay. SMS charges apply. No automatic retries. Check SOLAPI for delivery results after acceptance."}</p>
        <button disabled={busy||(!box.smsReady&&!box.settings.sms)}
          onClick={()=>update("settings",{sms:!box.settings.sms})}>
          {box.settings.sms?(ko?"문자 끄기":"Disable SMS"):(ko?"문자 켜기":"Enable SMS")}</button>
        <p>{ko?"채널별 5분에 한 번 시험할 수 있습니다. 전송 접수 후 실제 수신 여부는 기기와 메일함에서 확인하세요.":"Test each channel once per five minutes. Check your phone or inbox after provider acceptance."}</p>
        <div className={css.actions}>
          {(["push","email","sms"] as const).map(channel=>
            <button key={channel} disabled={busy||(channel==="email"?!box.emailTestReady:
              !box.settings[channel]||!(channel==="push"?box.key&&box.devices.length:box.smsReady))}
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
          <div className={css.bar}><h2>{ko?kr:en}{item.kind!=="test" && (item.orderNumber?" · "+item.orderNumber:" · #"+item.ref)}</h2><time dateTime={item.time}>{time(item.time)}</time></div>
          <p className={css.meta}>{ko?"푸시":"Push"} · {status[item.push][lang]}　{ko?"이메일":"Email"} · {status[item.email][lang]}　SMS · {status[item.sms??"off"][lang]}</p>
          <div className={css.actions}>
            {item.kind!=="test" && <Link href={"/admin/"+route+(item.kind==="exchange_request" && item.orderNumber?"?order="+encodeURIComponent(item.orderNumber):"")} prefetch={false}>{ko?"관리 화면 열기":"Open records"}</Link>}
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
