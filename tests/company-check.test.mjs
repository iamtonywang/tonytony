import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const code=ts.transpileModule(readFileSync("src/app/api/payments/check/route.ts","utf8"),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
}).outputText;
const originCode=ts.transpileModule(readFileSync("src/lib/cronOrigin.ts","utf8"),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
}).outputText;
const secret="fixture_".repeat(6);
const host="https://www.iamtonywang.com";
function fixture() {
  const exports={}, calls=[], saved=[];
  const job={orderId:"ORD-1570000000000-TESTAB",paymentKey:null,amount:2100,ticket:"t"};
  const state={status:"DONE",balanceAmount:2100,paymentKey:"fixture",mId:"shop",orderId:job.orderId,
    totalAmount:2100,type:"NORMAL",currency:"KRW"};
  const env={VERCEL_ENV:"production",TOSS_MID:"shop",TOSS_LIVE_ENABLED:"true",TOSS_SECRET_KEY:"live_sk_fixture",CRON_SECRET:secret};
  const db={rpc:async (fn,body)=>{
    assert.equal(fn,"check_pg_v1");
    if (!body.p_ticket) return {data:[job]};
    saved.push(body.p_result);return {data:true};
  }};
  const fetch=async (url,options)=>{
    calls.push([url,options.method??"GET"]);
    return Response.json(state);
  };
  const originModule={};
  vm.runInNewContext(originCode,{exports:originModule,process:{env},URL});
  vm.runInNewContext(code,{exports,process:{env},Response,URL,Buffer,AbortSignal,fetch,
    require:name=>name==="node:crypto"?crypto:name==="@/lib/cronOrigin"?originModule:{getSupabaseAdminClient:()=>db}});
  const run=(token=secret,origin=host)=>exports.GET(new Request(origin+"/api/payments/check",{
    headers:{Authorization:"Bearer "+token}}));
  return {run,saved,calls,env,state,job};
}
test("PG check denies unknown hosts, invalid secrets and disabled environments",async()=>{
  const f=fixture();
  assert.equal((await f.run("wrong")).status,401);
  assert.equal((await f.run(secret,"https://other.test")).status,503);
  f.env.TOSS_LIVE_ENABLED="false";
  assert.equal((await f.run()).status,503);
  assert.deepEqual(f.calls,[]);
});
test("PG order check is observation-only and rejects unmatched evidence",async()=>{
  const f=fixture();
  await f.run();
  Object.assign(f.state,{status:"CANCELED",balanceAmount:0});await f.run();
  Object.assign(f.state,{status:"PARTIAL_CANCELED",balanceAmount:400});await f.run();
  f.job.paymentKey="other";await f.run();
  f.job.paymentKey="fixture";f.state.mId="wrong";await f.run();
  assert.deepEqual(f.saved,["DONE","CANCELED","PARTIAL_CANCELED","INVALID","INVALID"]);
  assert.deepEqual(f.calls,Array(5).fill(["https://api.tosspayments.com/v1/payments/orders/"+f.job.orderId,"GET"]));
});

test("run accepts only authenticated production cron on the current deployment", async()=>{
  const f=fixture(), origin="https://fixture-abc.vercel.app";
  assert.equal((await f.run(secret,origin)).status,503);
  f.env.VERCEL_URL="fixture-abc.vercel.app";
  for(const bad of ["https://fixture-abcd.vercel.app",origin+".invalid","http://fixture-abc.vercel.app"])
    assert.equal((await f.run(secret,bad)).status,503);
  assert.equal((await f.run("",origin)).status,401);
  f.env.VERCEL_ENV="preview";
  assert.equal((await f.run(secret,origin)).status,503);
  f.env.VERCEL_ENV="production";
  assert.deepEqual(f.calls,[]);
  assert.equal((await f.run(secret,origin)).status,200);
});
