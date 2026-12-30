export async function action<T>(action:string, args:object={}) {
  const res=await fetch("/api/admin/alerts",{method:"POST",cache:"no-store",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...args}),
    signal:AbortSignal.timeout(12000)});
  if(!res.ok) throw new Error(res.status===429?"rate-limit":
    res.status===401||res.status===403?"session":res.status===400?"invalid":"Request failed");
  return await res.json() as T;
}
export const changed = "store-alert-count";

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

export async function saveDevice(reg:ServiceWorkerRegistration,key:string) {
  const bytes=Uint8Array.from(atob(key.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
  let sub:PushSubscription;
  try {
    // Must be the first async operation in the click. The browser prompts if required
    // and returns the same subscription when an existing key matches.
    sub=await bounded(reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes}),45000);
  } catch(error) {
    if(pushPermission()==="denied") throw new Error("blocked");
    if(error instanceof Error && error.name==="InvalidStateError") throw new Error("key-change");
    if(error instanceof Error && error.message==="timeout") throw error;
    if(pushPermission()!=="granted") throw new Error("permission");
    throw new Error("subscription");
  }
  try {
    const result=await action<{ok:boolean;id:string}>("subscribe",{subscription:sub.toJSON()});
    if(result.ok!==true||!/^[1-9]\d*$/.test(result.id)) throw new Error("save");
    return result.id;
  } catch(error) {
    // An interrupted response may follow a successful save. An explicit retry
    // upserts the same endpoint without invalidating a working subscription.
    if(error instanceof Error && ["session","invalid"].includes(error.message)) throw error;
    throw new Error("save");
  }
}
