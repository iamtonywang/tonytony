import {createCipheriv,createHash,createHmac,randomBytes} from "node:crypto";
import type {getSupabaseAdminClient} from "./supabase/admin";

export async function sendQueued(db:ReturnType<typeof getSupabaseAdminClient>, token:string,id:string,body:string) {
  const derive=(label:string)=>createHmac("sha256",token).update(label).digest();
  const cap=derive("pickup-v1").toString("hex");
  const nonce=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",derive("payload-v1"),nonce);
  cipher.setAAD(Buffer.from(id));
  const envelope=Buffer.concat([nonce,cipher.update(body,"utf8"),cipher.final(),cipher.getAuthTag()]).toString("base64");
  const created=await db.rpc("otp_publish_v1",{job:id,envelope,capability_hash:createHash("sha256").update(cap).digest("hex")});
  if(created.error || created.data!==true) return false;
  const end=Date.now()+22000;
  while(Date.now()<end) {
    await new Promise(resolve=>setTimeout(resolve,650));
    const status=await db.rpc("otp_receipt_v1",{job:id});
    if(status.data) return status.data===derive("accepted:"+id).toString("hex");
  }
  return false;
}
