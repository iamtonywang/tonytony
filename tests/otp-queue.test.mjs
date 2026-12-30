import assert from "node:assert/strict";
import test from "node:test";
import {randomBytes,randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import {worker} from "../docs/stage52/worker.mjs";
const api={};
new Function("exports","require",ts.transpileModule(readFileSync("src/lib/otpQueue.ts","utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText)(api,createRequire(import.meta.url));

for(const mode of ["ok","deny","tamper","probe"])test("encrypted OTP delivery "+mode,async()=>{
 const id=randomUUID(),token=randomBytes(32).toString("hex");
 const body=JSON.stringify({id,at:Date.now(),to:"01000000001",code:"001234",...(mode==="probe"?{probe:true}:{})});
 let payload,receipt,calls=0;
 const run=worker({OTP_MODE:"production",OTP_DB_URL:"https://aaaaaaaaaaaaaaaaaaaa.supabase.co",OTP_PUBLIC_KEY:"anon",OTP_RELAY_TOKEN:token},
 async data=>{calls++;assert.equal(Object.keys(JSON.parse(data)).length,4);assert.equal(data.toString(),body);return mode==="deny"?503:200},
 async(url,init)=>{
  const {job,result}=JSON.parse(init.body);
  if(job){assert.equal(job,id);receipt=result;return Response.json(true);}
  return Response.json({id,envelope:payload});
 });
 const db={async rpc(method,args){
  if(method==="otp_receipt_v1")return {data:receipt};
  assert.equal(method,"otp_publish_v1");
  assert.ok(!JSON.stringify(args).includes("01000000001"));
  payload=args.envelope;
  if(mode==="tamper"){
    payload=(payload[0]==="A"?"B":"A")+payload.slice(1);
    await assert.rejects(run());receipt="fake";
  }else await run();
  return {data:true};
 }};
 assert.equal(await api.sendQueued(db,token,id,body),["ok","probe"].includes(mode));
 assert.equal(calls,["ok","deny"].includes(mode)?1:0);
});
