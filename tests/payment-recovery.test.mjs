import test from "node:test";
import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = Object.fromEntries(["cronOrigin", "tossPayment", "fulfillment", "withdrawCleanup", "paymentRecovery"].map(name => [name,
  ts.transpileModule(readFileSync("src/lib/" + name + ".ts", "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText]));
const host = "https://www.iamtonywang.com";
const security = "ab".repeat(32);
const token = "fixture_".repeat(5);
const item = { orderId: "ORD-1700000000000-00A9ZX", paymentKey: "pk_fixture", amount: 1200,
  member: "9007199254740995", refundActor: null, version: null };
const paid = { orderId: item.orderId, paymentKey: item.paymentKey, totalAmount: 1200, balanceAmount: 1200,
  currency: "KRW", mid: "fixture", method: "카드", type: "NORMAL", status: "DONE", approvedAt: "2026-01-01T12:00:00Z" };

function fixture() {
  const env = { VERCEL_ENV: "production", TOSS_LIVE_ENABLED: "true", TOSS_MID: "fixture",
    TOSS_SECRET_KEY: "live_sk_fixture", TOSS_WEBHOOK_SECURITY_KEY: security, CRON_SECRET: token };
  const state = { env, jobs: [item], provider: paid, calls: [], requests: [], cleanup: [], runs: [] };
  const db = { auth: { admin: { async updateUserById(id, attrs) {
    state.cleanup.push("rotate");
    return { data: { user: { id, email: attrs.email } } };
  } } }, rpc(name, params) {
    if(name==="store_privacy_run_v1") return {abortSignal:async()=>{
      state.runs.push(params);
      if (state.journalFault===params.p_state) throw Error("journal");
      return {data:params.p_state==="started" || !state.remaining};
    }};
    if (name === "cleanup_withdrawn_v1") {
      state.cleanup.push(params.p_auth ? "ack" : "claim");
      return { data: params.p_auth ? !state.ackError : state.batches?.shift() ?? state.queue ?? [] };
    }
    state.calls.push({name, ...params});
    if (name==="flag_payment_check_v1") return {data:true};
    if (["locate","scan"].includes(params.p_action)) return {data:state.pages?.shift() ?? state.jobs};
    if (state.fail) return {error: true};
    state.jobs = [];
    return { data: { state: name === "direct_post_verified_v1" ? (params.p_ref ? "ok" : "paid") : "closed" } };
  }};
  const mocks = { "node:crypto":crypto, "@/lib/supabase/admin":{getSupabaseAdminClient:()=>db} };
  const fetch = async (url,opts) => {
    state.requests.push([url,opts.method]);
    if (state.timeout) throw Error("timeout");
    return Response.json(state.provider);
  };
  for (const [name,code] of Object.entries(source)) {
    const exports = {};
    vm.runInNewContext(code,{exports,require:id=>mocks[id]??{},crypto,process:{env},Response,URL,Buffer,AbortSignal,fetch,
      console:{info:(...args)=>{state.summary=args;},error:(...args)=>{state.alert=args;}}});
    mocks["@/lib/"+name] = exports;
  }
  const handle = mocks["@/lib/paymentRecovery"].handleRecovery;
  state.send = ({at=Date.now(), data=paid, alter=false, key=security, origin=host}={}) => {
    const time=new Date(at).toISOString();
    const raw=JSON.stringify({eventType:"PAYMENT_STATUS_CHANGED",data},null,2);
    const signature=crypto.createHmac("sha256",key).update(raw+":"+time).digest("base64");
    return handle(new Request(origin+"/api/payments/webhook",{method:"POST",body:alter?raw+" ":raw,
      headers:{"tosspayments-webhook-transmission-time":time,
        "tosspayments-webhook-signature":"v1:"+Buffer.alloc(32).toString("base64")+", v1:"+signature}}),"webhook");
  };
  state.scan = (secret=token,origin=host,agent="") => handle(new Request(origin+"/api/payments/recover",{
    headers:{Authorization:"Bearer "+secret,"user-agent":agent}}),"scan");
  return state;
}
test("webhook verifies fresh raw signature, scheduled scans require correct scope and secret",async()=>{
  const f=fixture();
  for(const body of [{key:"bad"},{alter:true},{at:Date.now()-310000},{at:Date.now()+310000}])
    assert.equal((await f.send(body)).status,401);
  assert.equal((await f.scan("invalid")).status,401);
  assert.equal((await f.scan(token,"https://example.invalid")).status,503);
  f.env.VERCEL_ENV="preview";
  assert.equal((await f.send()).status,503);
  assert.equal((await f.scan()).status,503);
  assert.deepEqual(f.calls,[]);assert.deepEqual(f.requests,[]);
  assert.deepEqual(f.cleanup,[]);
});
test("authenticated recovery retries pending withdrawals even before PG activation",async()=>{
  const f=fixture();f.env.TOSS_LIVE_ENABLED="false";delete f.env.TOSS_SECRET_KEY;
  f.queue=["22222222-2222-4222-8222-222222222222"];
  assert.equal((await f.scan("invalid")).status,401);
  assert.equal((await f.send()).status,503);
  assert.deepEqual(f.cleanup,[]);
  f.ackError=true;
  assert.equal((await f.scan()).status,503);
  f.ackError=false;
  assert.equal((await f.scan()).status,200);
  assert.deepEqual(f.cleanup,["claim","rotate","ack","claim","rotate","ack"]);
  assert.deepEqual(f.calls,[]);assert.deepEqual(f.requests,[]);
  f.queue=Array(5).fill(f.queue[0]);
  assert.equal((await f.scan()).status,503);
  assert.equal(f.cleanup.at(-1),"claim");
});
test("delayed event uses current provider truth and receipt owner, duplicates cannot authorize",async()=>{
  const f=fixture();
  assert.equal((await f.send({data:{...paid,status:"EXPIRED",totalAmount:1}})).status,200);
  assert.equal(f.calls[1].name,"direct_post_verified_v1");assert.equal(f.calls[1].p_ref,null);
  assert.equal((await f.send()).status,200);
  assert.deepEqual(f.requests,[["https://api.tosspayments.com/v1/payments/pk_fixture","GET"]]);
});
test("timeouts and failed commits recover by authenticated scan without second charge",async()=>{
  const f=fixture();f.timeout=true;
  assert.equal((await f.send()).status,503);
  f.timeout=false;f.fail=true;
  assert.equal((await f.scan()).status,503);
  f.fail=false;
  assert.deepEqual(await (await f.scan()).json(),{ok:true,checked:1,recovered:1,pending:0,backlog:false});
  assert.equal(f.requests.length,3);assert.ok(f.requests.every(r=>r[1]==="GET"));
});
test("unverified or ambiguous results never close a claim",async()=>{
  for (const patch of [{mid:"other"},{paymentKey:"other"},{totalAmount:1},{status:"IN_PROGRESS"},
    {status:"ABORTED"},{status:"CANCELED"},{status:"PARTIAL_CANCELED"},{cancels:[{}]}]){
    const f=fixture();f.provider={...paid,...patch};
    assert.equal((await f.send()).status,503);assert.equal(f.calls.length,2);
  }
  for(const status of ["ABORTED","EXPIRED"]){
    const f=fixture();f.provider={...paid,status,approvedAt:null};
    assert.equal((await f.send()).status,200);
    assert.equal(f.calls.at(-1).p_action,status);
  }
});
test("signed provider notices only queue external checks when no reserved operation exists",async()=>{
  for (const status of ["DONE","CANCELED","PARTIAL_CANCELED"]) {
    const f=fixture();f.jobs=[];
    assert.equal((await f.send({data:{...paid,status}})).status,200);
    assert.deepEqual(f.calls[0],{name:"flag_payment_check_v1",p_order:item.orderId,p_key:item.paymentKey,p_status:status});
    assert.equal(f.calls.length,2);assert.equal(f.calls[1].p_action,"locate");
    assert.equal(f.requests.length,0);
  }
});
test("reserved refund needs matching full provider evidence and active refund configuration",async()=>{
  const f=fixture();f.jobs=[{...item,refundActor:"12",version:3}];
  assert.equal((await f.scan()).status,503);assert.deepEqual(f.requests,[]);
  f.env.TOSS_REFUNDS_ENABLED="true";
  f.provider={...paid,status:"CANCELED",balanceAmount:0,cancels:[{cancelAmount:1000,cancelStatus:"DONE",
    transactionKey:"cancel_fixture",canceledAt:"2026-01-02T12:00:00Z"}]};
  assert.equal((await f.scan()).status,503);
  f.provider.cancels[0].cancelAmount=1200;
  assert.equal((await f.scan()).status,200);
  assert.equal(f.calls.at(-1).name,"direct_post_verified_v1");assert.equal(f.calls.at(-1).p_ref,"cancel_fixture");
  assert.ok(f.requests.every(r=>r[1]==="GET"));
});
test("multiple recovery pages drain and bounded backlog raises a count-only alarm",async()=>{
  const f=fixture();
  f.pages=[Array(20).fill(item),[item]];
  assert.deepEqual(await (await f.scan()).json(),{ok:true,checked:21,recovered:21,pending:0,backlog:false});
  f.pages=Array(21).fill(Array(20).fill(item));
  const res=await f.scan();
  assert.equal(res.status,503);
  assert.equal((await res.json()).backlog,true);
  assert.deepEqual({...f.alert[1]},{checked:400,recovered:400,pending:0,backlog:true});
});

test("withdrawal scan drains several leases and logs only aggregate progress",async()=>{
  const f=fixture(); f.env.TOSS_LIVE_ENABLED="false";
  const batch=()=>Array.from({length:4},()=>crypto.randomUUID());
  const ids=batch();
  f.batches=[ids,batch(),[crypto.randomUUID()]];
  assert.equal((await f.scan()).status,200);
  assert.deepEqual({...f.summary[1]},{state:"drained",claimed:9,completed:9,unconfirmed:0});
  assert.ok(!JSON.stringify(f.summary).includes(ids[0]));
  f.batches=[batch(),batch(),batch(),batch()];
  assert.equal((await f.scan()).status,503);
  assert.equal(f.batches.length,1);
  assert.deepEqual({...f.alert[1]},{state:"limit",claimed:12,completed:12,unconfirmed:0});
  f.batches=[ids,ids];
  assert.equal((await f.scan()).status,503);
  assert.equal(f.alert[1].claimed,4);
  assert.equal(f.alert[1].state,"unavailable");
  f.ackError=true; f.batches=[ids.slice(0,1)];
  assert.equal((await f.scan()).status,503);
  assert.equal(f.alert[1].unconfirmed,1);
  assert.ok(!JSON.stringify(f.alert).includes(ids[0]));
});

test("scan accepts only authenticated production cron on the current deployment", async()=>{
  const f=fixture(), origin="https://fixture-abc.vercel.app";
  assert.equal((await f.scan(token,origin)).status,503);
  f.env.VERCEL_URL="fixture-abc.vercel.app";
  for(const bad of ["https://fixture-abcd.vercel.app",origin+".invalid","http://fixture-abc.vercel.app"])
    assert.equal((await f.scan(token,bad)).status,503);
  assert.equal((await f.scan("",origin)).status,401);
  f.env.VERCEL_ENV="preview";
  assert.equal((await f.scan(token,origin)).status,503);
  f.env.VERCEL_ENV="production";
  assert.equal((await f.send({origin})).status,503);
  assert.deepEqual(f.cleanup,[]);
  assert.deepEqual(f.calls,[]);
  assert.equal((await f.scan(token,origin)).status,200);
});

test("only authenticated scans write non-identifying start and completion records",async()=>{
  const f=fixture();
  await f.scan("invalid");
  await f.send();
  assert.equal(f.runs.length,0);
  f.env.TOSS_LIVE_ENABLED="false";
  assert.equal((await f.scan(token,host,"vercel-cron/1.0")).status,200);
  assert.deepEqual(f.runs.map(r=>r.p_state),["started","drained"]);
  assert.equal(f.runs[0].p_run,f.runs[1].p_run);
  assert.equal(f.runs[0].p_agent,true);
  assert.deepEqual(Object.keys(f.runs[1]).sort(),["p_agent","p_claimed","p_completed","p_run","p_state"]);
});
test("journal failure and deferred cleanup surface without blocking payment recovery",async()=>{
  for(const fault of ["started","drained","queue"]){
    const f=fixture();
    f.journalFault=fault;
    f.remaining=fault==="queue";
    assert.equal((await f.scan()).status,503);
    assert.ok(f.cleanup.includes("claim"));
    if(f.remaining) assert.deepEqual(f.runs.map(r=>r.p_state),["started","drained"]);
    assert.equal(f.calls.at(-1).name,"direct_post_verified_v1");
  }
});
