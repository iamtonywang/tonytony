import {createDecipheriv,createHmac} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {createRelay} from "./otp-relay.mjs";
export function worker(env,relay,post) {
  const token=env.OTP_RELAY_TOKEN;
  const base=env.OTP_DB_URL;
  if(!/^https:\/\/[a-z]{20}\.supabase\.co$/.test(base)||!env.OTP_PUBLIC_KEY||env.OTP_MODE!=="production") throw Error("Invalid delivery target");
  const derive=label=>createHmac("sha256",token).update(label).digest();
  const capability=derive("pickup-v1").toString("hex");
  async function poll(job=null,result=null) {
    const resp=await post(base+"/rest/v1/rpc/otp_pickup_v1",{
      method:"POST",headers:{"content-type":"application/json",apikey:env.OTP_PUBLIC_KEY},
      redirect:"error",signal:AbortSignal.timeout(4000),body:JSON.stringify({capability,job,result})
    });
    if(!resp.ok) throw Error("queue unavailable");
    return resp.json();
  }
  return async (picked)=>{
    const row=await poll();
    if(!row)return false;
    picked?.();
    const {id,envelope}=row;
    if(!/^[a-f0-9-]{36}$/.test(id)||typeof envelope!=="string"||envelope.length>512)throw Error("bad envelope");
    const value=Buffer.from(envelope,"base64");
    const dec=createDecipheriv("aes-256-gcm",derive("payload-v1"),value.subarray(0,12));
    dec.setAuthTag(value.subarray(-16));dec.setAAD(Buffer.from(id));
    const body=Buffer.concat([dec.update(value.subarray(12,-16)),dec.final()]);
    const request=JSON.parse(body);
    if(request.id!==id || Math.abs(Date.now()-request.at)>15000)throw Error("invalid request");
    const ok=request.probe===true || await relay(body,derive(body).toString("hex"))===200;
    const receipt=derive((ok?"accepted:":"failed:")+id).toString("hex");
    if(await poll(id,receipt)!==true)throw Error("receipt not saved");
    return true;
  };
}
export async function heartbeat(relay,token,post){
  let health={balance:null,orders:false,healthy:false};
  try{health={...await relay.status(),healthy:true}}catch{/* report failure without diagnostic data */}
  const body=JSON.stringify({at:Date.now(),...health});
  const signature=createHmac("sha256",token).update("health-v1:"+body).digest("hex");
  const response=await post("https://www.iamtonywang.com/api/alerts/relay",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(6000),
    headers:{"Content-Type":"application/json","X-Relay-Status":signature},body
  });
  if(!response.ok)throw Error("status rejected");
}
// Only fan out after work arrives. Each slot owns a busy flag; SQLite claims are shared.
export function createPool(env,db,post){
  const holds=[];
  const runners=Array.from({length:12},()=>worker(env,createRelay(db,env,post,holds),post));
  const active=new Set();
  let onIdle;
  async function poll(){
    const run=runners.find(fn=>!active.has(fn));
    if(!run)return 100;
    active.add(run);
    return new Promise(resolve=>{
      // A picked job should not block polling while SOLAPI is busy.
      run(()=>resolve(10)).then(found=>resolve(found?10:3200),()=>{
        console.error("SMS worker request unavailable");resolve(3000);
      }).finally(()=>{active.delete(run);if(!active.size)onIdle?.();});
    });
  }
  return {poll,drain:()=>active.size?new Promise(resolve=>{onIdle=resolve;}):Promise.resolve()};
}
if(import.meta.main) {
  const db=new DatabaseSync(process.env.OTP_RELAY_DB,{open:true});
  const relay=createRelay(db,process.env,fetch);
  const pool=createPool(process.env,db,fetch);
  let nextReport=0;
  let stopping=false;
  process.once("SIGTERM",()=>{stopping=true;});
  while(!stopping) {
      const delay=await pool.poll();
      if(Date.now()>=nextReport){
        nextReport=Date.now()+300000;
        void heartbeat(relay,process.env.OTP_RELAY_TOKEN,fetch).catch(()=>console.error("SMS status unavailable"));
      }
      if(!stopping)await new Promise(resolve=>setTimeout(resolve,delay));
  }
  await pool.drain();
}
