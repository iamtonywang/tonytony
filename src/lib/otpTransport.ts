import { request } from "node:https";
import { isIPv4 } from "node:net";

// Only this request trusts the relay's private certificate. Normal peer and IP checks remain enabled.
export async function sendOtp(url:string,body:string,signature:string) {
  const address=new URL(url);
  const headers={"content-type":"application/json","x-sms-signature":signature};
  const signal=AbortSignal.timeout(8500);
  if(address.protocol!=="https:" || address.pathname!=="/v1/otp" || address.search || address.hash ||
     address.username || address.password) throw Error("Invalid relay address");
  const cert=process.env.OTP_RELAY_CERT_DER;
  if(!cert && !isIPv4(address.hostname)) {
    const result=await fetch(url,{method:"POST",redirect:"error",cache:"no-store",signal,headers,body});
    return result.status===200 && (await result.json()).accepted===true;
  }
  if(!cert || !isIPv4(address.hostname) || address.port!=="8443" || !/^[A-Za-z0-9+/]{256,8192}={0,2}$/.test(cert))
    throw Error("Invalid relay certificate configuration");
  const ca="-----BEGIN CERTIFICATE-----\n"+cert.match(/.{1,64}/g)!.join("\n")+"\n-----END CERTIFICATE-----\n";
  return new Promise<boolean>((resolve,reject)=>{
    const stream=request(address,{method:"POST",agent:false,ca,signal,rejectUnauthorized:true,minVersion:"TLSv1.2",
      headers:{...headers,"content-length":Buffer.byteLength(body)}},response=>{
      let payload="";
      response.on("error",reject);
      response.on("data",chunk=>{
        payload+=chunk;
        if(payload.length>512) response.destroy(Error("Invalid relay response"));
      });
      response.on("end",()=>{
        try { resolve(response.statusCode===200 && JSON.parse(payload)?.accepted===true); }
        catch { resolve(false); }
      });
    });
    stream.on("error",reject);
    stream.end(body);
  });
}
