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
  return async ()=>{
    const row=await poll();
    if(!row)return false;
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
if(import.meta.main) {
  const db=new DatabaseSync(process.env.OTP_RELAY_DB,{open:true});
  const run=worker(process.env,createRelay(db,process.env,fetch),fetch);
  let failures=0;
  for(;;) {
    let delay=3200;
    try {if(await run())delay=100;failures=0;}
    catch {if(++failures===3)console.error("OTP worker unavailable");delay=Math.min(30000,3000*failures);}
    await new Promise(resolve=>setTimeout(resolve,delay));
  }
}
