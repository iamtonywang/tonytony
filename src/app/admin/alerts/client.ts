export async function action<T>(action:string, args:object={}) {
  const res=await fetch("/api/admin/alerts",{method:"POST",cache:"no-store",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...args}),
    signal:AbortSignal.timeout(12000)});
  if(!res.ok) throw new Error(res.status===429?"rate-limit":
    res.status===401||res.status===403?"session":res.status===400?"invalid":"Request failed");
  return await res.json() as T;
}
export const changed = "store-alert-count";

const reasons=["install","unsupported","worker","worker_timeout","blocked","permission","subscription",
  "subscription_timeout","key_change","reset","session","invalid","save","verify","missing"] as const;
export type PushReason=typeof reasons[number];
export function diagnose(error:unknown,fallback:PushReason):PushReason{
  const code=reasons.find(value=>error instanceof Error && error.message===value) ?? fallback;
  void action("diagnose",{reason:code}).catch(()=>{ /* Reporting must not stop registration. */ });
  return code;
}

// A tab-local intent plus a revocable cross-tab nonce. No endpoint, key or account information.
const pendingKey="tonywang:push-pending-v1";
export function cancelPending(){
  try{localStorage.removeItem(pendingKey);sessionStorage.removeItem(pendingKey);}catch{/* no storage, no recovery */}
}
function pending(){
  try{
    const token=sessionStorage.getItem(pendingKey);
    if(!token||localStorage.getItem(pendingKey)!==token)return null;
    const age=Date.now()-Number(token.split(".")[0]);
    return age>=0&&age<300000?token:null;
  }catch{return null;}
}
function markPending(){
  try{
    if(localStorage.getItem("tonywang:push-device"))return null;
    const token=Date.now()+"."+crypto.randomUUID();
    localStorage.setItem(pendingKey,token);
    sessionStorage.setItem(pendingKey,token);
    return pending();
  }catch{return null;}
}

// Preparation never requests notification permission, subscribes or writes to the store.
export async function bounded<T>(operation:Promise<T>, ms:number) {
  let timer:number|undefined;
  try {
    return await Promise.race([operation,new Promise<never>((_,reject)=>{
      timer=window.setTimeout(()=>reject(new Error("timeout")),ms);
    })]);
  } finally { window.clearTimeout(timer); }
}

export function pushPermission() {
  return "Notification" in window ? Notification.permission : null;
}

// Refresh only the existing admin worker. Never prompt, subscribe or change preferences.
export async function updateOwnerWorker(){
  if(!window.isSecureContext||!("serviceWorker" in navigator))return;
  const reg=await bounded(navigator.serviceWorker.getRegistration("/admin/"),8000);
  if(reg?.scope!==window.location.origin+"/admin/"||
     reg.active?.scriptURL!==window.location.origin+"/owner-push.js"||
     reg.installing||reg.waiting)return;
  await bounded(reg.update(),8000);
}

export async function preparePush() {
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  if(ios && !(navigator as Navigator & {standalone?:boolean}).standalone &&
     !window.matchMedia("(display-mode: standalone)").matches) throw new Error("install");
  if(!window.isSecureContext||!("serviceWorker" in navigator)||!("PushManager" in window)||
     !("Notification" in window)) throw new Error("unsupported");
  // serviceWorker.ready may wait forever after a client-side navigation from outside /admin/.
  const reg=await bounded(navigator.serviceWorker.register("/owner-push.js",{scope:"/admin/"}),8000);
  for(let i=0;i<80;i++){
    if(reg.active?.state==="activated" && reg.pushManager) return reg;
    await new Promise(resolve=>window.setTimeout(resolve,100));
  }
  throw new Error("timeout");
}

type List={ok:boolean;devices:{id:string}[]};
async function loadDevices() {
  try{
    const result=await action<List>("list");
    if(result.ok!==true||!Array.isArray(result.devices))throw new Error();
    return result.devices;
  }catch(error){
    if(error instanceof Error && error.message==="session")throw error;
    throw new Error("verify");
  }
}

// Bind the local device label to the subscription that was actually saved.
// Keep only a digest, never the endpoint or key material.
const proofKey="tonywang:push-proof-v1";
async function proof(sub:PushSubscription){
  const {endpoint,keys}=sub.toJSON();
  const data=new TextEncoder().encode(JSON.stringify([endpoint,keys?.auth,keys?.p256dh]));
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256",data))));
}
export async function matchesRegistration(sub:PushSubscription,id:string){
  try{return !!id&&localStorage.getItem(proofKey)===id+"."+await proof(sub);}
  catch{return false;}
}
async function persist(sub:PushSubscription){
  let id:string;
  try {
    const result=await action<{ok:boolean;id:string}>("subscribe",{subscription:sub.toJSON()});
    if(result.ok!==true||typeof result.id!=="string"||!/^[1-9]\d*$/.test(result.id))throw new Error("save");
    id=result.id;
  } catch(error) {
    if(error instanceof Error && ["session","invalid"].includes(error.message)) throw error;
    throw new Error("save");
  }
  if(!(await loadDevices()).some(device=>device.id===id))throw new Error("missing");
  try{localStorage.setItem(proofKey,id+"."+await proof(sub));}catch{/* never infer a match on reload */}
  return id;
}

// Only an interrupted first registration may resume. Consume before any server write,
// including a write whose response could be lost. Never create a browser subscription here.
export async function inspectDevice(reg:ServiceWorkerRegistration,key:string,active:()=>boolean):Promise<{fresh:boolean;id?:string}>{
  const token=pending();
  let sub:PushSubscription|null;
  try{sub=await bounded(reg.pushManager.getSubscription(),8000);}
  catch(error){
    if(token&&pending()===token)cancelPending();
    throw new Error(error instanceof Error&&error.message==="timeout"?"subscription_timeout":"subscription");
  }
  const oldKey=sub?.options.applicationServerKey;
  const sameKey=oldKey&&btoa(String.fromCharCode(...new Uint8Array(oldKey))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")===key;
  if(!token||!active()){
    if(sub&&sameKey&&pushPermission()==="granted"&&active()){
      try{
        const id=localStorage.getItem("tonywang:push-device")||"";
        if(await matchesRegistration(sub,id))return {fresh:false,id};
      }catch{/* no verified local record */}
    }
    return {fresh:!sub};
  }
  if(!sub||!sameKey||pushPermission()!=="granted"){
    if(pending()===token)cancelPending();
    return {fresh:!sub};
  }
  // Require a single winner even if the tab was duplicated.
  if(!navigator.locks){cancelPending();return {fresh:false};}
  return navigator.locks.request(pendingKey,{ifAvailable:true},async lock=>{
    if(!lock||!active()||pending()!==token)return {fresh:false};
    let devices;
    try{devices=await loadDevices();}catch(error){
      if(pending()===token)cancelPending();
      throw error;
    }
    if(pending()!==token)return {fresh:false};
    cancelPending();
    if(pending()||devices.length||!active())return {fresh:false};
    return {fresh:false,id:await persist(sub)};
  });
}

export async function saveDevice(reg:ServiceWorkerRegistration,key:string,fresh=false) {
  cancelPending();
  const bytes=Uint8Array.from(atob(key.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
  let sub:PushSubscription;
  try {
    // Must be the first async operation in the click. The browser prompts if required
    // and returns the same subscription when an existing key matches.
    sub=await bounded(reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes}),45000);
  } catch(error) {
    if(pushPermission()==="denied") throw new Error("blocked");
    if(error instanceof Error && error.name==="InvalidStateError") throw new Error("key_change");
    if(error instanceof Error && error.message==="timeout") throw new Error("subscription_timeout");
    if(pushPermission()!=="granted") throw new Error("permission");
    throw new Error("subscription");
  }
  if(fresh){
    const token=markPending();
    if(token){
      // A page closure or lost network during preflight leaves an unsubmitted intent.
      try{
        if((await loadDevices()).length){cancelPending();throw new Error("save");}
      }catch(error){
        if(error instanceof Error&&error.message==="session"){cancelPending();throw error;}
        throw new Error("save");
      }
      if(token!==pending())throw new Error("save");
      cancelPending();
    }
  }
  return persist(sub);
}
