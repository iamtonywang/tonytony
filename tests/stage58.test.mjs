import assert from "node:assert/strict";
import test from "node:test";
import {randomBytes,randomUUID,createHmac} from "node:crypto";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {DatabaseSync} from "node:sqlite";
import ts from "typescript";
import {initialize,createRelay} from "../docs/stage52/otp-relay.mjs";
import {createPool,heartbeat} from "../docs/stage52/worker.mjs";
const api={};
new Function("exports","require",ts.transpileModule(readFileSync("src/lib/otpQueue.ts","utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText)(api,createRequire(import.meta.url));
const token=randomBytes(32).toString("hex");
const env={OTP_MODE:"production",OTP_DB_URL:"https://aaaaaaaaaaaaaaaaaaaa.supabase.co",OTP_PUBLIC_KEY:"anon",OTP_RELAY_TOKEN:token,
 SOLAPI_API_KEY:"test",SOLAPI_API_SECRET:"test",SOLAPI_SENDER:"01000000000",ORDER_SMS_TO:"01000000002"};
test("concurrent OTPs share a wallet and preserve the last 120 for orders",async()=>{
 const db=new DatabaseSync(":memory:");initialize(db);
 const holds=[];
 const send=async i=>{
  const relay=createRelay(db,env,async url=>url.endsWith("/balance")?Response.json({balance:150,point:0,autoRecharge:0}):success(),holds);
  const b=Buffer.from(JSON.stringify({id:randomUUID(),at:Date.now(),...(i===12?{kind:"owner-order",test:true}:{code:"123456",to:"01000000001"})}));
  return relay(b,createHmac("sha256",token).update(b).digest("hex"));
 };
 const results=await Promise.all(Array.from({length:12},(_,i)=>send(i)));
 assert.equal(results.filter(r=>r===200).length,1);
 assert.equal(await send(12),200);
 db.close();
});
const success=()=>Response.json({failedMessageList:[],groupInfo:{groupId:"test",status:"SENDING",count:{total:1,registeredSuccess:1,registeredFailed:0,sentFailed:0}}});
test("ten orders plus two OTPs: single claim, concurrent pickup, fixed destination and no email",async()=>{
 const db=new DatabaseSync(":memory:");initialize(db);
 const queue=[],finished=new Map(),messages=[];
 const fake={async rpc(method,args){
   if(method==="otp_receipt_v1")return {data:finished.get(args.job)};
   queue.push({id:args.job,envelope:args.envelope});return {data:true};
 }};
 let release;const wait=new Promise(r=>release=r);
 const pool=createPool(env,db,async(url,options)=>{
   if(url.includes("otp_pickup_v1")){
     const {job,result}=JSON.parse(options.body);
     if(!job)return Response.json(queue.shift()??null);
     assert.ok(!finished.has(job));finished.set(job,result);return Response.json(true);
   }
   if(url.endsWith("/balance"))return Response.json({balance:10000,point:0,autoRecharge:0});
   const {messages:[m]}=JSON.parse(options.body);
   messages.push(m);await wait;
   return success();
 });
 const tasks=Array.from({length:12},(_,i)=>{
   const id=randomUUID(),at=Date.now();
   const payload=i<10?{id,at,kind:"owner-order",test:i===0}:{id,at,to:"01000000001",code:"123456"};
   return api.sendQueued(fake,token,id,JSON.stringify(payload));
 });
 for(let i=0;i<12;i++)await pool.poll();
 assert.equal(queue.length,0);release();await pool.drain();
 assert.ok((await Promise.all(tasks)).every(Boolean));
 assert.equal(messages.filter(m=>m.to===env.ORDER_SMS_TO).length,10);
 assert.equal(messages.filter(m=>m.text.includes("인증번호")).length,2);
 assert.equal(messages.filter(m=>m.text.includes("테스트")).length,1);
 db.close();
});
test("no recipient overrides, no replay, CRM reserve remains available for order only",async()=>{
 const db=new DatabaseSync(":memory:");initialize(db);
 let sent=0;
 const relay=createRelay(db,env,async url=>{
   if(url.endsWith("/balance"))return Response.json({balance:140,point:0,autoRecharge:0});
   sent++;return success();
 });
 const send=payload=>{const b=Buffer.from(JSON.stringify(payload));return relay(b,createHmac("sha256",token).update(b).digest("hex"));};
 const request={id:randomUUID(),at:Date.now(),test:true,kind:"owner-order"};
 assert.equal(await send({...request,to:"01000000003"}),403);
 assert.equal(await send({id:randomUUID(),at:Date.now(),code:"123456",to:"01000000001"}),503);
 assert.equal(await send(request),200);assert.equal(await send(request),409);assert.equal(sent,1);
 await heartbeat(relay,token,async(url,opts)=>{
   assert.equal(JSON.parse(opts.body).balance,140);
   assert.equal(opts.headers["X-Relay-Status"],createHmac("sha256",token).update("health-v1:"+opts.body).digest("hex"));
   assert.ok(!opts.body.includes("0100000"));return new Response(null,{status:204});
 });
 db.close();
});
