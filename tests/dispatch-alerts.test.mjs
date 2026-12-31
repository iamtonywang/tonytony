import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import ts from "typescript";

function load(file, imports, env) {
  const source=readFileSync(new URL("../src/"+file+".ts",import.meta.url),"utf8");
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const out={};
  Function("require","exports","process",outputText)(name=>imports[name],out,{env});
  return out;
}
const site="https://www.iamtonywang.com";
test("order push keeps exact text, unexpected order email fails closed and other alerts remain eligible",async()=>{
  const sent=[],finished=[];
  const items=[["push","order"],["email","order"],["push","test"],["email","payment_success"],["email","test"]]
    .map(([channel,kind],i)=>({channel,kind,id:String(i+1),token:"lease"}));
  const rpc=async(name,args)=>{
    if(args.p_action==="finish")finished.push(args.p_data);
    return {data:name==="consume_alert_ticket_v1"?true:
      args.p_action==="claim"?{ok:true,items}:{ok:true}};
  };
  const {dispatch}=load("lib/dispatchAlerts",{
    "@/lib/alerts":load("lib/alerts",{},{}),
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>({rpc})},
    "@/lib/alertTransport":{sendAlert:async job=>{sent.push(job);return "sent";}}
  },{VERCEL_ENV:"production"});
  assert.equal((await dispatch(new Request(site,{headers:{"x-alert-ticket":"a".repeat(64)}}))).status,204);
  assert.equal(sent.length,4);
  assert.equal(sent[0].title,"TONYWANG | 신규 주문 접수");
  assert.equal(sent[0].body,"새로운 주문이 접수되었습니다");
  assert.equal(sent[0].test,false);
  assert.equal(sent[0].urgent,true);
  assert.deepEqual(sent.map(x=>x.id),["1","3","4","5"]);
  assert.equal(finished.find(x=>x.id==="2").result,"failed");
  assert.match(sent[1].body,/실제 주문이 아닙니다/);
  assert.equal(sent[1].test,true);
  assert.match(sent[2].title,/결제 완료/);
  assert.equal(sent[3].test,true);
});
test("dispatch requires production and an unused ticket, binds job leases, separates failures",async()=>{
  const env={VERCEL_ENV:"preview"},finished=[];
  let allowed=false,claimed=0;
  const rpc=async(name,args)=>{
    if(name==="consume_alert_ticket_v1"){const data=allowed;allowed=false;return {data};}
    assert.equal(name,"alert_worker_v1");
    if(args.p_action==="claim"){
      claimed++;
      return {data:{ok:true,items:["1","2","3"].map(id=>({kind:"payment_success",id,token:"lease"+id,channel:"email"}))}};
    }
    finished.push(args.p_data);return {data:{ok:true}};
  };
  const {dispatch}=load("lib/dispatchAlerts",{
    "@/lib/alerts":load("lib/alerts",{},env),
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>({rpc})},
    "@/lib/alertTransport":{sendAlert:async({id})=>{
      if(id==="3")throw Error("interrupted");
      return id==="1"?"sent":"unconfigured";
    }}
  },env);
  const call=async(origin=site,key="a".repeat(64))=>(await dispatch(new Request(origin+"/api/alerts/dispatch",{method:"POST",headers:{"x-alert-ticket":key}}))).status;
  assert.equal(await call(),404);
  env.VERCEL_ENV="production";
  assert.equal(await call("https://localhost"),404);
  assert.equal(await call(site,""),403);
  assert.equal(await call(),403);
  assert.equal(claimed,0);
  allowed=true;
  assert.equal(await call(),503);
  assert.equal(await call(),403);
  assert.equal(claimed,1);
  assert.deepEqual(finished,[{id:"1",token:"lease1",result:"sent"},{id:"2",token:"lease2",result:"failed"}]);
});
test("admin alert mutations use the session, reject other origins and unavailable delivery",async()=>{
  let isAdmin=false;
  const calls=[];
  const {POST}=load("app/api/admin/alerts/route",{
    "@/app/admin/_server/getAdminSession":{getAdminSession:async()=>({isAdmin,userId:17})},
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>({rpc:async(_,a)=>{
      calls.push(a);return {data:{ok:true,items:[{kind:"exchange_request",ref:"9007199254740993"},{kind:"review",ref:"9007199254740993"}],devices:[{id:"9",time:"now",endpoint:"secret"}]}};
    },from:table=>({select:columns=>({in:async(key,ids)=>{
      assert.equal(table,"orders"); assert.equal(columns,"ref:id::text,order_number");
      assert.equal(key,"id");assert.deepEqual(ids,["9007199254740993"]);
      return {data:[{ref:ids[0],order_number:"ORD-1234567890123-ABC123"}]};
    }})})})},
    "@/lib/alertSms":{smsReady:()=>false},
    "@/lib/alertTransport":{pushReady:()=>false,emailReady:()=>false,emailTestReady:()=>true}
  },{});
  const call=(body,origin=site)=>POST(new Request(site+"/api/admin/alerts",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(body)}));
  assert.equal((await call({action:"list"})).status,403);
  assert.equal((await call({action:"diagnose",reason:"save"})).status,403);
  isAdmin=true;
  assert.equal((await call({action:"diagnose",reason:"https://example.invalid/private"})).status,400);
  assert.equal((await call({action:"diagnose",reason:"save"})).status,200);
  assert.equal((await call({action:"read",all:true},"https://example.com")).status,403);
  assert.equal((await call({action:"settings",push:false,email:true})).status,400);
  assert.equal((await call({action:"claim"})).status,400);
  assert.equal((await call({action:"test",channel:"sms"})).status,400);
  assert.equal((await call({action:"settings",push:false,email:false,sms:true})).status,400);
  const body=await (await call({action:"list",userId:1})).json();
  assert.equal(body.items[0].orderNumber,"ORD-1234567890123-ABC123");
  assert.equal(body.items[1].orderNumber,undefined);
  assert.deepEqual(body.devices,[{id:"9",time:"now"}]);
  assert.deepEqual(calls,[{p_actor:17,p_action:"list",p_data:{}},{p_actor:17}]);
  assert.equal((await call({action:"settings",sms:false})).status,200);
  assert.deepEqual(calls.at(-1).p_data,{sms:false});
  assert.equal((await call({action:"settings",sms:true})).status,400);
  assert.equal((await call({action:"test",channel:"email"})).status,200);
  assert.deepEqual(calls.at(-1).p_data,{channel:"email"});
});

test("SMS is limited to orders and marked tests; provider failures are terminal",async()=>{
  const sent=[],results=[];
  const rpc=async(name,args)=>{
    if(name==="consume_alert_ticket_v1")return {data:true};
    if(args.p_action==="claim")return {data:{ok:true,items:["order","payment_success","test"].map((kind,id)=>({id,kind,channel:"sms",token:"t"}))}};
    results.push(args.p_data.result);return {data:{ok:true}};
  };
  const {dispatch}=load("lib/dispatchAlerts",{
    "@/lib/alerts":load("lib/alerts",{},{}),
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>({rpc})},
    "@/lib/alertSms":{crmConfigured:()=>false,sendSms:async flag=>{sent.push(flag);return flag?"sent":"failed";}}
  },{VERCEL_ENV:"production"});
  const r=await dispatch(new Request(site,{method:"POST",headers:{"x-alert-ticket":"b".repeat(64)}}));
  assert.equal(r.status,204);
  assert.deepEqual(sent,[false,true]);
  assert.deepEqual(results.sort(),["failed","failed","sent"]);
});

test("CRM requires a durable slot before delivery and fails closed on quota errors",async()=>{
  const results=[],sent=[],claims=[];
  const rpc=async(name,args)=>{
    if(name==="consume_alert_ticket_v1")return {data:true};
    if(name==="claim_owner_sms_v1"){
      claims.push(args.p_job);
      if(args.p_job==="2")throw Error("timeout");
      if(args.p_job==="3")return {data:true,error:{}};
      return {data:args.p_job==="4"};
    }
    if(args.p_action==="claim")return {data:{ok:true,items:["order","test","order","test","payment_success"].map((kind,i)=>({id:String(i+1),kind,channel:"sms",token:"t"}))}};
    results.push(args.p_data);return {data:{ok:true}};
  };
  const {dispatch}=load("lib/dispatchAlerts",{
    "@/lib/alerts":load("lib/alerts",{},{}),
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>({rpc})},
    "@/lib/alertSms":{crmConfigured:()=>true,sendSms:async(flag,id)=>{sent.push([flag,id]);return "sent";}}
  },{VERCEL_ENV:"production"});
  const r=await dispatch(new Request(site,{method:"POST",headers:{"x-alert-ticket":"a".repeat(64)}}));
  assert.equal(r.status,204);
  assert.deepEqual(claims,["1","2","3","4"]);
  assert.deepEqual(sent,[[true,"4"]]);
  assert.equal(results.length,5);
  assert.equal(results.filter(x=>x.result==="failed").length,4);
});
